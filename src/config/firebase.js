import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

// TODO: Replace with your final web config from Firebase Console
const firebaseConfig = {
    apiKey: "AIzaSyBxY-Y4QlfF0bYb1ZnB7cXzS2p2dE0H8bo",
    authDomain: "drivedrop-488810-1ef66.firebaseapp.com",
    projectId: "drivedrop-488810-1ef66",
    storageBucket: "drivedrop-488810-1ef66.firebasestorage.app",
    messagingSenderId: "448834567067",
    appId: "1:448834567067:web:6b636a4692fb8b10d8ff3e",
    measurementId: "G-SM83EJ6TZ4"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Cloud Firestore and get a reference to the service
export const db = getFirestore(app);
export default app;
