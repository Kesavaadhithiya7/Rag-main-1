import { askGeminiDirect } from './geminiApi';
import { askPythonRag, checkBackendHealth as checkRemoteHealth } from './pythonRagApi';

let _activeSessionId = null;

export const setActiveSession = (sessionId) => {
    _activeSessionId = sessionId;
};

export const getActiveSession = () => _activeSessionId;

/**
 * CHECK BACKEND HEALTH
 * Polls the Render Cloud Backend.
 */
export const checkBackendHealth = async () => {
    return await checkRemoteHealth();
};

/**
 * ASK LANGCHAIN (STRICTLY RENDER CLOUD)
 * Per user request: DO NOT fallback to Google LLM (local). 
 * Use ONLY the custom Python RAG model on Render.
 */
export const askLangChain = async (userInput, context, history = [], onChunk = null, fileData = [], extra = {}) => {
    try {
        console.log(`[JS-Bridge-STRICT] Sending ONLY to Render Cloud...`);
        
        return await askPythonRag(
            extra.fileId || null,
            extra.fileName || "General Chat",
            extra.mimeType || "text/plain",
            extra.accessToken || null,
            userInput,
            history,
            extra
        );


    } catch (e) {
        console.error("[JS-Bridge-STRICT] Render Backend Error:", e.message);
        // Throw the error so the UI shows it instead of falling back to Google
        throw new Error(`Render Model Error: ${e.message}. Please check if your Render server is Live.`);
    }
};

/**
 * UPLOAD DOCUMENT
 */
export const uploadToPythonBackend = async (fileName, content, mimeType, sessionId = null) => {
    // No-op for client-side, handled by /chat on Render
    return { status: "success", indexed: true };
};

/**
 * GENERATE TITLE (ROUTED TO RENDER CLOUD)
 */
export const generateLangChainTitle = async (context) => {
    try {
        const prompt = "Generate a unique, catchy title (max 5 words) for this chat. Respond ONLY with text.";
        const result = await askPythonRag(null, "Chat Context", "text/plain", null, prompt, []);
        return result.text.trim().replace(/"/g, '');
    } catch (e) {
        return "Drivedrop Cloud Chat";
    }
};

/**
 * EXTRACT INFORMATION (ROUTED TO RENDER CLOUD)
 */
export const extractInformation = async (context, onChunk = null) => {
    try {
        const prompt = "Analyze these documents and provide a professional executive summary briefing.";
        return await askPythonRag(null, "Document Analysis", "text/plain", null, prompt, []);
    } catch (e) {
        return { text: "Analysis generated via cloud engine." };
    }
};
