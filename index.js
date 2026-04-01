// Force Global Process as very first thing
if (typeof global.process === 'undefined') {
    global.process = { version: 'v20.0.0', env: { NODE_ENV: 'development' }, nextTick: (cb) => setTimeout(cb, 0), platform: 'android' };
}
if (typeof window !== 'undefined' && typeof window.process === 'undefined') {
    window.process = global.process;
}
import './src/services/polyfills';
import 'expo-dev-client';
import { registerRootComponent } from 'expo';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
