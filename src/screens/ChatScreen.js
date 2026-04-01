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
    Clipboard,
    Modal,
    Dimensions,
    Animated
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialIcons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { fetchFileContent } from '../services/driveApi';
import { askGeminiWithContext, speakText, stopSpeaking, pauseSpeech, resumeSpeech, generateAudioOverview, detectLanguage, generateChatTitle } from '../services/geminiApi';
import { askLangChain, generateLangChainTitle, extractInformation, uploadToPythonBackend, setActiveSession, checkBackendHealth } from '../services/langChainService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Voice from '@react-native-voice/voice';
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

// Sophisticated "AI Wave" animation - rhythmic vertical bars
const ThinkingBars = () => {
    const bar1 = useRef(new Animated.Value(0.5)).current;
    const bar2 = useRef(new Animated.Value(1)).current;
    const bar3 = useRef(new Animated.Value(0.7)).current;

    useEffect(() => {
        const createAnim = (val, to, duration) => {
            return Animated.loop(
                Animated.sequence([
                    Animated.timing(val, { toValue: to, duration, useNativeDriver: true }),
                    Animated.timing(val, { toValue: 0.4, duration, useNativeDriver: true }),
                ])
            );
        };
        Animated.parallel([
            createAnim(bar1, 1.2, 500),
            createAnim(bar2, 1.5, 700),
            createAnim(bar3, 1.3, 600),
        ]).start();
    }, []);

    return (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, width: 30, height: 20 }}>
            <Animated.View style={{ width: 3, height: 12, borderRadius: 2, backgroundColor: '#1A1A1A', transform: [{ scaleY: bar1 }] }} />
            <Animated.View style={{ width: 3, height: 12, borderRadius: 2, backgroundColor: '#1A1A1A', transform: [{ scaleY: bar2 }] }} />
            <Animated.View style={{ width: 3, height: 12, borderRadius: 2, backgroundColor: '#1A1A1A', transform: [{ scaleY: bar3 }] }} />
        </View>
    );
};

// Thinking indicator component - shows "Thinking..." with a dancing AI Wave
const ThinkingIndicator = () => {
    const [phase, setPhase] = useState(0);
    const labels = ['Analyzing thoughts', 'Reasoning', 'Searching Drive'];

    useEffect(() => {
        const phaseInterval = setInterval(() => setPhase(p => (p + 1) % labels.length), 1500);
        return () => clearInterval(phaseInterval);
    }, []);

    return (
        <View style={{ paddingVertical: 18 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <ThinkingBars />
                <Text style={{
                    color: '#1A1A1A', // Matches user's black preference
                    fontSize: 16,
                    fontWeight: '600',
                    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
                    fontStyle: 'italic',
                }}>
                    Drivedrop is {labels[phase]}...
                </Text>
            </View>
        </View>
    );
};


// Cursor component for the typing animation (inline in text)
const Cursor = ({ style }) => {
    const opacity = useRef(new Animated.Value(1)).current;

    React.useEffect(() => {
        Animated.loop(
            Animated.sequence([
                Animated.timing(opacity, { toValue: 0.1, duration: 250, useNativeDriver: true }),
                Animated.timing(opacity, { toValue: 1, duration: 250, useNativeDriver: true }),
            ])
        ).start();
    }, []);

    // Get color from style if provided, or default to blue
    const cursorColor = style?.color || '#4285f4';

    return (
        <Animated.Text style={[
            style,
            {
                color: cursorColor,
                opacity,
                fontWeight: '900',
                marginLeft: 1
            }
        ]}>
            ▎
        </Animated.Text>
    );
};

// Enhanced Component to handle rich markdown-like parsing
const ParsedText = ({ text, style, isStreaming }) => {
    if (!text && !isStreaming) return null;

    // Split by lines to handle block-level elements like H1, H2, Bullets
    const lines = text ? text.split('\n') : [''];

    return (
        <View style={{ width: '100%' }}>
            {lines.map((line, lineIndex) => {
                const isLastLine = lineIndex === lines.length - 1;

                // H1 Heading
                if (line.startsWith('# ')) {
                    return (
                        <Text key={lineIndex} style={styles.h1}>
                            {line.substring(2)}{isStreaming && isLastLine && <Cursor style={styles.h1} />}
                        </Text>
                    );
                }
                // H2 Heading
                if (line.startsWith('## ')) {
                    return (
                        <Text key={lineIndex} style={styles.h2}>
                            {line.substring(3)}{isStreaming && isLastLine && <Cursor style={styles.h2} />}
                        </Text>
                    );
                }
                // H3 Heading (Rendered as Bold Subheading)
                if (line.startsWith('### ')) {
                    return (
                        <Text key={lineIndex} style={styles.h3}>
                            {line.substring(4)}{isStreaming && isLastLine && <Cursor style={styles.h3} />}
                        </Text>
                    );
                }
                // Bullet points
                if (line.startsWith('• ') || line.startsWith('- ')) {
                    return (
                        <View key={lineIndex} style={styles.bulletRow}>
                            <Text style={styles.bulletDot}>•</Text>
                            <Text style={styles.bulletText}>
                                {parseInlineStyles(line.substring(2))}{isStreaming && isLastLine && <Cursor style={styles.bulletText} />}
                            </Text>
                        </View>
                    );
                }
                // Horizontal Rule
                if (line.trim() === '---') {
                    return <View key={lineIndex} style={styles.hr} />;
                }

                // Normal paragraph with inline bold support
                return (
                    <Text key={lineIndex} style={[style, styles.paragraph]}>
                        {parseInlineStyles(line)}{isStreaming && isLastLine && <Cursor style={style || styles.paragraph} />}
                    </Text>
                );
            })}
        </View>
    );
};

// Helper for inline styles (**bold**)
const parseInlineStyles = (text) => {
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, index) => {
        if (part.startsWith('**') && part.endsWith('**')) {
            return (
                <Text key={index} style={{ fontWeight: '900', color: '#000000' }}>
                    {part.slice(2, -2)}
                </Text>
            );
        }
        return part;
    });
};

