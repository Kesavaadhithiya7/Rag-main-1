import { GROQ_API_KEY } from '../config/keys';
import * as Speech from 'expo-speech';

/**
 * Sanitizes context to prevent leaked tech strings like [object Promise]
 */
const sanitizeContext = (text) => {
    if (!text) return "";
    return text.toString()
        .replace(/\[object Promise\]/g, "")
        .replace(/undefined/g, "");
};

/**
 * Chat with Groq LPU (Llama 3.3) with Streaming support for instant feel
 */
export const askGeminiWithContext = async (userInput, context, history = [], onChunk = null) => {
    try {
        const cleanContext = sanitizeContext(context);
        const truncatedContext = cleanContext.substring(0, 15000) || "None";

        const systemPrompt = `You are a professional RAG assistant for Drivedrop.
        Current Context: ${truncatedContext}
        
        RULES:
        1. Use the context to answer accurately.
        2. Respond in the same language as the user (Tamil/Hindi supported).
        3. Use **bolding** for keywords.
        4. Be extremely fast and concise.`;

        // Format history for Groq (OpenAI compatible)
        const messages = [
            { role: "system", content: systemPrompt },
            ...history.map(h => ({
                role: h.role === 'model' ? 'assistant' : 'user',
                content: typeof h.parts[0].text === 'string' ? h.parts[0].text : JSON.stringify(h.parts[0].text)
            })),
            { role: "user", content: userInput }
        ];

        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${GROQ_API_KEY}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: "llama-3.3-70b-versatile",
                messages: messages,
                temperature: 0.5,
                max_tokens: 800,
                stream: !!onChunk // Enable streaming if callback provided
            })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error?.message || "Groq API Error");
        }

        // DIRECT GROQ CHAT: Implement WORD-BY-WORD STREAMING with fallback
        if (!!onChunk && typeof TextDecoder !== 'undefined' && response.body?.getReader) {
            try {
                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                let fullText = "";

                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    const chunk = decoder.decode(value);
                    const lines = chunk.split("\n");

                    for (const line of lines) {
                        if (line.startsWith("data: ")) {
                            const dataStr = line.replace("data: ", "").trim();
                            if (dataStr === "[DONE]") break;
                            try {
                                const json = JSON.parse(dataStr);
                                const content = json.choices[0]?.delta?.content || "";
                                if (content) {
                                    fullText += content;
                                    onChunk(fullText);
                                }
                            } catch (e) { }
                        }
                    }
                }
                return fullText;
            } catch (streamError) {
                console.warn("Streaming failed, falling back to full response:", streamError);
            }
        }

        // Fallback for non-streaming or failed streaming
        const data = await response.json();
        const resultText = data.choices[0]?.message?.content || "";
        if (onChunk) onChunk(resultText);
        return resultText;

    } catch (error) {
        console.error("Groq/Gemini fallback error:", error);
        throw new Error("AI is currently unavailable. Check your connection.");
    }
};


/**
 * Detect language based on character ranges (Simple heuristic)
 */
export const detectLanguage = (text) => {
    if (!text) return 'en';
    const cleanText = text.replace(/\*\*/g, '');
    if (/[\u0B80-\u0BFF]/.test(cleanText)) return 'ta'; // Tamil
    if (/[\u0900-\u097F]/.test(cleanText)) return 'hi'; // Hindi
    return 'en';
};

/**
 * Generate a comprehensive audio overview of the file content in a specific language
 */
export const generateAudioOverview = async (language, context, retryCount = 0) => {
    try {
        const langMap = {
            'en': 'English',
            'ta': 'Tamil',
            'hi': 'Hindi'
        };
        const langName = langMap[language] || 'English';
        const cleanContext = sanitizeContext(context);
        const truncatedContext = cleanContext.substring(0, 30000) || "None";

        const prompt = `CRITICAL: You MUST write your entire response ONLY in ${langName}. 
        Provide a comprehensive, engaging "Audio Overview" summary of the following document. 
        It should sound like a natural verbal briefing. 
        Keep it professional yet conversational. 
        Do not use any language other than ${langName}.
        
        CONTEXT:
        ${truncatedContext}`;

        // Fixed: Groq doesn't support system prompt/histories in a simple way for Overview, 
        // so we use the standard completion flow but return the full text.
        return await askGeminiWithContext(prompt, "", []);
    } catch (error) {
        console.error("Audio Overview Error:", error);

        if (error.status === 429 || error.message?.includes('429') && retryCount < 1) {
            await sleep(2000);
            return generateAudioOverview(language, context, retryCount + 1);
        }

        throw new Error(error.status === 429 ? "QUOTA_EXCEEDED" : "Failed to generate audio overview");
    }
};

/**
 * Read text aloud using Expo Speech with language support
 */
export const speakText = (text, langCode = 'en', onDone) => {
    const voiceMap = {
        'en': 'en-US',
        'ta': 'ta-IN',
        'hi': 'hi-IN'
    };

    // Strip markdown before speaking to avoid "asterisk asterisk"
    const cleanText = text
        .replace(/\*\*/g, '') // bold
        .replace(/#/g, '')    // headers
        .replace(/\*/g, '')    // bullets
        .replace(/_/g, '')    // italics
        .trim();

    Speech.speak(cleanText, {
        language: voiceMap[langCode] || 'en-US',
        pitch: 1.0,
        rate: 1.0,
        onDone: onDone,
        onStopped: onDone,
        onError: onDone
    });
};

/**
 * Stop any currently playing speech
 */
export const stopSpeaking = () => {
    Speech.stop();
};
