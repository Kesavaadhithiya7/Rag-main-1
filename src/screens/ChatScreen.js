import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
    Alert,
    SafeAreaView,
    Clipboard,
    Modal,
    Dimensions
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { fetchFileContent } from '../services/driveApi';
import { askGeminiWithContext, speakText, stopSpeaking, generateAudioOverview, detectLanguage } from '../services/geminiApi';
import { askPythonRag, checkBackendHealth } from '../services/pythonRagApi';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Spacing, Typography, BorderRadius, Elevation } from '../styles/theme';


const CHATS_STORAGE_KEY = '@recent_chats';
const { width } = Dimensions.get('window');

const getEmojiForMime = (mime) => {
    if (mime?.includes('pdf')) return '📜';
    if (mime?.includes('presentation') || mime?.includes('powerpoint')) return '📊';
    if (mime?.includes('document') || mime?.includes('word')) return '📄';
    if (mime?.includes('spreadsheet') || mime?.includes('excel')) return '📉';
    if (mime?.includes('image')) return '🖼️';
    return '📝';
};

// Component to handle bold text parsing (**text**)
const ParsedText = ({ text, style }) => {
    if (!text) return null;
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return (
        <Text style={style}>
            {parts.map((part, index) => {
                if (part.startsWith('**') && part.endsWith('**')) {
                    return (
                        <Text key={index} style={{ fontWeight: 'bold' }}>
                            {part.slice(2, -2)}
                        </Text>
                    );
                }
                return part;
            })}
        </Text>
    );
};

