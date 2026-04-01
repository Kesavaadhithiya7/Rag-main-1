import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Colors, Spacing, Elevation, BorderRadius, Typography } from '../styles/theme';
import { getFileIcon, formatFileSize, formatDate } from '../services/driveApi';

// Uniform light blue color matching user's request
const CARD_BG_COLOR = '#e8f0fe';

// Hash function not needed for uniform color

const ExtensionBadge = ({ name, mime }) => {
    const getColors = (m) => {
        if (m.includes('pdf')) return { color: '#EA4335', icon: 'picture-as-pdf' };
        if (m.includes('word') || m.includes('document')) return { color: '#4285F4', icon: 'description' };
        if (m.includes('spreadsheet') || m.includes('excel')) return { color: '#34A853', icon: 'table-chart' };
        if (m.includes('presentation') || m.includes('powerpoint')) return { color: '#FBBC05', icon: 'slideshow' };
        if (m.includes('image')) return { color: '#9C27B0', icon: 'image' };
        if (m.includes('folder')) return { color: '#5F6368', icon: 'folder' };
        return { color: '#1A1A1A', icon: 'insert-drive-file' };
    };

    const { color, icon } = getColors(mime.toLowerCase());

    return (
        <View style={styles.iconWrapper}>
            <MaterialIcons name={icon} size={32} color={color} />
        </View>
    );
};

const FileCard = ({ file, onPress, onPreview, isSelected, onSelect, selectionMode }) => {
    const isFolder = file.mimeType === 'application/vnd.google-apps.folder';
    const bgColor = CARD_BG_COLOR;

    return (
        <TouchableOpacity
            style={[
                styles.container,
                { backgroundColor: bgColor },
                isSelected && styles.selectedContainer,
            ]}
            onPress={() => selectionMode ? onSelect?.(file) : onPress?.(file)}
            onLongPress={() => onSelect?.(file)}
            activeOpacity={0.8}
        >
            {selectionMode && (
                <View style={styles.checkboxContainer}>
                    <MaterialIcons
                        name={isSelected ? 'check-box' : 'check-box-outline-blank'}
                        size={22}
                        color={isSelected ? Colors.primary : Colors.textPrimary}
                    />
                </View>
            )}

            <ExtensionBadge name={file.name} mime={file.mimeType} />

            <View style={styles.info}>
                <Text style={styles.fileName} numberOfLines={1}>
                    {file.name}
                </Text>
                <View style={styles.metaRow}>
                    {file.modifiedTime && (
                        <Text style={styles.metaText}>{formatDate(file.modifiedTime)}</Text>
                    )}
                    {file.size && !isFolder && (
                        <>
                            <Text style={styles.metaDot}>·</Text>
                            <Text style={styles.metaText}>{formatFileSize(file.size)}</Text>
                        </>
                    )}
                </View>
            </View>

            {!isFolder && (
                <TouchableOpacity
                    style={styles.playButtonContainer}
                    onPress={(e) => {
                        e.stopPropagation();
                        onPreview?.(file);
                    }}
                >
                    <MaterialIcons name="remove-red-eye" size={20} color="#1f1f1f" />
                </TouchableOpacity>
            )}
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 18,
        borderRadius: 24, // Matches ChatCard pill shape
        marginBottom: 12,
        marginHorizontal: 16,
        borderWidth: 1,
        borderColor: '#000000',
    },
    selectedContainer: {
        borderWidth: 2,
        borderColor: Colors.primary,
        paddingHorizontal: 14, // Offset for border
        paddingVertical: 16,
    },
    checkboxContainer: {
        marginRight: 12,
    },
    iconWrapper: {
        width: 48,
        height: 48,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    info: {
        flex: 1,
        marginRight: 12,
    },
    fileName: {
        ...Typography.subtitle1,
        fontWeight: '500',
        color: '#1f1f1f',
        marginBottom: 2,
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    metaText: {
        ...Typography.caption,
        color: '#5f6368',
        fontSize: 12,
    },
    metaDot: {
        color: '#5f6368',
        marginHorizontal: 4,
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


export default React.memo(FileCard);
