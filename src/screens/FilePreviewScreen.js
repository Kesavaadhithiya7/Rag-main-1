import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Dimensions, Platform, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
const Pdf = Platform.OS !== 'web' ? require('react-native-pdf').default : null;
import * as WebBrowser from 'expo-web-browser';
import { useAuth } from '../context/AuthContext';
import { Colors, Spacing, Typography } from '../styles/theme';

const { width, height } = Dimensions.get('window');

const FilePreviewScreen = ({ route, navigation }) => {
    const { file } = route.params;
    const { accessToken } = useAuth();
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    const isImage = file.mimeType.startsWith('image/');
    const isPDF = file.mimeType === 'application/pdf';

    // For other files (Docs, Sheets, etc), we'll use the Google WebView link
    const isOtherPreviewable =
        file.mimeType.includes('vnd.google-apps') ||
        file.mimeType.includes('word') ||
        file.mimeType.includes('presentation') ||
        file.mimeType.includes('spreadsheet');

    const previewUrl = `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`;

    useEffect(() => {
        if (!isImage && !isPDF && isOtherPreviewable) {
            handleOpenExternal();
        } else if (!isImage && !isPDF) {
            setError("Direct preview is not available for this file type. You can read its content in the AI Chat.");
            setIsLoading(false);
        }
    }, []);

    const handleOpenExternal = async () => {
        try {
            // Using a specialized Google Drive viewer URL that handles authentication via browser session if possible,
            // or falls back to the official webViewLink.
            const viewerUrl = `https://docs.google.com/viewer?url=${encodeURIComponent(previewUrl)}&access_token=${accessToken}`;
            await WebBrowser.openBrowserAsync(file.webViewLink || viewerUrl);
            navigation.goBack();
        } catch (err) {
            setError("Could not open preview in browser.");
            setIsLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="arrow-back" size={24} color={Colors.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.headerTitle} numberOfLines={1}>{file.name}</Text>
                <TouchableOpacity
                    onPress={() => navigation.navigate('Chat', { sources: [file] })}
                    style={styles.chatHeaderButton}
                >
                    <MaterialIcons name="forum" size={22} color={Colors.primary} />
                </TouchableOpacity>
            </View>

            <View style={styles.content}>
                {isLoading && (isImage || isPDF) && (
                    <View style={styles.loaderContainer}>
                        <ActivityIndicator size="large" color={Colors.primary} />
                        <Text style={styles.loaderText}>Loading preview...</Text>
                    </View>
                )}

                {error ? (
                    <View style={styles.errorContainer}>
                        <MaterialIcons name="info-outline" size={48} color={Colors.lightGray} />
                        <Text style={styles.errorText}>{error}</Text>
                        <TouchableOpacity
                            style={styles.chatButton}
                            onPress={() => navigation.navigate('Chat', { sources: [file] })}
                        >
                            <Text style={styles.chatButtonText}>Open in AI Chat</Text>
                        </TouchableOpacity>
                    </View>
                ) : isPDF ? (
                    <Pdf
                        source={{
                            uri: previewUrl,
                            headers: { Authorization: `Bearer ${accessToken}` },
                            cache: true
                        }}
                        style={styles.pdf}
                        onLoadComplete={() => setIsLoading(false)}
                        onError={(err) => {
                            console.log(err);
                            setError("Failed to load PDF preview.");
                            setIsLoading(false);
                        }}
                    />
                ) : isImage ? (
                    <Image
                        source={{
                            uri: previewUrl,
                            headers: { Authorization: `Bearer ${accessToken}` }
                        }}
                        style={styles.image}
                        resizeMode="contain"
                        onLoadEnd={() => setIsLoading(false)}
                        onError={() => {
                            setError("Failed to load image preview.");
                            setIsLoading(false);
                        }}
                    />
                ) : null}
            </View>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.surface,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: Spacing.md,
        paddingVertical: Spacing.sm,
        borderBottomWidth: 1,
        borderBottomColor: Colors.extraLightGray,
    },
    backButton: {
        padding: 8,
    },
    chatHeaderButton: {
        padding: 8,
    },
    headerTitle: {
        ...Typography.subtitle1,
        color: Colors.textPrimary,
        flex: 1,
        textAlign: 'center',
    },
    content: {
        flex: 1,
        backgroundColor: '#f1f3f4',
        justifyContent: 'center',
        alignItems: 'center',
    },
    image: {
        width: width,
        height: height * 0.8,
    },
    pdf: {
        flex: 1,
        width: width,
        height: height * 0.8,
        backgroundColor: '#f1f3f4',
    },
    loaderContainer: {
        position: 'absolute',
        zIndex: 1,
        alignItems: 'center',
    },
    loaderText: {
        marginTop: 10,
        ...Typography.caption,
        color: Colors.textSecondary,
    },
    errorContainer: {
        padding: Spacing.xl,
        alignItems: 'center',
    },
    errorText: {
        ...Typography.body1,
        color: Colors.textSecondary,
        textAlign: 'center',
        marginTop: 16,
        marginBottom: 24,
    },
    chatButton: {
        backgroundColor: Colors.primary,
        paddingVertical: 12,
        paddingHorizontal: 24,
        borderRadius: 24,
    },
    chatButtonText: {
        color: Colors.textOnPrimary,
        fontWeight: '600',
    }
});

export default FilePreviewScreen;