const ChatScreen = ({ route, navigation }) => {
    const { sources: initialSources } = route.params;
    const { accessToken } = useAuth();

    const [sources, setSources] = useState(initialSources || []);
    const [messages, setMessages] = useState([]);
    const [inputText, setInputText] = useState('');
    const [isProcessing, setIsProcessing] = useState(true);
    const [isGeneratingOverview, setIsGeneratingOverview] = useState(false);
    const [combinedContext, setCombinedContext] = useState('');
    const [isSpeakingMessageId, setIsSpeakingMessageId] = useState(null);
    const [isSpeakingOverview, setIsSpeakingOverview] = useState(false);
    const [showLangModal, setShowLangModal] = useState(false);
    const [usePythonBackend, setUsePythonBackend] = useState(false);
    const flatListRef = useRef(null);
    const inputRef = useRef(null);

    // Monitor route params for newly added sources
    useEffect(() => {
        if (route.params?.sources) {
            const newSources = route.params.sources;
            // Filter to only find sources we don't already have
            const addedSources = newSources.filter(ns => !sources.some(s => s.id === ns.id));

            if (addedSources.length > 0) {
                integrateNewSources(addedSources);
            }
        }
    }, [route.params?.sources]);

    const integrateNewSources = async (newSources) => {
        setIsProcessing(true);
        try {
            const sourceNames = newSources.map(s => s.name).join(", ");

            // Add progress message
            const progressMsgId = 'progress-' + Date.now().toString();
            setMessages(prev => [...prev, {
                id: progressMsgId,
                text: `_Analyzing new collaborators: ${sourceNames}..._`,
                sender: 'bot',
                timestamp: new Date()
            }]);

            // Fetch content for new sources
            const contentPromises = newSources.map(source =>
                fetchFileContent(accessToken, source.id, source.mimeType, source.name)
                    .catch(err => `[Error reading ${source.name}]`)
            );
            const contents = await Promise.all(contentPromises);
            const newContentText = contents.join("\n\n---\n\n");

            // Update state
            const updatedSources = [...sources, ...newSources];
            setSources(updatedSources);
            const updatedContext = combinedContext + "\n\n---\n\n" + newContentText;
            setCombinedContext(updatedContext);

            // Generate collaboration summary
            let summaryText = "";
            if (usePythonBackend) {
                summaryText = await askPythonRag(newSources[0].id, sourceNames, newSources[0].mimeType, accessToken, "How does this new file collaborate with existing ones? Summarize in 2 sentences.");
            } else {
                const updatePrompt = `I've added ${newSources.length} new file(s): ${sourceNames}. Summarize how they relate or add to the current discussion in 2 sentences.`;
                summaryText = await askGeminiWithContext(updatePrompt, updatedContext, messages.map(m => ({
                    role: m.sender === 'user' ? 'user' : 'model',
                    parts: [{ text: m.text }]
                })));
            }

            // Replace progress message with actual summary
            setMessages(prev => prev.filter(m => m.id !== progressMsgId).concat({
                id: 'sync-' + Date.now().toString(),
                text: `**Collaboration Update:**\n\n${summaryText}`,
                sender: 'bot',
                timestamp: new Date()
            }));

            // Update history with the new combined state
            saveChatToHistory(updatedSources[0], summaryText);

        } catch (error) {
            console.error("Failed to integrate new sources:", error);
            Alert.alert("Sync Error", "Could not analyze the new files.");
        } finally {
            setIsProcessing(false);
        }
    };

    // Initial load: fetch all sources content and generate a summary
    useEffect(() => {
        const initializeChat = async () => {
            const statusMsgId = 'status-' + Date.now().toString();

            if (!sources || sources.length === 0) {
                const initialMessage = {
                    id: 'gen-' + Date.now().toString(),
                    text: "Hello! I'm your **Advanced AI Assistant**. How can I help you today?",
                    sender: 'bot',
                    timestamp: new Date()
                };
                setMessages([initialMessage]);
                setIsProcessing(false);
                return;
            }

            try {
                const sourceNames = sources.map(s => s.name).join(", ");

                // STEP 1: Show initial "Live Status" bubble instantly
                const initialStatus = {
                    id: statusMsgId,
                    text: `🔍 **Starting Analysis** for: ${sourceNames}...`,
                    sender: 'bot',
                    timestamp: new Date(),
                    isStatus: true // New flag for status bubbles
                };
                setMessages([initialStatus]);
                setIsProcessing(false); // UNLOCK INPUT IMMEDIATELY

                // STEP 2: Check backend health
                const isBackendAvailable = await checkBackendHealth();
                setUsePythonBackend(isBackendAvailable);

                // STEP 3: Fetch file content (Show progress in the same bubble)
                setMessages(prev => prev.map(m => m.id === statusMsgId ? { ...m, text: `📥 **Reading Files** (${sources.length} total)...` } : m));

                const contentPromises = sources.map(source =>
                    fetchFileContent(accessToken, source.id, source.mimeType, source.name)
                        .catch(err => `[Error reading ${source.name}]`)
                );

                const contents = await Promise.all(contentPromises);
                const allContext = contents.join("\n\n---\n\n");
                setCombinedContext(allContext);

                // STEP 4: Generate Summary (Switch status to "Analyzing")
                setMessages(prev => prev.map(m => m.id === statusMsgId ? { ...m, text: `🧠 **Generating Summary** with Groq LPU...` } : m));

                let summaryText = "";
                if (isBackendAvailable) {
                    summaryText = await askPythonRag(sources[0].id, sourceNames, sources[0].mimeType, accessToken, "Summarize these files in 3-4 sentences.", [], allContext);
                } else {
                    const initialPrompt = `Summarize these ${sources.length} files: ${sourceNames}. 4 lines max. Use **bold**.`;
                    summaryText = await askGeminiWithContext(initialPrompt, allContext, []);
                }

                // STEP 5: Replace status bubble with actual summary
                setMessages(prev => prev.map(m => m.id === statusMsgId ? { ...m, text: summaryText, isStatus: false } : m));
                saveChatToHistory(sources[0], summaryText);

            } catch (error) {
                console.error("Failed to initialize chat:", error);
                setMessages(prev => prev.map(m => m.id === statusMsgId ? { ...m, text: "⚠️ I had trouble reading the sources, but I'm ready to chat!", isStatus: false } : m));
            }
        };

        initializeChat();
        return () => stopSpeaking();
    }, []);

    const saveChatToHistory = async (primarySource, summaryText) => {
        try {
            const currentHistoryJson = await AsyncStorage.getItem(CHATS_STORAGE_KEY);
            let history = currentHistoryJson ? JSON.parse(currentHistoryJson) : [];
            history = history.filter(chat => chat.fileId !== primarySource.id);
            history.unshift({
                fileId: primarySource.id,
                fileName: primarySource.name,
                mimeType: primarySource.mimeType,
                lastMessage: summaryText.substring(0, 100),
                timestamp: new Date().toISOString(),
                isMultiSource: sources.length > 1,
                sourcesCount: sources.length
            });
            if (history.length > 20) history = history.slice(0, 20);
            await AsyncStorage.setItem(CHATS_STORAGE_KEY, JSON.stringify(history));
        } catch (e) { console.error(e); }
    };

    const handleSend = async () => {
        if (!inputText.trim() || isProcessing) return;

        const userText = inputText.trim();
        setInputText('');

        const userMsg = {
            id: 'u-' + Date.now().toString(),
            text: userText,
            sender: 'user',
            timestamp: new Date()
        };

        const chatHistory = messages.map(m => ({
            role: m.sender === 'user' ? 'user' : 'model',
            parts: [{ text: m.text }]
        }));

        setMessages(prev => [...prev, userMsg]);

        try {
            let aiResponse = "";
            const sourceNames = sources && sources.length > 0 ? sources.map(s => s.name).join(", ") : "None";

            // Add an empty bot message that we will "fill" as we stream
            const botMsgId = 'b-' + (Date.now() + 1).toString();
            const botMsg = {
                id: botMsgId,
                text: "Groq is thinking...",
                sender: 'bot',
                timestamp: new Date(),
                isStreaming: true // Track streaming state
            };
            setMessages(prev => [...prev, botMsg]);

            if (usePythonBackend && sources && sources.length > 0) {
                // UNIVERSAL STREAMING FOR RAG
                aiResponse = await askPythonRag(sources[0].id, sourceNames, sources[0].mimeType, accessToken, userText, chatHistory, combinedContext, (chunkedText) => {
                    setMessages(prev => prev.map(m => m.id === botMsgId ? { ...m, text: chunkedText } : m));
                });
            } else {
                // DIRECT GROQ CHAT: Implement WORD-BY-WORD STREAMING
                aiResponse = await askGeminiWithContext(userText, combinedContext || "", chatHistory, (chunkedText) => {
                    setMessages(prev => prev.map(m => m.id === botMsgId ? { ...m, text: chunkedText } : m));
                });
            }

            // Mark as finished streaming
            setMessages(prev => prev.map(m => m.id === botMsgId ? { ...m, isStreaming: false } : m));
            saveChatToHistory(sources[0], aiResponse);
        } catch (error) {
            console.error('Chat error:', error);
            if (error.message === 'QUOTA_EXCEEDED') {
                Alert.alert("Busy", "The AI is at its limit. Please wait 15-20 seconds and try again.");
            } else {
                Alert.alert("Error", "Gemini failed to respond. Check your connection.");
            }
        }
    };

    const toggleSpeech = (msgId, text) => {
        if (isSpeakingMessageId === msgId) {
            stopSpeaking();
            setIsSpeakingMessageId(null);
        } else {
            stopSpeaking();
            setIsSpeakingOverview(false);
            setIsSpeakingMessageId(msgId);
            const lang = detectLanguage(text);
            speakText(text, lang, () => setIsSpeakingMessageId(null));
        }
    };

    const handleAudioOverview = async (lang) => {
        setShowLangModal(false);
        setIsGeneratingOverview(true);
        try {
            const overview = await generateAudioOverview(lang, combinedContext);
            stopSpeaking();
            setIsSpeakingMessageId(null);
            setIsSpeakingOverview(true);
            speakText(overview, lang, () => setIsSpeakingOverview(false));

            // Optionally add the overview to the chat
            const overviewMsg = {
                id: 'ov-' + Date.now().toString(),
                text: `**Audio Overview (${lang.toUpperCase()}):**\n\n${overview}`,
                sender: 'bot',
                timestamp: new Date()
            };
            setMessages(prev => [...prev, overviewMsg]);
        } catch (error) {
            Alert.alert("Error", "Could not generate audio overview.");
        } finally {
            setIsGeneratingOverview(false);
        }
    };

    const copyToClipboard = (text) => {
        Clipboard.setString(text);
    };

    const handleEditMessage = (text) => {
        setInputText(text);
        if (inputRef.current) {
            inputRef.current.focus();
        }
    };

    const renderMessage = ({ item }) => {
        const isUser = item.sender === 'user';
        const isStatus = item.isStatus;

        if (isStatus) {
            return (
                <View style={styles.statusContainer}>
                    <Text style={styles.statusText}>{item.text}</Text>
                </View>
            );
        }

        return (
            <View style={styles.messageRow}>
                <View style={[styles.messageBubble, isUser ? styles.userBubble : styles.botBubble]}>
                    <ParsedText text={item.text} style={[styles.messageText, isUser ? styles.userText : styles.botText]} />
                </View>
                {!isUser ? (
                    <View style={styles.actionRow}>
                        <TouchableOpacity onPress={() => copyToClipboard(item.text.replace(/\*\*/g, ''))} style={styles.actionIcon}>
                            <MaterialIcons name="content-copy" size={20} color="#5f6368" />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => toggleSpeech(item.id, item.text)} style={styles.actionIcon}>
                            <MaterialIcons name={isSpeakingMessageId === item.id ? "volume-off" : "volume-up"} size={20} color="#5f6368" />
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View style={[styles.actionRow, { alignSelf: 'flex-end', marginRight: 16 }]}>
                        <TouchableOpacity onPress={() => handleEditMessage(item.text)} style={styles.actionIcon}>
                            <MaterialIcons name="edit" size={20} color="#5f6368" />
                        </TouchableOpacity>
                    </View>
                )}
            </View>
        );
    };

    const renderHeader = () => {
        if (!sources || sources.length === 0) {
            return (
                <View style={[styles.chatHeader, { alignItems: 'center', paddingTop: 60 }]}>
                    <MaterialIcons name="auto-awesome" size={64} color="#6750a4" style={{ marginBottom: 20 }} />
                    <Text style={[styles.chatHeaderTitle, { textAlign: 'center' }]}>AI Assistant</Text>
                    <Text style={[styles.chatHeaderSource, { textAlign: 'center' }]}>Powered by Gemini 1.5 Pro</Text>
                </View>
            );
        }

        const sourceNames = sources.map(s => s.name).join(", ");
        return (
            <View style={styles.chatHeader}>
                <View style={styles.headerEmojiRow}>
                    {sources.slice(0, 3).map((s, i) => (
                        <Text key={s.id} style={[styles.chatHeaderEmoji, { marginLeft: i > 0 ? -20 : 0 }]}>
                            {getEmojiForMime(s.mimeType)}
                        </Text>
                    ))}
                </View>
                <Text style={styles.chatHeaderTitle}>
                    {sources.length === 1 ? sources[0].name : `${sources.length} sources`}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={styles.chatHeaderSource}>{sources.length} source{sources.length > 1 ? 's' : ''}</Text>
                    {usePythonBackend && (
                        <View style={styles.ragBadge}>
                            <Text style={styles.ragBadgeText}>Python RAG v2</Text>
                        </View>
                    )}
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* Toolbar */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <MaterialIcons name="arrow-back" size={24} color="#1f1f1f" />
                </TouchableOpacity>
                <View style={styles.headerTitleContainer}>
                    <Text style={styles.headerTitle} numberOfLines={1}>
                        {sources && sources.length > 0 ? sources[0].name : "General Chat"}
                    </Text>
                    <View style={styles.groqBadge}>
                        <MaterialIcons name="bolt" size={12} color={Colors.surface} />
                        <Text style={styles.groqBadgeText}>GROQ LPU</Text>
                    </View>
                </View>
                <TouchableOpacity style={styles.moreBtn}>
                    <MaterialIcons name="more-vert" size={24} color="#1f1f1f" />
                </TouchableOpacity>
            </View>

            {/* Chat List */}
            <FlatList
                ref={flatListRef}
                data={messages}
                keyExtractor={item => item.id}
                renderItem={renderMessage}
                ListHeaderComponent={renderHeader}
                contentContainerStyle={styles.chatList}
                onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
            />

            {/* Bottom Section */}
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
            >
                <View style={styles.bottomConfig}>
                    {/* Audio Overview Button */}
                    <TouchableOpacity
                        style={styles.audioOverviewBtn}
                        onPress={() => isSpeakingOverview ? (stopSpeaking(), setIsSpeakingOverview(false)) : setShowLangModal(true)}
                        disabled={isGeneratingOverview}
                    >
                        {isGeneratingOverview ? <ActivityIndicator size="small" color="#1f1f1f" /> : (
                            <>
                                <MaterialIcons name={isSpeakingOverview ? "stop" : "waves"} size={22} color="#6750a4" />
                                <Text style={styles.audioOverviewText}>
                                    {isSpeakingOverview ? "Stop Overview" : "Audio Overview"}
                                </Text>
                            </>
                        )}
                    </TouchableOpacity>

                    {/* Input Bar */}
                    <View style={styles.inputWrapper}>
                        <TextInput
                            ref={inputRef}
                            style={styles.textInput}
                            placeholder="Ask 1 source..."
                            placeholderTextColor="#5f6368"
                            value={inputText}
                            onChangeText={setInputText}
                            multiline
                        />
                        <View style={styles.sourcePill}>
                            <MaterialIcons name="folder-open" size={16} color="#1f1f1f" />
                            <Text style={styles.sourcePillText}>{sources.length}</Text>
                            <MaterialIcons name="arrow-drop-down" size={16} color="#1f1f1f" />
                        </View>
                        {inputText.trim().length > 0 && (
                            <TouchableOpacity style={styles.sendButton} onPress={handleSend}>
                                <MaterialIcons name="send" size={24} color="#1f1f1f" />
                            </TouchableOpacity>
                        )}
                    </View>

                    {/* Tab Navigation */}
                    <View style={styles.bottomTabs}>
                        <TouchableOpacity
                            style={styles.tabItem}
                            onPress={() => navigation.navigate('FileBrowser', { selectionMode: true, existingSources: sources })}
                        >
                            <MaterialIcons name="add-circle-outline" size={24} color="#5f6368" />
                            <Text style={styles.tabLabel}>Add Source</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.tabItemActive}>
                            <MaterialIcons name="forum" size={24} color="#1f1f1f" />
                            <Text style={styles.tabLabelActive}>Chat</Text>
                        </TouchableOpacity>

                    </View>
                </View>
            </KeyboardAvoidingView>

            {/* Language Modal */}
            <Modal visible={showLangModal} transparent animationType="slide">
                <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowLangModal(false)}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Choose Language</Text>
                        <TouchableOpacity style={styles.langOption} onPress={() => handleAudioOverview('en')}>
                            <Text style={styles.langText}>English</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.langOption} onPress={() => handleAudioOverview('ta')}>
                            <Text style={styles.langText}>Tamil (தமிழ்)</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.langOption} onPress={() => handleAudioOverview('hi')}>
                            <Text style={styles.langText}>Hindi (हिन्दी)</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.closeModalBtn} onPress={() => setShowLangModal(false)}>
                            <Text style={styles.closeModalText}>Cancel</Text>
                        </TouchableOpacity>
                    </View>
                </TouchableOpacity>
            </Modal>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#ffffff' },
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 12 },
    backBtn: { padding: 8 },
    moreBtn: { padding: 8 },
    headerTitle: { flex: 1, fontSize: 16, color: '#1f1f1f', fontWeight: '500', marginHorizontal: 8 },
    loadingContainer: { flex: 1 },
    loadingText: { textAlign: 'center', color: '#5f6368', fontSize: 14, marginTop: 12 },
    chatHeader: { paddingHorizontal: 24, paddingTop: 32, paddingBottom: 24 },
    headerEmojiRow: { flexDirection: 'row', marginBottom: 24 },
    chatHeaderEmoji: {
        fontSize: 48,
        backgroundColor: '#f8f9fb',
        padding: 8,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: '#ffffff',
    },
    chatHeaderTitle: { fontSize: 32, fontWeight: '400', color: '#1f1f1f', lineHeight: 38, marginBottom: 16 },
    chatHeaderSource: { fontSize: 16, color: '#5f6368', marginBottom: 24 },
    chatList: { paddingBottom: 40 },
    messageRow: { marginBottom: 24 },
    messageBubble: { maxWidth: '90%', padding: 16, borderRadius: 20, marginHorizontal: 16 },
    userBubble: { alignSelf: 'flex-end', backgroundColor: '#f0f4f9', borderBottomRightRadius: 4 },
    botBubble: { alignSelf: 'flex-start', backgroundColor: '#ffffff' },
    messageText: { fontSize: 17, lineHeight: 26, color: '#1f1f1f', fontWeight: '400' },
    userText: { color: '#1f1f1f' },
    botText: { color: '#1f1f1f' },
    actionRow: { flexDirection: 'row', marginLeft: 16, marginTop: 12, gap: 20, alignItems: 'center' },
    actionIcon: { padding: 4 },
    bottomConfig: { backgroundColor: '#ffffff', paddingBottom: Platform.OS === 'ios' ? 20 : 10 },
    audioOverviewBtn: {
        alignSelf: 'center',
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ffffff',
        paddingHorizontal: 28,
        paddingVertical: 16,
        borderRadius: 40,
        borderWidth: 1,
        borderColor: '#e8eaed',
        marginBottom: 16,
        gap: 12,
        elevation: 3,
        shadowColor: '#000',
        shadowOpacity: 0.08,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 }
    },
    audioOverviewText: { fontSize: 17, fontWeight: '500', color: '#1f1f1f' },
    inputWrapper: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginBottom: 16, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#f8f9fb', borderRadius: 32, borderWidth: 1, borderColor: '#e8eaed' },
    textInput: { flex: 1, fontSize: 16, color: '#1f1f1f', paddingVertical: 6, maxHeight: 100 },
    sourcePill: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#e9eef6', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, gap: 4, marginLeft: 8 },
    sourcePillText: { fontSize: 14, color: '#1f1f1f', fontWeight: '500' },
    sendButton: { marginLeft: 12 },
    bottomTabs: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#f1f3f4', paddingVertical: 10 },
    tabItem: { flex: 1, alignItems: 'center', gap: 4 },
    tabItemActive: { flex: 1, alignItems: 'center', gap: 4 },
    tabLabel: { fontSize: 12, color: '#5f6368' },
    tabLabelActive: { fontSize: 12, color: '#1f1f1f', fontWeight: '600' },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
    modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 24, paddingBottom: 40 },
    modalTitle: { fontSize: 22, fontWeight: '700', marginBottom: 24, textAlign: 'center', color: '#1f1f1f' },
    langOption: { paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: '#f1f3f4' },
    langText: { fontSize: 19, textAlign: 'center', color: '#1f1f1f' },
    closeModalBtn: { marginTop: 16, padding: 12 },
    closeModalText: { fontSize: 17, textAlign: 'center', color: '#5f6368', fontWeight: '500' },
    ragBadge: {
        backgroundColor: '#e8f0fe',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 12,
        marginLeft: 8,
        borderWidth: 1,
        borderColor: '#1a73e8',
    },
    ragBadgeText: {
        fontSize: 11,
        color: '#1a73e8',
        fontWeight: 'bold',
    },
    headerTitleContainer: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        paddingRight: 40,
    },
    groqBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f59e0b', // Amber/Bolt color
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    groqBadgeText: {
        fontSize: 8,
        fontWeight: '900',
        color: Colors.surface,
        marginLeft: 2,
    },
    statusContainer: {
        paddingVertical: 12,
        paddingHorizontal: 20,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f8f9fa',
        marginHorizontal: 40,
        marginVertical: 12,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#e9ecef',
        borderStyle: 'dashed',
    },
    statusText: {
        fontSize: 12,
        color: '#6c757d',
        fontStyle: 'italic',
        textAlign: 'center',
    },
});

export default ChatScreen;
