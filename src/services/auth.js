import { GoogleSignin } from '@react-native-google-signin/google-signin';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── Google OAuth Client IDs ─────────────────────────────────────────────────
// WEB_CLIENT_ID: 'Web application' type from Google Cloud Console
const WEB_CLIENT_ID = '448834567067-95m2dbltj5mkh90nej57kppstb97o4cu.apps.googleusercontent.com';

GoogleSignin.configure({
    webClientId: WEB_CLIENT_ID,
    offlineAccess: true,
    scopes: ['profile', 'email']
});

// ─── Google Auth Service ─────────────────────────────────────────────────────
export const signInWithGoogle = async () => {
    try {
        await GoogleSignin.hasPlayServices();
        const userInfo = await GoogleSignin.signIn();

        console.log('[Auth] Google Sign-In result type:', userInfo.type);

        const userData = userInfo.data || userInfo;

        if (userInfo.type === 'cancelled') {
            return { success: false, error: { code: '-3', message: 'User cancelled' } };
        }

        // Always get fresh tokens
        const tokens = await GoogleSignin.getTokens();

        console.log('[Auth] Tokens retrieved successfully');

        // Normalize: Google Sign-In SDK uses 'photo', but our UI uses 'picture'
        const userObj = userData.user || {};
        if (userObj.photo && !userObj.picture) {
            userObj.picture = userObj.photo;
        }

        return {
            success: true,
            accessToken: tokens.accessToken,
            idToken: tokens.idToken,
            userInfo: userObj,
        };
    } catch (error) {
        console.error('[Auth] Google Sign-In Error details:', error);
        return {
            success: false,
            error: {
                code: error.code,
                message: error.message,
                ...error
            }
        };
    }
};

/**
 * Silently signs in the user and returns fresh tokens.
 * Useful for refreshing expired tokens without user interaction.
 */
export const signInSilently = async () => {
    try {
        await GoogleSignin.hasPlayServices();
        const userInfo = await GoogleSignin.signInSilently();
        const tokens = await GoogleSignin.getTokens();

        console.log('[Auth] Silent Sign-In successful');

        // Normalize: Google Sign-In SDK uses 'photo', but our UI uses 'picture'
        const userObj = (userInfo.data || userInfo).user || {};
        if (userObj.photo && !userObj.picture) {
            userObj.picture = userObj.photo;
        }

        return {
            success: true,
            accessToken: tokens.accessToken,
            userInfo: userObj,
        };
    } catch (error) {
        console.log('[Auth] Silent Sign-In failed:', error.message);
        return { success: false, error };
    }
};

export const getRefreshTokens = async () => {
    try {
        const tokens = await GoogleSignin.getTokens();
        return tokens;
    } catch (error) {
        console.error('[Auth] Failed to get tokens:', error);
        return null;
    }
};

export const signOutWithGoogle = async () => {
    try {
        // Only try to sign out if we can
        // We catch 'SIGN_IN_REQUIRED' because it just means they are already logged out of Google
        try {
            await GoogleSignin.signOut();
            await GoogleSignin.revokeAccess();
        } catch (e) {
            if (e.code === 'SIGN_IN_REQUIRED') {
                console.log('[Auth] Already signed out from Google');
            } else {
                throw e;
            }
        }
        console.log('[Auth] Google Sign-Out clean result');
    } catch (error) {
        console.warn('[Auth] Google Sign-Out Warn:', error.message);
    }
};

// ─── Get User Info from Google ───────────────────────────────────────────────
export const getUserInfo = async (accessToken) => {
    try {
        const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${accessToken}` },
        });

        if (!res.ok) {
            const errData = await res.json();
            throw new Error(errData.error?.message || 'Failed to fetch user info');
        }

        return await res.json();
    } catch (err) {
        console.error('[Auth] getUserInfo failed:', err);
        return null;
    }
};

// ─── Token Exchange ──────────────────────────────────────────────────────────
// Exchanges an authorization code for an access token.
// Used when the Google provider returns a code instead of a token directly.
export const exchangeCodeForToken = async (code, codeVerifier, redirectUri) => {
    const tokenEndpoint = 'https://oauth2.googleapis.com/token';

    const params = {
        client_id: WEB_CLIENT_ID,
        code,
        code_verifier: codeVerifier,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
    };

    console.log('[Auth] Exchanging code for token...');

    try {
        const res = await fetch(tokenEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams(params).toString(),
        });

        const data = await res.json();

        if (data.error) {
            console.error('[Auth] Token exchange error:', data.error_description || data.error);
            throw new Error(data.error_description || data.error);
        }

        console.log('[Auth] Token exchange successful');
        return data;
    } catch (err) {
        console.error('[Auth] Token exchange failed:', err);
        throw err;
    }
};

// ─── Auth Data Persistence ───────────────────────────────────────────────────
const STORAGE_KEYS = {
    TOKEN: '@drivedrop_auth_token',
    USER: '@drivedrop_auth_user',
    EXPIRY: '@drivedrop_auth_expiry',
};

export const saveAuthData = async (token, user, expiresIn) => {
    const expiry = Date.now() + (expiresIn || 3600) * 1000;
    await AsyncStorage.multiSet([
        [STORAGE_KEYS.TOKEN, token],
        [STORAGE_KEYS.USER, JSON.stringify(user)],
        [STORAGE_KEYS.EXPIRY, expiry.toString()],
    ]);
};

export const getStoredAuthData = async () => {
    const results = await AsyncStorage.multiGet([
        STORAGE_KEYS.TOKEN,
        STORAGE_KEYS.USER,
        STORAGE_KEYS.EXPIRY,
    ]);

    const token = results[0][1];
    const user = results[1][1] ? JSON.parse(results[1][1]) : null;
    const expiry = results[2][1] ? parseInt(results[2][1], 10) : 0;

    if (!token || Date.now() > expiry) return null;
    return { accessToken: token, userInfo: user };
};

export const clearAuthData = async () => {
    await AsyncStorage.multiRemove([
        STORAGE_KEYS.TOKEN,
        STORAGE_KEYS.USER,
        STORAGE_KEYS.EXPIRY,
    ]);
};
