import { collection, addDoc, query, where, getDocs, orderBy, serverTimestamp, limit } from "firebase/firestore";
import { db } from "../config/firebase";

const CHAT_COLLECTION = "chats";

export const saveChatMessage = async (userId, message, role = "user") => {
    try {
        const docRef = await addDoc(collection(db, CHAT_COLLECTION), {
            userId,
            message,
            role,
            timestamp: serverTimestamp(),
        });
        console.log("Chat saved with ID: ", docRef.id);
        return docRef.id;
    } catch (e) {
        console.error("Error adding document: ", e);
        return null;
    }
};

export const getChatHistory = async (userId, limitCount = 50) => {
    try {
        const q = query(
            collection(db, CHAT_COLLECTION),
            where("userId", "==", userId),
            orderBy("timestamp", "desc"),
            limit(limitCount)
        );
        const querySnapshot = await getDocs(q);
        const history = [];
        querySnapshot.forEach((doc) => {
            history.push({ id: doc.id, ...doc.data() });
        });
        return history.reverse();
    } catch (e) {
        console.error("Error getting documents: ", e);
        return [];
    }
};
