import React, { useEffect, useRef } from 'react';
import {
    View,
    Text,
    Image,
    TouchableOpacity,
    StyleSheet,
    Animated,
    Dimensions,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialIcons } from '@expo/vector-icons';
import { Colors, Typography, Spacing, BorderRadius, Elevation } from '../styles/theme';
import { signInWithGoogle } from '../services/auth';
import { useAuth } from '../context/AuthContext';

const { width } = Dimensions.get('window');

const LoginScreen = ({ navigation }) => {
    const { signIn } = useAuth();
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(30)).current;
    const buttonScale = useRef(new Animated.Value(0.9)).current;
    const [isLoading, setIsLoading] = React.useState(false);

    // Entry animation
    useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 800,
                useNativeDriver: true,
            }),
            Animated.timing(slideAnim, {
                toValue: 0,
                duration: 800,
                useNativeDriver: true,
            }),
            Animated.spring(buttonScale, {
                toValue: 1,
                friction: 4,
                tension: 40,
                delay: 400,
                useNativeDriver: true,
            }),
        ]).start();
    }, []);

    const handleSignIn = async () => {
        try {
            console.log('[Login] Starting Google Sign-In...');
            setIsLoading(true);

            const result = await signInWithGoogle();

            if (result.success) {
                console.log('[Login] Sign-In successful, syncing with AuthContext...');
                // signIn function in AuthContext likely handles userInfo and token persistence
                await signIn(result.accessToken, 3600); // Assuming 3600s default expiry
                navigation.replace('Home');
            } else {
                if (result.error?.code !== '-3') { // Ignore user cancellation code if applicable
                    console.error('[Login] Sign-In result error:', result.error);
                    Alert.alert('Sign In Failed', 'Unable to complete sign in. Please try again.');
                } else {
                    console.log('[Login] User cancelled sign-in');
                }
            }
        } catch (error) {
            console.error('[Login] Sign-In error:', error);
            Alert.alert('Error', 'An unexpected error occurred during sign in');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <View style={styles.container}>
            <LinearGradient
                colors={['#ffffff', '#f0f4ff', '#e8eeff']}
                style={styles.gradient}
            >
                <Animated.View
                    style={[
                        styles.content,
                        {
                            opacity: fadeAnim,
                            transform: [{ translateY: slideAnim }],
                        },
                    ]}
                >
                    {/* Logo Section */}
                    <View style={styles.logoSection}>

                        <Text style={styles.subtitle}>
                            Your intelligent RAG chatbot powered{'\n'}by Google Gemini AI
                        </Text>
                    </View>

                    {/* Features section removed as requested */}


                    {/* Sign In Button */}
                    <Animated.View
                        style={[
                            styles.buttonContainer,
                            { transform: [{ scale: buttonScale }] },
                        ]}
                    >
                        <TouchableOpacity
                            style={styles.signInButton}
                            onPress={handleSignIn}
                            disabled={isLoading || !request}
                            activeOpacity={0.85}
                        >
                            {isLoading ? (
                                <ActivityIndicator size="small" color={Colors.textPrimary} />
                            ) : (
                                <>
                                    <Image
                                        source={{ uri: 'https://developers.google.com/identity/images/g-logo.png' }}
                                        style={styles.googleIcon}
                                    />
                                    <Text style={styles.signInText}>Sign in with Google</Text>
                                </>
                            )}
                        </TouchableOpacity>
                    </Animated.View>

                    <Text style={styles.termsText}>
                        By signing in, you agree to our Terms of Service{'\n'}and Privacy Policy
                    </Text>

                    <TouchableOpacity
                        style={styles.skipButton}
                        onPress={() => navigation.replace('Home')}
                        activeOpacity={0.6}
                    >
                        <Text style={styles.skipText}>Skip sign in</Text>
                    </TouchableOpacity>
                </Animated.View>
            </LinearGradient>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    gradient: {
        flex: 1,
    },
    content: {
        flex: 1,
        paddingHorizontal: Spacing.xl,
        justifyContent: 'center',
        alignItems: 'center',
    },
    logoSection: {
        alignItems: 'center',
        marginBottom: 40,
        marginTop: -150,
        marginLeft: 20,
    },

    appName: {
        fontSize: 30,
        fontWeight: '700',
        color: Colors.black,
        letterSpacing: -0.5,
        marginBottom: 8,
    },
    subtitle: {
        ...Typography.body1,
        color: Colors.textSecondary,
        textAlign: 'center',
        lineHeight: 24,
    },
    buttonContainer: {
        width: '100%',
        marginBottom: 20,
    },
    signInButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: Colors.surface,
        paddingVertical: 14,
        paddingHorizontal: Spacing.lg,
        borderRadius: BorderRadius.xl,
        borderWidth: 1,
        borderColor: Colors.lightGray,
        gap: Spacing.md,
        ...Elevation.medium,
    },
    googleIcon: {
        width: 24,
        height: 24,
    },
    signInText: {
        ...Typography.subtitle1,
        color: Colors.textPrimary,
        fontWeight: '500',
    },
    termsText: {
        ...Typography.caption,
        color: Colors.textTertiary,
        textAlign: 'center',
        lineHeight: 18,
    },
    skipButton: {
        marginTop: 16,
        paddingVertical: 8,
    },
    skipText: {
        ...Typography.body2,
        color: Colors.textSecondary,
        textDecorationLine: 'underline',
    },
});

export default LoginScreen;
