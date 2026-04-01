import { GoogleGenerativeAI } from "@google/generative-ai";
import * as Speech from 'expo-speech';
import { GEMINI_API_KEY, DEFAULT_MODEL, MODEL_TEMPERATURE } from '../config/aiConfig';

// Initialize the Google Generative AI with the API Key
const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);

/**
 * DIRECT CLIENT-SIDE RAG: MULTIMODAL CHAT
 * Uses Gemini 1.5's massive context window to avoid complex vector DBs and Python backends.
 */
export const askGeminiDirect = async (userInput, context = "", history = [], onChunk = null, fileData = []) => {
    try {
        if (!GEMINI_API_KEY || GEMINI_API_KEY === "YOUR_GEMINI_API_KEY_HERE") {
             throw new Error("Gemini API Key is missing. Please set it in src/config/aiConfig.js");
        }

        const model = genAI.getGenerativeModel({ 
            model: DEFAULT_MODEL, 
            generationConfig: { temperature: MODEL_TEMPERATURE } 
        });

        // 1. Prepare chat parts: Multimodal (Files) + Context Text + User Input
        const chatParts = [];

        // 1a. Add files (PDF/Images) as multimodal inline data if provided
        if (fileData && fileData.length > 0) {
            fileData.forEach(file => {
                if (file.base64 && file.mimeType) {
                    chatParts.push({
                        inlineData: {
                            data: file.base64,
                            mimeType: file.mimeType
                        }
                    });
                }
            });
        }

        // 1b. Add textual context (Scraped text or indexed metadata)
        if (context) {
            chatParts.push({ text: `KNOWLEDGE BASE CONTEXT:\n${context}\n\n` });
        }

        // 1c. Add current user input
        chatParts.push({ text: userInput });

        // 2. Prepare History for standard Google format
        const chatHistory = history.map(h => ({
            role: h.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: h.content || h.text || "" }]
        }));

        // 3. Request Streaming Response
        const chat = model.startChat({
            history: chatHistory,
        });

        console.log(`[Gemini-JS] PROMPT: ${userInput.substring(0, 50)}...`);
        console.log(`[Gemini-JS] Sending to model: ${DEFAULT_MODEL}`);

        // 1. Send the message (non-streaming)
        const result = await chat.sendMessage(chatParts);
        
        if (!result || !result.response) {
            console.error("[Gemini-JS] Nil result/response object.");
            throw new Error("No response received from Gemini.");
        }

        const responseData = await result.response;
        console.log(`[Gemini-JS] Response data received.`);

        // CHECK SAFETY FILTERS
        if (responseData.promptFeedback?.blockReason) {
             const reason = `Blocked: ${responseData.promptFeedback.blockReason}`;
             console.warn(`[Gemini-JS] ${reason}`);
             return { text: `[Safety Filter] Your request was blocked: ${reason}`, metadata: { blocked: true } };
        }

        // 2. Extract Response Text safely
        let fullText = "";
        try {
            fullText = responseData.text();
        } catch (e) {
            console.error("[Gemini-JS] .text() extraction failed:", e);
            // Fallback: try candidates if text() fails
            if (responseData.candidates?.[0]?.content?.parts?.[0]?.text) {
                fullText = responseData.candidates[0].content.parts[0].text;
            } else {
                fullText = "The AI returned an empty or restricted response.";
            }
        }

        console.log(`[Gemini-JS] Final Output Length: ${fullText.length} chars.`);

        // 3. Callback for UI
        if (onChunk) onChunk(fullText);

        return {
            text: fullText,
            metadata: { engine: 'Drivedrop RAG (JS/Direct)', model: DEFAULT_MODEL, historyLen: history.length }
        };

    } catch (error) {
        console.error("[Gemini-JS] Inference error:", error);
        throw error;
    }
};

/**
 * AUDIO / VISION UTILS
 */
export const detectLanguage = (text) => {
    if (!text) return 'en';
    if (/[\u0B80-\u0BFF]/.test(text)) return 'ta'; // Tamil
    if (/[\u0900-\u097F]/.test(text)) return 'hi'; // Hindi
    return 'en';
};

export const generateAudioOverview = async (language, context, fileData = []) => {
    const prompt = `Generate a professional 3-sentence audio briefing summary of this content for a voice report in ${language}. Provide only the summary text.`;
    const result = await askGeminiDirect(prompt, context, [], null, fileData);
    return result.text;
};

export const speakText = (text, langCode = 'en', onDone, onBoundary) => {
    const voiceMap = { 'en': 'en-US', 'ta': 'ta-IN', 'hi': 'hi-IN' };
    const cleanText = text.replace(/\*\*/g, ''); 
    Speech.speak(cleanText, {
        language: voiceMap[langCode] || 'en-US',
        onDone,
        onStopped: onDone,
        onError: onDone,
        onBoundary: (event) => {
            if (onBoundary) {
                onBoundary(event.charIndex / cleanText.length);
            }
        }
    });
};

export const stopSpeaking = () => Speech.stop();
export const pauseSpeech = () => Speech.pause();
export const resumeSpeech = () => Speech.resume();
