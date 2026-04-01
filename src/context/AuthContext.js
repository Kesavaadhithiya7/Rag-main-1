import React, { createContext, useContext, useState, useEffect } from 'react';
import { getStoredAuthData, saveAuthData, clearAuthData, getUserInfo, signInSilently, signOutWithGoogle } from '../services/auth';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [accessToken, setAccessToken] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isAuthenticated, setIsAuthenticated] = useState(false);

    useEffect(() => {
        checkStoredAuth();
    }, []);

    const checkStoredAuth = async () => {
        try {
            // Try silent sign in first to get fresh tokens
            const silentResult = await signInSilently();
            if (silentResult.success) {
                setAccessToken(silentResult.accessToken);
                setUser(silentResult.userInfo);
                setIsAuthenticated(true);
                return;
            }

            // Fallback to stored data
            const data = await getStoredAuthData();
            if (data) {
                setAccessToken(data.accessToken);
                setUser(data.userInfo);
                setIsAuthenticated(true);
            }
        } catch (error) {
            console.error('Error checking stored auth:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const refreshAuth = async () => {
        try {
            const result = await signInSilently();
            if (result.success) {
                setAccessToken(result.accessToken);
                setUser(result.userInfo);
                await saveAuthData(result.accessToken, result.userInfo, 3600);
                return result.accessToken;
            }
        } catch (error) {
            console.error('Refresh auth failed:', error);
        }
        return null;
    };

    const signIn = async (token, expiresIn) => {
        console.log('SignIn triggered in Context');
        try {
            setAccessToken(token);
            const userInfo = await getUserInfo(token);
            console.log('User info fetched for:', userInfo?.email);
            setUser(userInfo);
            setIsAuthenticated(true);
            await saveAuthData(token, userInfo, expiresIn);
            console.log('Auth data saved to storage');
        } catch (error) {
            console.error('Sign in failed in Context:', error);
            throw error;
        }
    };

    const signOut = async () => {
        try {
            // First, sign out from Google to clear the session and revoke access
            await signOutWithGoogle();

            // Then clear our local storage and state
            await clearAuthData();
            setUser(null);
            setAccessToken(null);
            setIsAuthenticated(false);
        } catch (error) {
            console.error('Sign out failed:', error);
        }
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                accessToken,
                isLoading,
                isAuthenticated,
                signIn,
                signOut,
                refreshAuth,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
