/**
 * Service to connect the Expo app to the Cloud Python RAG Backend on Render
 */

export const PYTHON_BACKEND_URL = 'https://ragdrive-backend.onrender.com';

/**
 * Chat with Python RAG Backend
 */
export const askPythonRag = async (fileId, fileName, mimeType, accessToken, query, history = [], extra = {}) => {
    try {
        console.log(`[Python-RAG] Sending query for ${fileName}...`);
        const response = await fetch(`${PYTHON_BACKEND_URL}/chat`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                file_id: fileId || "",
                file_name: fileName || "General Chat",
                mime_type: mimeType || "text/plain",
                access_token: accessToken || "",
                query: query,
                history: history || [],
                thread_id: extra.threadId || null
            }),

        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Python backend error');
        }

        const data = await response.json();
        return {
            text: data.answer,
            threadId: data.thread_id,
            metadata: { engine: 'Agentic RAG for Dummies', model: 'gemini-1.5-flash' }
        };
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
        // The Python backend on Render has its health check at the root '/'
        const response = await fetch(`${PYTHON_BACKEND_URL}/`, { 
            method: 'GET',
            headers: { 'Accept': 'application/json' }
        });
        return response.ok;
    } catch (e) {
        return false;
    }
};