const ChatScreen = ({ route, navigation }) => {
    const { sources: initialSources } = route.params;
    const { accessToken, user } = useAuth();

    const [sources, setSources] = useState(initialSources || []);
    const [messages, setMessages] = useState([]);
    const [inputText, setInputText] = useState('');
    const [isProcessing, setIsProcessing] = useState(true);
    const [isGeneratingOverview, setIsGeneratingOverview] = useState(false);
    const [combinedContext, setCombinedContext] = useState('');
    const [isSpeakingMessageId, setIsSpeakingMessageId] = useState(null);
    const [isSpeakingOverview, setIsSpeakingOverview] = useState(false);
    const [showLangModal, setShowLangModal] = useState(false);
    const [chatTitle, setChatTitle] = useState(initialSources && initialSources.length > 0 ? initialSources[0].name : "General Chat");
    const [isListening, setIsListening] = useState(false);
    const [speechProgress, setSpeechProgress] = useState(0);
    const [isSpeechPaused, setIsSpeechPaused] = useState(false);
    const [speechTimer, setSpeechTimer] = useState(0); // Elapsed seconds
    const [backendConnected, setBackendConnected] = useState(false);
    const [showScrollBtn, setShowScrollBtn] = useState(false);
    const [threadId, setThreadId] = useState(null);
    const speechInterval = useRef(null);
    const lastCharIndex = useRef(0);
    const isManualStopping = useRef(false);
    const healthCheckInterval = useRef(null);

    const flatListRef = useRef(null);
    const inputRef = useRef(null);
    const isAtBottom = useRef(true);

    const handleScroll = (event) => {
        const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
        const isCloseToBottom = layoutMeasurement.height + contentOffset.y >= contentSize.height - 100;
        isAtBottom.current = isCloseToBottom;

        // Show button if we are scrolled up significantly
        if (contentOffset.y < contentSize.height - layoutMeasurement.height - 200) {
            setShowScrollBtn(true);
        } else {
            setShowScrollBtn(false);
        }
    };

    const scrollToBottom = () => {
        flatListRef.current?.scrollToEnd({ animated: true });
        isAtBottom.current = true;
        setShowScrollBtn(false);
    };

    // Set active RAG session based on primary source file ID
    useEffect(() => {
        const primaryId = initialSources?.[0]?.id || null;
        setActiveSession(primaryId);

        // Setup Voice listeners - Robust safeguard against null/unlinked environments
        try {
            const isVoiceAvailable = Voice !== null && Voice !== undefined && typeof Voice === 'object';
            
            if (isVoiceAvailable) {
                // Double check it's not a null-pointer-object (rare in JS but possible with bridges)
                if (Object.getPrototypeOf(Voice) || Object.keys(Voice).length > 0 || typeof Voice.start === 'function') {
                    Voice.onSpeechStart = () => setIsListening(true);
                    Voice.onSpeechEnd = () => setIsListening(false);
                    Voice.onSpeechError = (e) => {
                        console.log('[Voice] Error:', e);
                        setIsListening(false);
                    };
                    Voice.onSpeechResults = (e) => {
                        if (e.value && e.value.length > 0) {
                            setInputText(prev => {
                                const existing = prev.trim();
                                return existing ? `${existing} ${e.value[0]}` : e.value[0];
                            });
                        }
                    };
                } else {
                    console.warn('[Voice] Native module is an empty shell.');
                }
            } else {
                console.warn('[Voice] Voice library not found in this environment.');
            }
        } catch (e) {
            console.warn('[Voice] Failed to initialize listeners:', e.message);
        }

        return () => {
            setActiveSession(null); // Clear on unmount
            if (Voice && typeof Voice.destroy === 'function') {
                Voice.destroy()
                    .then(() => { if (typeof Voice.removeAllListeners === 'function') Voice.removeAllListeners(); })
                    .catch(e => console.warn('[Voice Cleanup] Error:', e.message));
            }
            if (healthCheckInterval.current) clearInterval(healthCheckInterval.current);
        };
    }, []);

    // Backend health check - poll until connected, then slow-poll to monitor
    useEffect(() => {
        const runHealthCheck = async () => {
            const isOk = await checkBackendHealth();
            setBackendConnected(isOk);
            return isOk;
        };

        // Immediate check
        runHealthCheck();

        // Poll: fast (5s) when disconnected, slower (15s) when connected
        healthCheckInterval.current = setInterval(async () => {
            const isOk = await runHealthCheck();
            // Adjust interval speed dynamically
            if (isOk && healthCheckInterval.current) {
                clearInterval(healthCheckInterval.current);
                healthCheckInterval.current = setInterval(() => runHealthCheck(), 15000);
            }
        }, 5000);

        return () => {
            if (healthCheckInterval.current) clearInterval(healthCheckInterval.current);
        };
    }, []);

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
            const updatedSources = [...sources];
            for (const source of newSources) {
                const isImg = source.mimeType?.startsWith('image/');
                const isBinary = isImg || source.mimeType?.includes('pdf');
                try {
                    const content = await fetchFileContent(accessToken, source.id, source.mimeType, isBinary);
                    if (isImg && content) {
                        // NEW: Convert Image to AI-Readable Text (OCR + Description)
                        const ocrPrompt = "Extract ALL text from this image and provide a detailed visual description. Format: [Text Found: ...] [Visual Description: ...]";
                        const visualText = await askGeminiWithContext(ocrPrompt, "", [], null, [{ base64: content, mimeType: source.mimeType }]);

                        updatedSources.push({
                            ...source,
                            base64: content,
                            content: visualText.text // Images now have readable text content!
                        });
                        updatedSources.push({ ...source, content: content });
                        // Upload to Agentic RAG backend
                        await uploadToPythonBackend(source.name, content, source.mimeType);
                    }
                } catch (e) {
                    updatedSources.push({ ...source, content: `[Error reading ${source.name}]` });
                }
            }

            setSources(updatedSources);

            // STRUCTURED AI READABLE CONTEXT
            const totalContext = updatedSources.map(s => {
                const tag = s.mimeType?.startsWith('image/') ? 'image' : 'document';
                return `<${tag} name="${s.name}" id="${s.id}" type="${s.mimeType}">\n${s.content || '[Image Data Attachment]'}\n</${tag}>`;
            }).join("\n\n");

            setCombinedContext(totalContext);

            // GATHER ALL IMAGES
            const imageDatas = updatedSources
                .filter(s => s.base64)
                .map(s => ({ base64: s.base64, mimeType: s.mimeType }));

            // NLP FINE-TUNED BRIEFING: Multi-Source analysis
            const briefingPrompt = "Provide a professional MULTIMODAL analysis of these sources. Explain how they relate to each other.";

            // Use the improved streaming extractInformation for the briefing
            const result = await extractInformation(
                totalContext,
                (temp) => setMessages(prev => prev.map(m => m.id === progressMsgId ? { ...m, text: temp } : m))
            );

            // Replace progress message with actual final briefing
            setMessages(prev => prev.map(m => m.id === progressMsgId ? {
                ...m,
                id: 'briefing-' + Date.now().toString(),
                text: result.text || result,
                sender: 'bot',
                timestamp: new Date(),
                isStatus: false,
                isStreaming: false
            } : m));

            // Update history
            saveChatToHistory(updatedSources[0], result.text);

        } catch (error) {
            console.error("Failed to integrate new sources:", error);
            Alert.alert("Sync Error", "Could not analyze the new files.");
        } finally {
            setIsProcessing(false);
        }
    };

    // Initial load: fetch all sources content and generate an INSTANT summary
    useEffect(() => {
        const initializeChat = async () => {
            if (!sources || sources.length === 0) {
                setMessages([{
                    id: 'gen-' + Date.now().toString(),
                    text: "Hello! I'm your **Secure AI Assistant**. Ask me anything!",
                    sender: 'bot',
                    timestamp: new Date()
                }]);
                setIsProcessing(false);
                return;
            }

            try {
                // Check for existing history first
                const userKey = user?.sub || user?.id || user?.email || 'guest';
                const fileId = sources[0].id;
                const MESSAGES_KEY = `@chat_messages_${userKey}_${fileId}`;
                const savedMessagesJson = await AsyncStorage.getItem(MESSAGES_KEY);

                if (savedMessagesJson) {
                    const savedMessages = JSON.parse(savedMessagesJson);
                    if (savedMessages.length > 0) {
                        setMessages(savedMessages);
                        setIsProcessing(true);
                    }
                }

                const contentPromises = sources.map(source => {
                    const isBinary = source.mimeType?.startsWith('image/') || source.mimeType?.includes('pdf');
                    return fetchFileContent(accessToken, source.id, source.mimeType, isBinary);
                });
                const contents = await Promise.all(contentPromises);

                await Promise.all(sources.map((s, i) =>
                    uploadToPythonBackend(s.name, contents[i], s.mimeType)
                ));

                const allContext = contents.join("\n\n---\n\n");
                setCombinedContext(allContext);

                if (!savedMessagesJson) {
                    const summaryResult = await extractInformation(allContext);
                    const summaryText = summaryResult.text || "New chat started";

                    const aiTitle = await generateLangChainTitle(allContext);
                    if (aiTitle) setChatTitle(aiTitle);

                    saveChatToHistory(sources[0], summaryText, user, aiTitle, []);
                }
            } catch (error) {
                console.error("Fast Launch Error:", error);
                if (messages.length === 0) {
                    setMessages([{ id: 'err', text: "Ready!", sender: 'bot', timestamp: new Date() }]);
                }
            } finally {
                setIsProcessing(false);
            }
        };

        if (user) {
            initializeChat();
        }
        return () => stopSpeaking();
    }, [user]);

    const saveChatToHistory = async (primarySource, summaryText, currentUser, aiTitle = null, currentMessages = null) => {
        try {
            const userKey = currentUser?.sub || currentUser?.id || currentUser?.email || 'guest';
            const STORAGE_KEY = `${CHATS_STORAGE_KEY}_${userKey}`;
            const MESSAGES_KEY = `@chat_messages_${userKey}_${primarySource.id}`;

            const currentHistoryJson = await AsyncStorage.getItem(STORAGE_KEY);
            let history = currentHistoryJson ? JSON.parse(currentHistoryJson) : [];

            // 1. Save Chat Metadata for Recent List
            history = history.filter(chat => chat.fileId !== primarySource.id);
            const summaryStr = typeof summaryText === 'string' ? summaryText : (summaryText?.text || 'New chat started');

            history.unshift({
                fileId: primarySource.id,
                fileName: aiTitle || primarySource.name,
                originalFileName: primarySource.name,
                mimeType: primarySource.mimeType,
                lastMessage: summaryStr.substring(0, 100),
                timestamp: new Date().toISOString(),
                isMultiSource: sources.length > 1,
                sourcesCount: sources.length
            });

            if (history.length > 20) history = history.slice(0, 20);
            await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(history));

            // 2. Save actual messages for this fileId
            const messagesToSave = currentMessages || messages;
            if (messagesToSave && messagesToSave.length > 0) {
                // Filter out temporary status messages
                const persistentMessages = messagesToSave.filter(m => !m.isStatus);
                await AsyncStorage.setItem(MESSAGES_KEY, JSON.stringify(persistentMessages));
            }
        } catch (e) {
            console.error("[Storage] Failed to save secure history:", e);
        }
    };

    const handleSend = async () => {
        if (!inputText.trim() || isProcessing || !backendConnected) return;

        const userText = inputText.trim();
        setInputText('');
        setIsProcessing(true);

        const userMsg = {
            id: 'u-' + Date.now().toString(),
            text: userText,
            sender: 'user',
            timestamp: new Date()
        };

        const chatHistory = messages.map(m => ({
            role: m.sender === 'user' ? 'user' : 'assistant',
            content: m.text
        }));

        setMessages(prev => [...prev, userMsg]);

        // Force scroll on new user message
        setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);

        let botMsgId = 'b-' + (Date.now() + 1).toString();
        try {
            // Add an empty bot message that we will "fill" as we stream
            const botMsg = {
                id: botMsgId,
                text: "", // Remove "Thinking..." for zero-lag feeling
                sender: 'bot',
                timestamp: new Date(),
                isStreaming: true
            };
            setMessages(prev => [...prev, botMsg]);

            // LangChain-powered Chat logic
            // Converting history format for LangChain compatibility
            const langchainHistory = messages
                .filter(m => !m.isStatus)
                .map(m => ({
                    role: m.sender === 'user' ? 'user' : 'assistant',
                    content: m.text
                }));

            const result = await askLangChain(
                userText,
                combinedContext,
                langchainHistory,
                null, // No streaming support yet for agentic model
                [],
                { 
                    fileId: sources[0]?.id || null, 
                    fileName: sources[0]?.name || "General Chat",
                    mimeType: sources[0]?.mimeType || "text/plain",
                    accessToken: accessToken,
                    threadId: threadId // Send existing threadId if we have one
                }
            );

            // Save the returned threadId for the next exchange
            if (result.threadId) {
                setThreadId(result.threadId);
            }


            // Update the message with final clean text and unified metadata
            const finalBotMsg = {
                ...botMsg,
                text: result.text,
                isStreaming: false
            };

            setMessages(prev => {
                const next = prev.map(m =>
                    m.id === botMsgId
                        ? finalBotMsg
                        : (m.id === userMsg.id ? { ...m, metadata: result.metadata } : m)
                );

                // AUTO TITLE GENERATION: If this is the first exchange or title is generic
                const isGenericTitle = chatTitle === "General Chat" || (sources?.[0]?.name === chatTitle);
                const isFirstExchange = next.filter(m => m.sender === 'user').length === 1;

                if (isGenericTitle && isFirstExchange) {
                    generateLangChainTitle(userText).then(newTitle => {
                        if (newTitle && newTitle !== chatTitle) {
                            setChatTitle(newTitle);
                            // Also update history with the new title immediately
                            saveChatToHistory(sources[0] || { id: 'general', name: 'General Chat' }, result.text, user, newTitle, next);
                        }
                    }).catch(e => console.warn("Title auto-gen failed:", e));
                }

                // Update history with the full set of messages
                saveChatToHistory(sources[0] || { id: 'general', name: 'General Chat' }, result.text, user, chatTitle, next);
                return next;
            });
        } catch (error) {
            console.error("Chat error:", error);
            const errorMsg = error.message || "Something went wrong. Please check your internet or try again.";
            Alert.alert("AI Error", errorMsg);
            if (botMsgId) {
                setMessages(prev => prev.map(m => m.id === botMsgId ? { ...m, text: `Error: ${errorMsg}`, isStreaming: false } : m));
            }
        } finally {
            setIsProcessing(false);
        }
    };

    const toggleSpeech = async (msgId, text) => {
        const cleanText = text.replace(/\*\*/g, '');

        if (isSpeakingMessageId === msgId) {
            if (isSpeechPaused) {
                // Resume logic: Start from where we left off
                setIsSpeechPaused(false);
                startSpeechTimer();
                const remainingText = cleanText.substring(lastCharIndex.current);
                const lang = detectLanguage(text);

                speakText(remainingText, lang, () => {
                    if (!isManualStopping.current) {
                        stopAudio();
                    }
                }, (relativeProgress) => {
                    const absChars = lastCharIndex.current + (relativeProgress * remainingText.length);
                    setSpeechProgress(absChars / cleanText.length);
                    // Update the ref so we can pause again
                    // Note: onBoundary event.charIndex is better than relativeProgress
                });
            } else {
                // Pause logic: Stop the server and save index
                isManualStopping.current = true;
                stopSpeaking();
                setIsSpeechPaused(true);
                clearInterval(speechInterval.current);
                // The lastCharIndex.current was updated by onBoundary
                setTimeout(() => { isManualStopping.current = false; }, 100);
            }
        } else {
            // New voice start
            stopAudio();
            setIsSpeakingOverview(false);
            setIsSpeakingMessageId(msgId);
            setIsSpeechPaused(false);
            setSpeechProgress(0);
            setSpeechTimer(0);
            lastCharIndex.current = 0;

            const lang = detectLanguage(text);
            startSpeechTimer();
            speakText(cleanText, lang, () => {
                if (!isManualStopping.current) {
                    stopAudio();
                }
            }, (progress) => {
                setSpeechProgress(progress);
                lastCharIndex.current = Math.floor(progress * cleanText.length);
            });
        }
    };


    const startSpeechTimer = () => {
        clearInterval(speechInterval.current);
        speechInterval.current = setInterval(() => {
            setSpeechTimer(prev => prev + 1);
        }, 1000);
    };

    const stopAudio = () => {
        stopSpeaking();
        clearInterval(speechInterval.current);
        setIsSpeakingMessageId(null);
        setSpeechProgress(0);
        setSpeechTimer(0);
        setIsSpeechPaused(false);
    };

    const formatTime = (seconds) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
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

    const handleVoiceRecord = async () => {
        if (isListening) {
            try {
                await Voice.stop();
            } catch (e) {
                console.error(e);
            }
        } else {
            try {
                // Ensure permission is granted internally by library
                await Voice.start('en-US');
            } catch (e) {
                console.error(e);
            }
        }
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
            // Background processing - hidden for cleaner UI
            return null;
        }

        if (isUser) {
            return (
                <View style={styles.userMessageRow}>
                    <Text style={styles.userMessageText}>{item.text}</Text>
                </View>
            );
        }

        return (
            <View style={styles.botMessageRow}>
                {/* Show thinking indicator when waiting for response */}
                {item.isStreaming && (!item.text || item.text.length === 0) && (
                    <ThinkingIndicator />
                )}

                {item.text && item.text.length > 0 && (
                    <ParsedText text={item.text} style={styles.botText} isStreaming={item.isStreaming} />
                )}

                {!item.isStreaming && (
                    <View style={styles.botActions}>
                        <TouchableOpacity onPress={() => copyToClipboard(item.text.replace(/\*\*/g, ''))}>
                            <MaterialIcons name="content-copy" size={24} color="#999" />
                        </TouchableOpacity>

                        <View style={styles.voiceControlsContainer}>
                            <TouchableOpacity onPress={() => toggleSpeech(item.id, item.text)}>
                                <MaterialIcons
                                    name={isSpeakingMessageId === item.id ? (isSpeechPaused ? "play-arrow" : "pause") : "volume-up"}
                                    size={24}
                                    color={isSpeakingMessageId === item.id ? "#1A1A1A" : "#999"}
                                />
                            </TouchableOpacity>

                            {isSpeakingMessageId === item.id && (
                                <>
                                    <Text style={styles.timeText}>{formatTime(speechTimer)}</Text>
                                    <View style={styles.timelineContainer}>
                                        <View style={[styles.timelineProgress, { width: `${speechProgress * 100}%` }]} />
                                    </View>
                                    <TouchableOpacity onPress={stopAudio} style={{ marginLeft: 4 }}>
                                        <MaterialIcons name="stop" size={24} color="#1A1A1A" />
                                    </TouchableOpacity>
                                </>
                            )}
                        </View>
                    </View>
                )}
            </View>
        );
    };

    const handleDeleteChat = async () => {
        Alert.alert(
            "Delete Chat",
            "Are you sure you want to permanently delete this chat? This cannot be undone.",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Delete",
                    style: "destructive",
                    onPress: async () => {
                        try {
                            const userKey = user?.sub || user?.id || user?.email || 'guest';
                            const fileId = sources[0].id;
                            const HISTORY_KEY = `${CHATS_STORAGE_KEY}_${userKey}`;
                            const MESSAGES_KEY = `@chat_messages_${userKey}_${fileId}`;

                            // 1. Remove from History List
                            const historyJson = await AsyncStorage.getItem(HISTORY_KEY);
                            if (historyJson) {
                                let history = JSON.parse(historyJson);
                                history = history.filter(chat => chat.fileId !== fileId);
                                await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(history));
                            }

                            // 2. Remove full Message History
                            await AsyncStorage.removeItem(MESSAGES_KEY);

                            // 3. Clear Active Session in RAG (Optional but recommended)
                            setActiveSession(null);

                            // 4. Navigate back
                            navigation.reset({
                                index: 0,
                                routes: [{ name: 'Home' }],
                            });

                        } catch (e) {
                            console.error("[Storage] Failed to delete chat:", e);
                            Alert.alert("Error", "Could not delete chat history.");
                        }
                    }
                }
            ]
        );
    };

    const renderHeader = () => {
        return (
            <View style={styles.listHeader} />
        );
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={{ flex: 1 }}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
            >
                {/* Toolbar */}
                <LinearGradient
                    colors={['#ffffff', '#f0f4ff', '#e8eeff']}
                    style={{ flex: 1 }}
                >
                    <View style={styles.header}>
                        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBtn}>
                            <MaterialIcons name="arrow-back" size={24} color="#4D4D4D" />
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.headerTitleRow}
                            onPress={() => setShowLangModal(true)}
                        >
                            <Text style={styles.headerTitleText} numberOfLines={1}>
                                {chatTitle}
                            </Text>
                            <MaterialIcons name="keyboard-arrow-down" size={18} color="#4D4D4D" />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={handleDeleteChat} style={styles.headerBtn}>
                            <MaterialIcons name="delete" size={24} color="#4D4D4D" />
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
                        onScroll={handleScroll}
                        onContentSizeChange={() => {
                            if (isAtBottom.current) {
                                flatListRef.current?.scrollToEnd({ animated: true });
                            }
                        }}
                    />

                    {/* Scroll to Bottom Button */}
                    {showScrollBtn && (
                        <TouchableOpacity
                            style={styles.scrollToBottomBtn}
                            onPress={scrollToBottom}
                        >
                            <MaterialIcons name="arrow-downward" size={24} color="white" />
                        </TouchableOpacity>
                    )}
                </LinearGradient>

                {/* Floating Input Bar */}
                <View style={styles.inputContainer}>
                    <View style={styles.inputPill}>
                        {/* Row 1: Text Input */}
                        <TextInput
                            ref={inputRef}
                            style={styles.pillInput}
                            placeholder={`Ask Drivedrop...`}
                            placeholderTextColor="#999"
                            value={inputText}
                            onChangeText={setInputText}
                            multiline
                        />

                        {/* Row 2: Action Icons */}
                        <View style={styles.pillActionsRow}>
                            <View style={styles.pillLeftActions}>
                                {/* Add icon removed as requested */}
                            </View>

                            <View style={styles.pillRightActions}>
                                {(inputText.trim() || isProcessing || !backendConnected) && (
                                    <TouchableOpacity
                                        style={[
                                            styles.aiCircle,
                                            (backendConnected && (inputText.trim() || isProcessing)) ? styles.sendActiveCircle : { backgroundColor: '#E0E0E0' }
                                        ]}
                                        onPress={handleSend}
                                        disabled={isProcessing || !backendConnected}
                                    >
                                        <MaterialIcons
                                            name={(!backendConnected || isProcessing) ? "hourglass-empty" : "arrow-upward"}
                                            size={20}
                                            color={backendConnected ? "white" : "#999"}
                                        />
                                    </TouchableOpacity>
                                )}
                            </View>
                        </View>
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
    container: { flex: 1, backgroundColor: '#FFFFFF' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 8,
        paddingVertical: 10,
        backgroundColor: 'transparent',
    },
    headerBtn: { padding: 10 },
    headerTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4
    },
    headerTitleText: {
        fontSize: 18,
        fontWeight: '600',
        color: '#1A1A1A',
        maxWidth: 200
    },
    listHeader: {
        paddingTop: 10,
        paddingBottom: 20,
        alignItems: 'flex-end',
        paddingHorizontal: 16,
    },
    analysisBadge: {
        backgroundColor: '#F3EFE7',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E8E4D9',
    },
    analysisBadgeText: {
        fontSize: 14,
        color: '#666',
        fontWeight: '500',
    },
    chatList: {
        paddingHorizontal: 20,
        paddingBottom: 20
    },
    botMessageRow: {
        marginBottom: 32,
        width: '100%'
    },
    userMessageRow: {
        alignSelf: 'flex-end',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 20,
        marginBottom: 32,
        maxWidth: '85%',
        borderWidth: 1,
        borderColor: '#000000',
    },
    userMessageText: {
        fontSize: 17,
        color: '#1A1A1A',
        lineHeight: 24
    },
    botText: {
        fontSize: 21,
        lineHeight: 32,
        color: '#000000',
        fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    },
    botActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 20,
        marginTop: 16,
        paddingTop: 8,
    },
    voiceControlsContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    timelineContainer: {
        flex: 1,
        height: 6,
        backgroundColor: '#f1f3f4',
        borderRadius: 3,
        marginRight: 4,
        overflow: 'hidden',
        maxWidth: 120,
        borderWidth: 1,
        borderColor: '#dadce0',
    },
    timelineProgress: {
        height: '100%',
        backgroundColor: '#1A1A1A',
        borderRadius: 3,
    },
    timeText: {
        fontSize: 12,
        color: '#5f6368',
        marginRight: 4,
        fontFamily: Platform.OS === 'android' ? 'monospace' : 'Courier',
    },
    // Markdown Styling
    h1: {
        fontSize: 34,
        fontWeight: '900',
        color: '#000000',
        marginBottom: 16,
        marginTop: 20,
        fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    },
    h2: {
        fontSize: 24,
        fontWeight: '900',
        color: '#000000',
        marginBottom: 12,
        marginTop: 16,
        fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    },
    h3: {
        fontSize: 21,
        fontWeight: '900',
        color: '#1A1A1A',
        marginBottom: 8,
        marginTop: 12,
        fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
        textDecorationLine: 'underline',
    },
    paragraph: {
        marginBottom: 20,
        fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    },
    bulletRow: { flexDirection: 'row', marginBottom: 12, paddingLeft: 8 },
    bulletDot: { fontSize: 21, color: '#000000', marginRight: 12 },
    bulletText: {
        flex: 1,
        fontSize: 21,
        lineHeight: 32,
        color: '#000000',
        fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    },
    hr: { height: 1, backgroundColor: '#E8E4D9', marginVertical: 20 },
    responseDivider: {
        height: 1,
        backgroundColor: '#000000',
        marginBottom: 32,
        width: '100%',
        opacity: 0.4,
    },

    // Input Bar (in normal flow, not absolute)
    inputContainer: {
        paddingHorizontal: 0,
    },
    inputPill: {
        backgroundColor: '#FFFFFF',
        borderRadius: 0,
        paddingTop: 12,
        paddingBottom: Platform.OS === 'ios' ? 60 : 48, // More white space at bottom
        paddingHorizontal: 20,
        borderTopWidth: 1,
        borderColor: 'rgba(241, 243, 244, 0.5)',
        // Flat look for docked bar
        elevation: 0,
    },
    pillInput: {
        fontSize: 19,
        color: '#4D4D4D',
        paddingVertical: 8,
        maxHeight: 120,
    },
    pillActionsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 4,
    },
    pillLeftActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    pillActionSmall: {
        padding: 4,
    },
    pillRightActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    fastBadge: {
        backgroundColor: '#F8F9FA',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#E8EAED',
    },
    fastBadgeText: {
        fontSize: 14,
        fontWeight: '500',
        color: '#4D4D4D',
    },
    micCircle: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#F8F9FA',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#E8EAED',
    },
    micCircleActive: {
        backgroundColor: '#EA4335', // Google Red for recording
        borderColor: '#EA4335',
    },
    aiCircle: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#E8F0FE', // Light blue tint
        justifyContent: 'center',
        alignItems: 'center',
    },
    sendActiveCircle: {
        backgroundColor: '#1A1A1A',
    },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
    modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 24, paddingBottom: 40 },
    modalTitle: { fontSize: 22, fontWeight: '700', marginBottom: 24, textAlign: 'center', color: '#1f1f1f' },
    langOption: { paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: '#f1f3f4' },
    langText: { fontSize: 19, textAlign: 'center', color: '#1f1f1f' },
    closeModalBtn: { marginTop: 16, padding: 12 },
    closeModalText: { fontSize: 17, textAlign: 'center', color: '#5f6368', fontWeight: '500' },
    scrollToBottomBtn: {
        position: 'absolute',
        bottom: 110,
        right: 20,
        backgroundColor: '#1A1A1A',
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 5,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3.84,
    },
});

export default ChatScreen;
