import React from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Colors, Spacing, Elevation, BorderRadius, Typography } from '../styles/theme';
import { getFileIcon, formatDate } from '../services/driveApi';

// Uniform light blue color matching user's request
const CARD_BG_COLOR = '#e8f0fe';

const Separator = () => <View style={{ width: 12 }} />;

// Hash function not needed for uniform color

const getEmojiForMime = (mime) => {
    if (mime?.includes('pdf')) return '📜';
    if (mime?.includes('presentation') || mime?.includes('powerpoint')) return '📊';
    if (mime?.includes('document') || mime?.includes('word')) return '📄';
    if (mime?.includes('spreadsheet') || mime?.includes('excel')) return '📉';
    if (mime?.includes('image')) return '🖼️';
    if (mime?.includes('folder')) return '📁';
    return '📝';
};

const RecentFiles = ({ files, isLoading, onFilePress, onViewAll }) => {
    const renderFileItem = ({ item }) => {
        const bgColor = CARD_BG_COLOR;
        const emoji = getEmojiForMime(item.mimeType);

        return (
            <TouchableOpacity
                style={[styles.fileItem, { backgroundColor: bgColor }]}
                onPress={() => onFilePress?.(item)}
                activeOpacity={0.7}
            >
                <Text style={styles.emojiText}>{emoji}</Text>
                <View style={styles.info}>
                    <Text style={styles.fileName} numberOfLines={2}>
                        {item.name}
                    </Text>
                    <Text style={styles.fileDate}>{formatDate(item.modifiedTime)}</Text>
                </View>
            </TouchableOpacity>
        );
    };

    if (isLoading) {
        return (
            <View style={styles.container}>
                <View style={styles.sectionHeader}>
                    <Text style={[styles.sectionTitle, { fontWeight: 'bold' }]}>Recent Files</Text>
                </View>
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="small" color={Colors.primary} />
                </View>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { fontWeight: 'bold' }]}>Recent Files</Text>
                {onViewAll && (
                    <TouchableOpacity onPress={onViewAll} activeOpacity={0.7}>
                        <Text style={styles.viewAllText}>View all</Text>
                    </TouchableOpacity>
                )}
            </View>

            {files && files.length > 0 ? (
                <FlatList
                    data={files}
                    renderItem={renderFileItem}
                    keyExtractor={(item) => item.id}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.listContent}
                    ItemSeparatorComponent={Separator}
                />
            ) : null}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        paddingVertical: 16,
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        marginBottom: 12,
    },
    sectionTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#000000',
    },
    viewAllText: {
        fontSize: 14,
        color: Colors.primary,
        fontWeight: '500',
    },
    listContent: {
        paddingHorizontal: 16,
    },
    fileItem: {
        width: 160,
        height: 100,
        borderRadius: 24,
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderWidth: 1,
        borderColor: '#000000',
    },
    emojiText: {
        fontSize: 24,
    },
    info: {
        flex: 1,
    },
    fileName: {
        fontSize: 15,
        fontWeight: '700',
        color: '#1f1f1f',
        lineHeight: 18,
    },
    fileDate: {
        fontSize: 12,
        color: '#5f6368',
        marginTop: 2,
    },
    loadingContainer: {
        paddingVertical: 40,
        alignItems: 'center',
        justifyContent: 'center',
    },
});

export default React.memo(RecentFiles);
