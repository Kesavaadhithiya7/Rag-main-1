import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
    View,
    Text,
    FlatList,
    TouchableOpacity,
    StyleSheet,
    RefreshControl,
    Alert,
    Modal,
    TextInput,
    ActivityIndicator,
    StatusBar,
    Platform,
    Animated,
    Dimensions,
    Linking,
    Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons, AntDesign, Entypo } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { Colors, Spacing, Typography, BorderRadius, Elevation } from '../styles/theme';
import { useAuth } from '../context/AuthContext';
import { getRecentFiles, listFiles, uploadFile, createFolder, getFileIcon, formatDate } from '../services/driveApi';
import Header from '../components/Header';
import RecentFiles from '../components/RecentFiles';
import FileCard from '../components/FileCard';
import ChatCard from '../components/ChatCard';
import ActionButtons from '../components/ActionButtons';
import AsyncStorage from '@react-native-async-storage/async-storage';

const HomeScreen = ({ navigation }) => {
    const { accessToken, user, signOut } = useAuth();
    const [recentFiles, setRecentFiles] = useState([]);
    const [allFiles, setAllFiles] = useState([]);
    const [isLoadingRecent, setIsLoadingRecent] = useState(true);
    const [isLoadingFiles, setIsLoadingFiles] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [showNewFolderModal, setShowNewFolderModal] = useState(false);
    const [newFolderName, setNewFolderName] = useState('');
    const [isCreating, setIsCreating] = useState(false);
    const [showProfileMenu, setShowProfileMenu] = useState(false);
    const [activeTab, setActiveTab] = useState('recent');
    const [recentChats, setRecentChats] = useState([]);
    const [selectionMode, setSelectionMode] = useState(false);
    const [selectedFiles, setSelectedFiles] = useState(new Set());
    const [isUploading, setIsUploading] = useState(false);
    const [expandedAbout, setExpandedAbout] = useState(false);
    const [expandedDeveloper, setExpandedDeveloper] = useState(false);

    // Drawer animation
    const screenWidth = Dimensions.get('window').width;
    const slideAnim = useRef(new Animated.Value(screenWidth)).current;

    useEffect(() => {
        if (showProfileMenu) {
            Animated.timing(slideAnim, {
                toValue: 0,
                duration: 300,
                useNativeDriver: true,
            }).start();
        } else {
            Animated.timing(slideAnim, {
                toValue: screenWidth,
                duration: 250,
                useNativeDriver: true,
            }).start();
        }
    }, [showProfileMenu]);

    const closeProfileMenu = () => {
        Animated.timing(slideAnim, {
            toValue: screenWidth,
            duration: 250,
            useNativeDriver: true,
        }).start(() => {
            setShowProfileMenu(false);
        });
    };
    useEffect(() => {
        if (accessToken) {
            loadData();
        }
    }, [accessToken]);

    useEffect(() => {
        if (activeTab === 'recent' && user) {
            loadRecentChats();
        }
    }, [activeTab, user]);

    const loadRecentChats = async () => {
        try {
            // Use specific key for this account (Pattern from user request)
            const userKey = user?.sub || user?.id || user?.email || 'guest';
            const STORAGE_KEY = `@recent_chats_${userKey}`;

            let data = await AsyncStorage.getItem(STORAGE_KEY);

            // If no data for this user, check if we need to clean up the old universal key
            if (!data) {
                const oldData = await AsyncStorage.getItem('@recent_chats');
                if (oldData) {
                    await AsyncStorage.removeItem('@recent_chats');
                }
            }

            if (data) {
                setRecentChats(JSON.parse(data));
            } else {
                setRecentChats([]);
            }
        } catch (e) {
            console.error("[Storage] Failed to load secure chats:", e);
        }
    };

    const loadData = async () => {
        await Promise.all([loadRecentFiles(), loadAllFiles()]);
    };

    const loadRecentFiles = async () => {
        try {
            setIsLoadingRecent(true);
            const result = await getRecentFiles(accessToken, 10);
            setRecentFiles(result.files || []);
        } catch (error) {
            console.error('Failed to load recent files:', error);
            // Only alert if it's the active tab or a critical error
            if (activeTab === 'files') {
                Alert.alert('Drive Error', error.message || 'Failed to load recent files');
            }
        } finally {
            setIsLoadingRecent(false);
        }
    };

    const loadAllFiles = async () => {
        try {
            setIsLoadingFiles(true);
            const result = await listFiles(accessToken, { pageSize: 30 });
            setAllFiles(result.files || []);
        } catch (error) {
            console.error('Failed to load files:', error);
            if (activeTab === 'files') {
                Alert.alert('Drive Error', error.message || 'Failed to load My Drive files');
            }
        } finally {
            setIsLoadingFiles(false);
        }
    };

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await loadData();
        setRefreshing(false);
    }, [accessToken]);

    const handleUpload = async () => {
        if (!accessToken) {
            Alert.alert('Sign In Required', 'Please sign in with Google to upload files to your Drive.');
            return;
        }

        try {
            const result = await DocumentPicker.getDocumentAsync({
                copyToCacheDirectory: true,
                multiple: false,
            });

            if (!result.canceled && result.assets?.length > 0) {
                const file = result.assets[0];
                try {
                    setIsUploading(true);
                    const uploadedFile = await uploadFile(
                        accessToken,
                        file.uri,
                        file.name || 'document',
                        file.mimeType || 'application/octet-stream'
                    );

                    // Refresh file lists
                    loadData();
                    setIsUploading(false);

                    Alert.alert('Success', 'File uploaded successfully!');

                    // Navigate directly to chat with the new file
                    navigation.navigate('Chat', {
                        sources: [{
                            id: uploadedFile.id,
                            name: uploadedFile.name,
                            mimeType: uploadedFile.mimeType
                        }]
                    });
                } catch (err) {
                    setIsUploading(false);
                    console.error('[Home] Upload error:', err);
                    Alert.alert('Upload Failed', err.message || 'Failed to upload file to Google Drive');
                }
            }
        } catch (error) {
            console.error('[Home] Picker error:', error);
            Alert.alert('Error', 'Failed to pick file');
        }
    };

    const handleCamera = async () => {
        try {
            const { status } = await ImagePicker.requestCameraPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert('Permission Required', 'Camera permission is needed to take photos');
                return;
            }

            const result = await ImagePicker.launchCameraAsync({
                mediaTypes: ImagePicker.MediaTypeOptions.Images,
                quality: 0.8,
            });

            if (!result.canceled && result.assets?.length > 0) {
                const photo = result.assets[0];
                const fileName = `Photo_${new Date().toISOString().replace(/[:.]/g, '-')}.jpg`;

                try {
                    setIsUploading(true);
                    const uploadedFile = await uploadFile(
                        accessToken,
                        photo.uri,
                        fileName,
                        'image/jpeg'
                    );
                    loadData();
                    setIsUploading(false);
                    // Navigate directly to chat with the new photo
                    navigation.navigate('Chat', {
                        sources: [{
                            id: uploadedFile.id,
                            name: uploadedFile.name,
                            mimeType: uploadedFile.mimeType
                        }]
                    });
                } catch (err) {
                    setIsUploading(false);
                    Alert.alert('Error', 'Failed to upload photo');
                }
            }
        } catch (error) {
            console.error('[Camera] Error launching camera:', error);
            Alert.alert('Error', `Failed to open camera: ${error.message || 'Unknown error'}`);
        }
    };

    const handleNewFolder = async () => {
        if (!newFolderName.trim()) return;

        setIsCreating(true);
        try {
            await createFolder(accessToken, newFolderName.trim());
            setShowNewFolderModal(false);
            setNewFolderName('');
            Alert.alert('Success', 'Folder created successfully!');
            loadData();
        } catch (error) {
            Alert.alert('Error', 'Failed to create folder');
        } finally {
            setIsCreating(false);
        }
    };

    const handleFilePress = (file) => {
        if (selectionMode) {
            handleSelect(file);
            return;
        }

        if (file.mimeType === 'application/vnd.google-apps.folder') {
            navigation.navigate('FileBrowser', { folderId: file.id, folderName: file.name });
        } else {
            // Open RAG ChatBot for this file
            navigation.navigate('Chat', {
                sources: [{ id: file.id, name: file.name, mimeType: file.mimeType }]
            });
        }
    };

    const handleSelect = (file) => {
        if (file.mimeType === 'application/vnd.google-apps.folder') return;

        setSelectedFiles((prev) => {
            const next = new Set(prev);
            const fileKey = file.id;

            // We store the full file object in a map for easy retrieval when starting chat
            // But for the Set we just use the ID
            if (next.has(fileKey)) {
                next.delete(fileKey);
            } else {
                next.add(fileKey);
                setSelectionMode(true);
            }

            if (next.size === 0) setSelectionMode(false);
            return next;
        });
    };

    const handleStartMultiChat = () => {
        const selectedFilesList = allFiles.filter(f => selectedFiles.has(f.id))
            .map(f => ({ id: f.id, name: f.name, mimeType: f.mimeType }));

        if (selectedFilesList.length === 0) return;

        setSelectionMode(false);
        setSelectedFiles(new Set());
        navigation.navigate('Chat', { sources: selectedFilesList });
    };

    const handleChatPress = (chat) => {
        navigation.navigate('Chat', {
            sources: [{ id: chat.fileId, name: chat.fileName, mimeType: chat.mimeType }]
        });
    };

    const handleDeleteChat = (chat) => {
        Alert.alert(
            'Delete Chat',
            'Are you sure you want to delete this chat?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const userKey = user?.sub || user?.id || user?.email || 'guest';
                            const STORAGE_KEY = `@recent_chats_${userKey}`;
                            const updatedChats = recentChats.filter(c => c.fileId !== chat.fileId);

                            await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updatedChats));
                            setRecentChats(updatedChats);
                        } catch (e) {
                            console.error("[Storage] Failed to delete chat:", e);
                            Alert.alert('Error', 'Failed to delete chat session.');
                        }
                    },
                },
            ]
        );
    };

    const handlePreview = (file) => {
        navigation.navigate('FilePreview', { file });
    };

    const handleSignOut = () => {
        Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Sign Out',
                style: 'destructive',
                onPress: async () => {
                    await signOut();
                },
            },
        ]);
    };

    const handleSwitchAccount = async () => {
        // Since we go back to Login screen on signOut, this effectively allows switching
        await signOut();
    };

    const tabs = [
        { key: 'recent', label: 'Recent', icon: 'access-time' },
        { key: 'files', label: 'My Drive', icon: 'folder' },
        { key: 'shared', label: 'Shared', icon: 'people' },
        { key: 'starred', label: 'Starred', icon: 'star' },
    ];

    const renderHeader = () => (
        <View>
            {/* Tabs */}
            <View style={styles.tabContainer}>
                <FlatList
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    data={tabs}
                    keyExtractor={(item) => item.key}
                    contentContainerStyle={styles.tabBar}
                    renderItem={({ item }) => (
                        <TouchableOpacity
                            style={[styles.tab, activeTab === item.key && styles.activeTab]}
                            onPress={() => setActiveTab(item.key)}
                            activeOpacity={0.7}
                        >
                            <Text
                                style={[
                                    styles.tabText,
                                    activeTab === item.key && styles.activeTabText,
                                ]}
                            >
                                {item.label}
                            </Text>
                        </TouchableOpacity>
                    )}
                />
            </View>

            {/* Quick Access / Recent - Visible ONLY in My Drive tab, removed from Recent tab as requested */}
            {activeTab === 'files' && recentFiles && (
                <RecentFiles
                    files={recentFiles}
                    isLoading={isLoadingRecent}
                    onFilePress={handleFilePress}
                />
            )}

            {/* Section Header for Recent Chats */}
            {activeTab === 'recent' && recentChats.length > 0 && (
                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Recent Chat</Text>
                </View>
            )}
        </View>
    );

    // Determine which data to show in the main list based on the active tab
    const listData = useMemo(() => {
        switch (activeTab) {
            case 'recent':
                // Only show recent RAG chats in the Recent tab
                return recentChats.map(c => ({ ...c, type: 'chat', key: `chat-${c.fileId}` }));
            case 'files':
                return allFiles;
            case 'shared':
            case 'starred':
                return []; // Placeholder for future features
            default:
                return allFiles;
        }
    }, [activeTab, recentChats, allFiles]);

    const isListLoading = useMemo(() => {
        return activeTab === 'recent' ? false : isLoadingFiles; // Chats load instantly from local storage
    }, [activeTab, isLoadingFiles]);

    // Memoize renderItem to prevent re-creating on every render
    const renderItem = useCallback(({ item }) => (
        item.type === 'chat' ? (
            <ChatCard chat={item} onPress={handleChatPress} onDelete={handleDeleteChat} />
        ) : (
            <FileCard
                file={item}
                onPress={handleFilePress}
                onPreview={handlePreview}
                isSelected={selectedFiles.has(item.id)}
                onSelect={handleSelect}
                selectionMode={selectionMode}
            />
        )
    ), [handleChatPress, handleDeleteChat, handleFilePress, handlePreview, selectedFiles, handleSelect, selectionMode]);

    const keyExtractor = useCallback((item) => item.key || item.fileId || item.id, []);

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <StatusBar barStyle="dark-content" backgroundColor={Colors.background} />

            {/* Header */}
            <Header
                user={user}
                onLogoPress={() => setActiveTab('recent')}
                onProfilePress={() => setShowProfileMenu(true)}
                onSearchPress={() => navigation.navigate('FileBrowser', { searchMode: true })}
            />

            {/* Uploading Overlay */}
            {isUploading && (
                <View style={styles.uploadOverlay}>
                    <ActivityIndicator size="large" color={Colors.primary} />
                    <Text style={styles.uploadText}>Uploading to Drive...</Text>
                </View>
            )}
            {/* File List */}
            <FlatList
                data={listData}
                keyExtractor={keyExtractor}
                renderItem={renderItem}
                ListHeaderComponent={renderHeader}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        colors={[Colors.primary]}
                    />
                }
                ListEmptyComponent={
                    !isListLoading ? (
                        <View style={styles.emptyContainer}>
                            <MaterialIcons
                                name={activeTab === 'files' ? "folder-open" : "history"}
                                size={48}
                                color={Colors.lightGray}
                            />
                            <Text style={styles.emptyTitle}>
                                {activeTab === 'files' ? "No files yet" : "No recent files"}
                            </Text>
                            <Text style={styles.emptySubtitle}>
                                {activeTab === 'files' ? "Upload or create some files to get started" : "Files you open will appear here"}
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.loadingContainer}>
                            <ActivityIndicator size="large" color={Colors.primary} />
                        </View>
                    )
                }
                contentContainerStyle={styles.listContent}
                removeClippedSubviews={true}
                maxToRenderPerBatch={10}
                windowSize={5}
                initialNumToRender={8}
            />

            {selectionMode ? (
                <View style={styles.selectionFABContainer}>
                    <TouchableOpacity
                        style={styles.cancelSelectionBtn}
                        onPress={() => {
                            setSelectionMode(false);
                            setSelectedFiles(new Set());
                        }}
                    >
                        <MaterialIcons name="close" size={24} color={Colors.textPrimary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.startMultiChatBtn}
                        onPress={handleStartMultiChat}
                    >
                        <MaterialIcons name="forum" size={24} color={Colors.textOnPrimary} />
                        <Text style={styles.startMultiChatText}>Chat with {selectedFiles.size}</Text>
                    </TouchableOpacity>
                </View>
            ) : (
                <ActionButtons
                    onCamera={handleCamera}
                    onCreateNew={handleUpload}
                />
            )}
            {/* New Folder Modal */}
            <Modal
                visible={showNewFolderModal}
                transparent
                animationType="fade"
                onRequestClose={() => setShowNewFolderModal(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>New folder</Text>
                        <TextInput
                            style={styles.modalInput}
                            placeholder="Folder name"
                            placeholderTextColor={Colors.textTertiary}
                            value={newFolderName}
                            onChangeText={setNewFolderName}
                            autoFocus
                        />
                        <View style={styles.modalButtons}>
                            <TouchableOpacity
                                style={styles.modalButton}
                                onPress={() => {
                                    setShowNewFolderModal(false);
                                    setNewFolderName('');
                                }}
                            >
                                <Text style={styles.modalButtonText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.modalButton, styles.modalButtonPrimary]}
                                onPress={handleNewFolder}
                                disabled={!newFolderName.trim() || isCreating}
                            >
                                {isCreating ? (
                                    <ActivityIndicator size="small" color={Colors.textOnPrimary} />
                                ) : (
                                    <Text style={[styles.modalButtonText, styles.modalButtonTextPrimary]}>
                                        Create
                                    </Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Profile Menu Drawer (Google Account Switcher Style) */}
            <Modal
                visible={showProfileMenu}
                transparent
                animationType="fade"
                onRequestClose={closeProfileMenu}
            >
                <TouchableOpacity
                    style={styles.profileOverlay}
                    activeOpacity={1}
                    onPress={closeProfileMenu}
                >
                    <Animated.View
                        style={[
                            styles.googleAccountModal,
                            { transform: [{ translateX: slideAnim }] }
                        ]}
                    >
                        {/* Status bar offset for full screen drawer on Android */}
                        <View style={{ height: Platform.OS === 'android' ? StatusBar.currentHeight : 0 }} />

                        {/* Close button row */}
                        <View style={styles.modalTopBar}>
                            <TouchableOpacity onPress={closeProfileMenu}>
                                <MaterialIcons name="close" size={24} color={Colors.textSecondary} />
                            </TouchableOpacity>
                            <Image
                                source={require('../../assets/top_logo.jpg')}
                                style={styles.googleLogoSmall}
                                resizeMode="contain"
                            />
                            <View style={{ width: 24 }} />
                        </View>

                        {/* Current User */}
                        <View style={styles.accountCard}>
                            {user?.picture ? (
                                <Image source={{ uri: user.picture }} style={styles.largeAvatar} />
                            ) : (
                                <View style={[styles.largeAvatar, { backgroundColor: Colors.primary }]}>
                                    <Text style={styles.largeAvatarInitial}>
                                        {user?.name?.charAt(0) || user?.email?.charAt(0) || 'U'}
                                    </Text>
                                </View>
                            )}
                            <Text style={styles.accountName}>{user?.name || 'User'}</Text>
                            <Text style={styles.accountEmail}>{user?.email || ''}</Text>
                        </View>

                        <View style={styles.accountDivider} />

                        {/* Account options */}
                        <View style={styles.otherAccountsList}>
                            {/* About DriveDrop */}
                            <TouchableOpacity
                                style={styles.accountRow}
                                onPress={() => setExpandedAbout(!expandedAbout)}
                            >
                                <View style={styles.iconCircle}>
                                    <MaterialIcons name="info-outline" size={20} color={Colors.textPrimary} />
                                </View>
                                <Text style={styles.accountRowText}>About DriveDrop</Text>
                                <MaterialIcons
                                    name={expandedAbout ? "keyboard-arrow-up" : "keyboard-arrow-down"}
                                    size={20}
                                    color={Colors.textSecondary}
                                    style={{ marginLeft: 'auto' }}
                                />
                            </TouchableOpacity>
                            {expandedAbout && (
                                <View style={styles.expandedContent}>
                                    <Text style={styles.expandedText}>
                                        DriveDrop is an AI-based RAG assistant developed in March 2026 by Kesava Adhithiya C. It is designed to assist with research and information retrieval.
                                    </Text>
                                </View>
                            )}

                            {/* Developer Info */}
                            <TouchableOpacity
                                style={styles.accountRow}
                                onPress={() => setExpandedDeveloper(!expandedDeveloper)}
                            >
                                <View style={styles.iconCircle}>
                                    <MaterialIcons name="code" size={20} color={Colors.textPrimary} />
                                </View>
                                <Text style={styles.accountRowText}>Developer Info</Text>
                                <MaterialIcons
                                    name={expandedDeveloper ? "keyboard-arrow-up" : "keyboard-arrow-down"}
                                    size={20}
                                    color={Colors.textSecondary}
                                    style={{ marginLeft: 'auto' }}
                                />
                            </TouchableOpacity>
                            {expandedDeveloper && (
                                <View style={styles.expandedContent}>
                                    <Text style={styles.expandedText}>
                                        Drivedrop is designed and developed by Kesava Adhithiya C.
                                    </Text>
                                    <Text style={styles.expandedText}>Contact: kesavaadhithiya7@gmail.com</Text>
                                    <Text style={styles.expandedText}>Phone: 9363294125</Text>
                                </View>
                            )}

                            <TouchableOpacity
                                style={styles.accountRow}
                                onPress={() => {
                                    Linking.openURL('https://www.linkedin.com/in/kesava-adhithiya-c-259977355?utm_source=share_via&utm_content=profile&utm_medium=member_android');
                                }}
                            >
                                <View style={[styles.iconCircle, { backgroundColor: '#0077B5', borderPadding: 4 }]}>
                                    <Entypo name="linkedin" size={18} color="white" />
                                </View>
                                <Text style={styles.accountRowText}>LinkedIn Profile</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.accountRow, styles.signOutRow]}
                                onPress={() => {
                                    closeProfileMenu();
                                    handleSignOut();
                                }}
                            >
                                <View style={[styles.iconCircle]}>
                                    <MaterialIcons name="logout" size={20} color={Colors.textPrimary} />
                                </View>
                                <Text style={[styles.accountRowText, styles.signOutText]}>Sign out</Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.accountDivider} />

                        {/* Footer links */}
                        <View style={styles.modalFooterLinks}>
                            <Text style={styles.footerLinkText}>Privacy Policy</Text>
                            <Text style={styles.footerLinkDot}>•</Text>
                            <Text style={styles.footerLinkText}>Terms of Service</Text>
                        </View>
                    </Animated.View>
                </TouchableOpacity>
            </Modal>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.background,
    },
    quickActions: {
        flexDirection: 'row',
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.md,
        gap: Spacing.md,
        backgroundColor: Colors.background,
        borderBottomWidth: 1,
        borderBottomColor: Colors.extraLightGray,
    },
    quickActionButton: {
        flex: 1,
        alignItems: 'center',
        gap: 6,
    },
    quickActionIcon: {
        width: 48,
        height: 48,
        borderRadius: 12,
        backgroundColor: Colors.surfaceVariant,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: Colors.extraLightGray,
    },
    quickActionText: {
        ...Typography.caption,
        color: Colors.textSecondary,
        fontWeight: '500',
    },
    tabContainer: {
        backgroundColor: Colors.background,
        borderBottomWidth: 1,
        borderBottomColor: Colors.extraLightGray,
    },
    tabBar: {
        paddingHorizontal: Spacing.md,
        paddingVertical: 12,
        gap: 8,
    },
    tab: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 4,
    },
    activeTab: {
        backgroundColor: '#e8eaed', // Light grey pill background
    },
    tabText: {
        fontSize: 14,
        color: '#000000',
        fontWeight: '500',
    },
    activeTabText: {
        color: '#000000',
        fontWeight: '700', // Increased weight for active tab
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.md,
    },
    sectionTitle: {
        fontSize: 20,
        color: '#000000',
        fontWeight: 'bold',
    },
    listContent: {
        paddingBottom: 120,
    },
    emptyContainer: {
        alignItems: 'center',
        paddingVertical: Spacing.xxl,
        gap: Spacing.sm,
    },
    emptyTitle: {
        ...Typography.h3,
        color: Colors.textSecondary,
    },
    emptySubtitle: {
        ...Typography.body2,
        color: Colors.textTertiary,
        textAlign: 'center',
    },
    loadingContainer: {
        paddingVertical: Spacing.xxl,
        alignItems: 'center',
    },
    // Modal styles
    modalOverlay: {
        flex: 1,
        backgroundColor: Colors.overlay,
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        width: '85%',
        backgroundColor: Colors.surface,
        borderRadius: BorderRadius.lg,
        padding: Spacing.lg,
        ...Elevation.high,
    },
    modalTitle: {
        ...Typography.h3,
        marginBottom: Spacing.lg,
    },
    modalInput: {
        borderWidth: 1,
        borderColor: Colors.lightGray,
        borderRadius: BorderRadius.md,
        paddingHorizontal: Spacing.md,
        paddingVertical: 12,
        ...Typography.body1,
        color: Colors.textPrimary,
        marginBottom: Spacing.lg,
    },
    modalButtons: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: Spacing.sm,
    },
    modalButton: {
        paddingHorizontal: Spacing.lg,
        paddingVertical: 10,
        borderRadius: BorderRadius.xl,
    },
    modalButtonPrimary: {
        backgroundColor: Colors.primary,
    },
    modalButtonText: {
        ...Typography.subtitle2,
        color: Colors.primary,
    },
    modalButtonTextPrimary: {
        color: Colors.textOnPrimary,
    },
    // Google Account Modal Styles
    profileOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.4)', // Dim background
        flexDirection: 'row', // Align content horizontally
        justifyContent: 'flex-end', // Push drawer to the right side
    },
    googleAccountModal: {
        width: '85%',
        height: '100%', // Full height for the drawer style
        maxWidth: 350,
        backgroundColor: Colors.surface,
        overflow: 'hidden',
        paddingVertical: Spacing.md,
        ...Elevation.high,
    },
    modalTopBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: Spacing.lg,
        marginBottom: Spacing.md,
    },
    googleLogoSmall: {
        width: 100,
        height: 30,
    },
    accountCard: {
        alignItems: 'center',
        paddingHorizontal: Spacing.lg,
        paddingBottom: Spacing.lg,
    },
    largeAvatar: {
        width: 72,
        height: 72,
        borderRadius: 36,
        marginBottom: Spacing.sm,
        justifyContent: 'center',
        alignItems: 'center',
    },
    largeAvatarInitial: {
        fontSize: 32,
        color: Colors.textOnPrimary,
        fontWeight: '500',
    },
    accountName: {
        ...Typography.subtitle1,
        color: Colors.textPrimary,
        fontWeight: '500',
        marginBottom: 2,
    },
    accountEmail: {
        ...Typography.body2,
        color: Colors.textSecondary,
        marginBottom: Spacing.lg,
    },
    manageAccountBtn: {
        borderWidth: 1,
        borderColor: Colors.lightGray,
        borderRadius: 100,
        paddingVertical: 8,
        paddingHorizontal: 20,
    },
    manageAccountText: {
        color: Colors.textPrimary,
        fontWeight: '500',
        fontSize: 14,
    },
    accountDivider: {
        height: 1,
        backgroundColor: Colors.extraLightGray,
        width: '100%',
    },
    otherAccountsList: {
        paddingVertical: Spacing.sm,
    },
    accountRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: Spacing.lg,
    },
    expandedContent: {
        paddingHorizontal: Spacing.lg + 48,
        paddingBottom: 12,
    },
    expandedText: {
        fontSize: 14,
        color: Colors.textSecondary,
        lineHeight: 20,
        marginBottom: 6,
        fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    },
    iconCircle: {
        width: 32,
        height: 32,
        // No background color to match the generic icons in the screenshot better, but can add if needed
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: Spacing.md,
    },
    accountRowText: {
        ...Typography.body1,
        color: Colors.textPrimary,
        fontWeight: '500',
    },
    modalFooterLinks: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        paddingTop: Spacing.md,
    },
    footerLinkText: {
        color: Colors.textSecondary,
        fontSize: 12,
    },
    footerLinkDot: {
        color: Colors.textSecondary,
        fontSize: 12,
        marginHorizontal: 8,
    },
    selectionFABContainer: {
        position: 'absolute',
        bottom: 30,
        left: 20,
        right: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    cancelSelectionBtn: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: Colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        ...Elevation.medium,
    },
    startMultiChatBtn: {
        flex: 1,
        height: 56,
        borderRadius: 28,
        backgroundColor: Colors.primary,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        ...Elevation.medium,
    },
    startMultiChatText: {
        color: Colors.textOnPrimary,
        fontSize: 16,
        fontWeight: '600',
    },
    uploadOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(255, 255, 255, 0.8)',
        zIndex: 1000,
        justifyContent: 'center',
        alignItems: 'center',
    },
    uploadText: {
        marginTop: 12,
        ...Typography.body1,
        color: Colors.textPrimary,
        fontWeight: '500',
    },
    signOutRow: {
        marginTop: 4,
        borderTopWidth: 1,
        borderTopColor: Colors.extraLightGray,
        paddingTop: 12,
    },
    signOutIconCircle: {
        backgroundColor: Colors.extraLightGray,
    },
    signOutText: {
        color: Colors.textPrimary,
        fontWeight: '600',
    },
});

export default HomeScreen;
