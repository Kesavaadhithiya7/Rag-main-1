import React, { useEffect } from 'react';
import { StatusBar } from 'react-native';
import { AuthProvider } from './src/context/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import './src/config/firebase'; // Ensure Firebase is initialized

import { SafeAreaProvider } from 'react-native-safe-area-context';

export default function App() {
  useEffect(() => {
    // Configure Google Sign-In inside useEffect to ensure native bridge is ready
    try {
      GoogleSignin.configure({
        webClientId: '448834567067-95m2dbltj5mkh90nej57kppstb97o4cu.apps.googleusercontent.com',
        offlineAccess: true,
        scopes: [
          'profile',
          'email',
          'https://www.googleapis.com/auth/drive',
          'https://www.googleapis.com/auth/drive.file',
        ],
      });
      console.log('[App] Google Sign-In configured');
    } catch (e) {
      console.error('[App] Failed to configure Google Sign-In:', e);
    }
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
        <AppNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
