import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    Image,
    TouchableOpacity,
    StyleSheet,
    ActivityIndicator,
    Linking,
    Dimensions,
    Animated,
} from 'react-native';
import { Entypo, MaterialCommunityIcons } from '@expo/vector-icons';
import { signInWithGoogle } from '../services/auth';
import { useAuth } from '../context/AuthContext';

const { width } = Dimensions.get('window');

const LoginScreen = ({ navigation }) => {
    const { signIn } = useAuth();
    const [isLoading, setIsLoading] = useState(false);

    // Animation values
    const fadeAnimHeader = useRef(new Animated.Value(0)).current;
    const translateYHeader = useRef(new Animated.Value(-50)).current;

    const scaleAnimLogo = useRef(new Animated.Value(0.8)).current;
    const fadeAnimLogo = useRef(new Animated.Value(0)).current;

    const fadeAnimBottom = useRef(new Animated.Value(0)).current;
    const translateYBottom = useRef(new Animated.Value(50)).current;

    useEffect(() => {
        // Sequence of entrance animations
        Animated.stagger(150, [
            // 1. Header fades in and slides down
            Animated.parallel([
                Animated.timing(fadeAnimHeader, {
                    toValue: 1,
                    duration: 600,
                    useNativeDriver: true,
                }),
                Animated.spring(translateYHeader, {
                    toValue: 0,
                    friction: 8,
                    tension: 40,
                    useNativeDriver: true,
                }),
            ]),
            // 2. Logo fades in and scales up
            Animated.parallel([
                Animated.timing(fadeAnimLogo, {
                    toValue: 1,
                    duration: 500,
                    useNativeDriver: true,
                }),
                Animated.spring(scaleAnimLogo, {
                    toValue: 1,
                    friction: 5,
                    tension: 60,
                    useNativeDriver: true,
                }),
            ]),
            // 3. Bottom section fades in and slides up
            Animated.parallel([
                Animated.timing(fadeAnimBottom, {
                    toValue: 1,
                    duration: 600,
                    useNativeDriver: true,
                }),
                Animated.spring(translateYBottom, {
                    toValue: 0,
                    friction: 8,
                    tension: 40,
                    useNativeDriver: true,
                }),
            ]),
        ]).start();
    }, []);

    const handleSignIn = async () => {
        try {
            console.log('[Login] Starting Google Sign-In...');
            setIsLoading(true);
            const result = await signInWithGoogle();
            if (result.success) {
                console.log('[Login] Sign-In successful, syncing with AuthContext...');
                await signIn(result.accessToken, 3600);
            } else {
                if (result.error?.code !== '-3' && result.error?.code !== 'SIGN_IN_CANCELLED') {
                    console.error('[Login] Sign-In result error details:', result.error);
                }
            }
        } catch (error) {
            console.error('[Login] Sign-In error:', error);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <View style={styles.container}>
            {/* Top Pattern Header */}
            <Animated.View style={[
                styles.topPatternContainer,
                {
                    opacity: fadeAnimHeader,
                    transform: [{ translateY: translateYHeader }]
                }
            ]}>
                <Image
                    source={require('../../assets/top_logo.jpg')}
                    style={styles.topPatternImage}
                    resizeMode="cover"
                />
            </Animated.View>

            <View style={styles.mainContent}>
                {/* Central Logo Area */}
                <Animated.View style={[
                    styles.logoContainer,
                    {
                        opacity: fadeAnimLogo,
                        transform: [{ scale: scaleAnimLogo }]
                    }
                ]}>
                    <Image
                        source={require('../../assets/logo.png')}
                        style={styles.mainLogo}
                        resizeMode="contain"
                    />
                    <View style={styles.logoTitleContainer}>
                        <MaterialCommunityIcons name="image-multiple-outline" size={24} color="#1f2937" style={styles.logoTitleIcon} />
                        <Text style={styles.logoTitleText}>AI RAG Chatbot</Text>
                    </View>
                </Animated.View>

                {/* Bottom Section */}
                <Animated.View style={[
                    styles.bottomSection,
                    {
                        opacity: fadeAnimBottom,
                        transform: [{ translateY: translateYBottom }]
                    }
                ]}>
                    {/* LinkedIn Connect Area */}
                    <TouchableOpacity
                        style={styles.linkedInContainer}
                        onPress={() => Linking.openURL('https://www.linkedin.com/in/kesava-adhithiya-c-259977355?utm_source=share_via&utm_content=profile&utm_medium=member_android')}
                        activeOpacity={0.8}
                    >
                        <Entypo name="linkedin-with-circle" size={42} color="#0a66c2" />
                        <View style={styles.linkedInTextContainer}>
                            <Text style={styles.linkedInSubtitle}>for future builds</Text>
                            <Text style={styles.linkedInTitle}>Connect with Developer</Text>
                        </View>
                    </TouchableOpacity>

                    {/* Google Sync Info */}
                    <Text style={styles.syncText}>Auto sync with Google Drive</Text>

                    {/* Google Sign In Button */}
                    <TouchableOpacity
                        style={styles.googleButton}
                        onPress={handleSignIn}
                        disabled={isLoading}
                        activeOpacity={0.85}
                    >
                        {isLoading ? (
                            <ActivityIndicator size="small" color="#fff" />
                        ) : (
                            <>
                                <Image
                                    source={{ uri: 'https://img.icons8.com/color/48/000000/google-logo.png' }}
                                    style={styles.googleIcon}
                                />
                                <Text style={styles.googleButtonText}>Continue with Google</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </Animated.View>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#edf2f7', // Accurately matched light blue-grey
    },
    topPatternContainer: {
        width: width,
        height: 260,
        position: 'absolute',
        top: 0,
        left: 0,
    },
    topPatternImage: {
        width: '100%',
        height: '100%',
    },
    mainContent: {
        flex: 1,
        justifyContent: 'space-between',
        paddingTop: 240, // Positioned directly under the header
        paddingBottom: 40,
    },
    logoContainer: {
        alignItems: 'center',
    },
    mainLogo: {
        width: 160,
        height: 160,
        marginBottom: 12,
    },
    logoTitleContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 4,
    },
    logoTitleIcon: {
        marginRight: 10,
    },
    logoTitleText: {
        fontSize: 17,
        fontWeight: '500',
        color: '#374151',
        letterSpacing: 0.3,
    },
    bottomSection: {
        alignItems: 'center',
        paddingHorizontal: 24,
    },
    linkedInContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 70,
    },
    linkedInTextContainer: {
        marginLeft: 14,
        justifyContent: 'center',
    },
    linkedInSubtitle: {
        fontSize: 14,
        color: '#6b7280',
        marginBottom: 1,
    },
    linkedInTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#111827',
        letterSpacing: 0.2,
    },
    syncText: {
        fontSize: 15,
        color: '#4b5563',
        marginBottom: 14,
        fontWeight: '500',
    },
    googleButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#000000',
        paddingVertical: 14,
        paddingHorizontal: 20,
        borderRadius: 30, // Fully rounded
        width: '85%',
        maxWidth: 340,
        height: 56,
    },
    googleIcon: {
        width: 24,
        height: 24,
        marginRight: 12,
    },
    googleButtonText: {
        fontSize: 16,
        fontWeight: '500',
        color: '#ffffff',
        letterSpacing: 0.3,
    },
});

export default LoginScreen;
