import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Typography } from '../styles/theme';

// Uniform light blue color matching user's request
const CARD_BG_COLOR = '#e8f0fe';

// Helper to reliably map a string to an index
// Hash function not needed for uniform color

// Generic emoji map based on mime type
const getEmojiForMime = (mime) => {
    if (mime?.includes('pdf')) return '📜';
    if (mime?.includes('presentation') || mime?.includes('powerpoint')) return '📊';
    if (mime?.includes('document') || mime?.includes('word')) return '📄';
    if (mime?.includes('spreadsheet') || mime?.includes('excel')) return '📉';
    if (mime?.includes('image')) return '🖼️';
    return '📝';
};

// Helper for relative time (e.g. "8 hours ago")
const getRelativeTime = (timestamp) => {
    if (!timestamp) return 'recently';

    const now = new Date();
    const then = new Date(timestamp);
    const seconds = Math.floor((now - then) / 1000);

    if (seconds < 60) return 'just now';

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h`;

    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d`;

    return then.toLocaleDateString();
};

const cleanChatTitle = (title) => {
    if (!title || title === "Drivedrop RAG Chat") return "New Chat";

    // If it's already a clean AI title (no common file extensions at end), keep it
    const hasExtension = /\.(pdf|docx|txt|jpg|jpeg|png|xlsx|pptx|csv|md|py|js|html|css|json)$/i.test(title);
    if (!hasExtension && !title.includes('_') && !title.includes('-')) return title;

    // It looks like a filename, clean it up
    let clean = title.replace(/\.(pdf|docx|txt|jpg|jpeg|png|xlsx|pptx|csv|md|py|js|html|css|json)$/i, ''); // strip extension
    clean = clean.replace(/[_\-\.]/g, ' '); // technical separators to spaces

    // Handle camelCase
    clean = clean.replace(/([a-z])([A-Z])/g, '$1 $2');

    // Capitalize each word properly
    return clean.split(' ')
        .filter(w => w.length > 0)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ') || title;
};

const ChatCard = ({ chat, onPress, onDelete }) => {
    const displayTitle = cleanChatTitle(chat.fileName);
    const bgColor = CARD_BG_COLOR;
    const emoji = getEmojiForMime(chat.mimeType);
    const timeText = getRelativeTime(chat.timestamp);

    return (
        <TouchableOpacity
            style={[styles.container, { backgroundColor: bgColor }]}
            onPress={() => onPress?.(chat)}
            activeOpacity={0.8}
        >
            <Text style={styles.emojiText}>{emoji}</Text>

            <View style={styles.info}>
                <Text style={styles.fileName} numberOfLines={1}>
                    {displayTitle}
                </Text>

                <Text style={styles.subtitle} numberOfLines={1}>
                    {chat.sourcesCount || (chat.isMultiSource ? 'Multiple' : '1')} - Dropped file • {timeText}
                </Text>
            </View>

            <View style={styles.rightActions}>
                <TouchableOpacity
                    style={styles.deleteButton}
                    onPress={(e) => {
                        e.stopPropagation();
                        onDelete?.(chat);
                    }}
                >
                    <MaterialIcons name="delete-outline" size={20} color="#1A1A1A" />
                </TouchableOpacity>

                <View style={styles.playButtonContainer}>
                    <MaterialIcons name="chevron-right" size={24} color="#1f1f1f" />
                </View>
            </View>
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 18,
        borderRadius: 24, // NotebookLM rounded pill shape
        marginBottom: 12,
        marginHorizontal: 16,
        borderWidth: 1,
        borderColor: '#000000',
    },
    emojiText: {
        fontSize: 24,
        marginRight: 16,
    },
    info: {
        flex: 1,
        marginRight: 12,
        justifyContent: 'center',
    },
    fileName: {
        fontSize: 17,
        fontWeight: '600',
        color: '#1f1f1f',
        marginBottom: 4,
    },
    subtitle: {
        ...Typography.caption,
        color: '#5f6368',
        fontSize: 13,
    },
    rightActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    deleteButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#F1F3F4', // Soft neutral gray
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.05)',
    },
    playButtonContainer: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#ffffff',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: "#000",
        shadowOffset: {
            width: 0,
            height: 1,
        },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 2,
    }
});

export default React.memo(ChatCard);
