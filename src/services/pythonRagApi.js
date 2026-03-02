/**
 * Service to connect the Expo app to the Python RAG Backend
 */

// Replace with your local IP address if testing on a physical device (e.g., 'http://192.168.1.5:8000')
const PYTHON_BACKEND_URL = 'http://10.0.2.2:8000';

/**
 * Chat with Python RAG Backend
 */
export const askPythonRag = async (fileId, fileName, mimeType, accessToken, query, history = [], fileContent = null, onChunk = null) => {
    try {
        const response = await fetch(`${PYTHON_BACKEND_URL}/chat`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                file_id: fileId,
                file_name: fileName,
                mime_type: mimeType,
                access_token: accessToken,
                query: query,
                history: history,
                file_content: fileContent ? fileContent.toString().replace(/\[object Promise\]/g, "") : null
            }),
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Python backend error');
        }

        // If not streaming, return full text (though backend now always streams)
        if (!onChunk) {
            return await response.text();
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let fullText = "";

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value, { stream: true });
            fullText += chunk;
            onChunk(fullText); // Stream to UI
        }
        return fullText;

    } catch (error) {
        console.error("Python RAG Error:", error);
        throw error;
    }
};


/**
 * Check if the Python backend is reachable
 */
export const checkBackendHealth = async () => {
    try {
        const response = await fetch(PYTHON_BACKEND_URL, { timeout: 2000 });
        return response.ok;
    } catch (e) {
        return false;
    }
};
