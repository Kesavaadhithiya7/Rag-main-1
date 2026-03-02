import os
import uvicorn
from fastapi import FastAPI, HTTPException, Body
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
import google.generativeai as genai
import fitz  # PyMuPDF
from pptx import Presentation
import io
import requests
import numpy as np
from dotenv import load_dotenv
from groq import Groq # NEW: Groq for LPU speed

load_dotenv()

app = FastAPI(title="Ragdrive Python Backend")

# Enable CORS for the Expo app
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configuration from environment or keys
genai.configure(api_key=os.getenv("GEMINI_API_KEY"))
groq_client = Groq(api_key=os.getenv("GROQ_API_KEY")) # NEW: Groq Client

# --- Document Extraction Helpers ---

def extract_text(content: bytes, mime_type: str) -> str:
    """Enhanced extraction with Vision support for images."""
    if "pdf" in mime_type:
        try:
            doc = fitz.open(stream=content, filetype="pdf")
            return "".join([page.get_text() for page in doc])
        except:
            return "[PDF Extraction Failed]"
    elif "image" in mime_type:
        # Use Gemini Vision for OCR (Still best for Vision)
        print(f"Using Vision OCR for {mime_type}...")
        try:
            model = genai.GenerativeModel('gemini-1.5-flash')
            # For images, we pass the bytes directly to Gemini
            response = model.generate_content([
                "Extract all text from this image accurately. List key details.",
                {"mime_type": mime_type, "data": content}
            ])
            return response.text
        except Exception as e:
            print(f"Vision OCR failed: {e}")
            return "[Vision Extraction Failed]"
    elif "presentation" in mime_type:
        try:
            prs = Presentation(io.BytesIO(content))
            text = ""
            for slide in prs.slides:
                for shape in slide.shapes:
                    if hasattr(shape, "text"):
                        text += shape.text + "\n"
            return text
        except:
            return "[PPTX Extraction Failed]"
    else:
        try:
            return content.decode("utf-8", errors="ignore")
        except:
            return "[Text Decoding Failed]"

# --- NLP Extraction Hub (Accelerated by Groq) ---

def nlp_extract(text: str) -> str:
    """Uses Groq LPU for near-instant NLP insights."""
    try:
        completion = groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": "Analyze document text and extract: 1. KEY ENTITIES, 2. CORE FACTS (5 bullets), 3. SEMANTIC SUMMARY (2 sentences)."},
                {"role": "user", "content": f"TEXT: {text[:8000]}"}
            ],
            temperature=0.3,
            max_tokens=500
        )
        return completion.choices[0].message.content
    except Exception as e:
        print(f"Groq Extraction failed: {e}")
        return "No insights available."

# --- Manual RAG Core ---

class SimpleRag:
    def __init__(self):
        self.file_data = {} # file_id -> {"chunks": [], "embeddings": [], "insights": ""}

    def compute_embedding(self, text: str):
        # Gemini is still excellent and fast for embeddings
        result = genai.embed_content(
            model="models/text-embedding-004",
            content=text,
            task_type="retrieval_document"
        )
        return result['embedding']

    def process_file(self, file_id: str, text: str):
        # 1. Proactive NLP Extraction (Now powered by Groq)
        print(f"Running Groq-Accelerated NLP Extraction for {file_id}...")
        insights = nlp_extract(text)
        
        # 2. Chunking & Embedding
        chunks = [text[i:i+1000] for i in range(0, len(text), 800)]
        embeddings = []
        for chunk in chunks:
            try:
                embeddings.append(self.compute_embedding(chunk))
            except:
                continue
        self.file_data[file_id] = {
            "chunks": chunks, 
            "embeddings": embeddings,
            "insights": insights
        }

    def get_relevant_context(self, file_id: str, query: str):
        if file_id not in self.file_data:
            return ""
        
        query_emb = genai.embed_content(
            model="models/text-embedding-004",
            content=query,
            task_type="retrieval_query"
        )['embedding']
        
        data = self.file_data[file_id]
        dots = [np.dot(query_emb, chunk_emb) for chunk_emb in data["embeddings"]]
        top_indices = np.argsort(dots)[-5:][::-1]
        
        relevant_chunks = "\n\n".join([data["chunks"][i] for i in top_indices])
        
        return f"--- KEY INSIGHTS ---\n{data['insights']}\n\n--- DETAILED CONTEXT ---\n{relevant_chunks}"

rag = SimpleRag()

# --- API Endpoints ---

class ChatRequest(BaseModel):
    file_id: str
    file_name: str
    mime_type: str
    access_token: str
    query: str
    history: Optional[List[dict]] = []
    file_content: Optional[str] = None # NEW: Support direct text passing

@app.post("/chat")
async def chat_with_rag(request: ChatRequest):
    try:
        # Optimization: Use provided file_content if available
        if request.file_id not in rag.file_data:
            if request.file_content:
                rag.process_file(request.file_id, request.file_content)
            else:
                headers = {"Authorization": f"Bearer {request.access_token}"}
                url = f"https://www.googleapis.com/drive/v3/files/{request.file_id}?alt=media"
                response = requests.get(url, headers=headers)
                
                if response.status_code != 200:
                    raise HTTPException(status_code=400, detail="Failed to fetch file")
                
                text = extract_text(response.content, request.mime_type)
                rag.process_file(request.file_id, text)

        context = rag.get_relevant_context(request.file_id, request.query)
        
        # Enable Groq Streaming
        def generate():
            completion = groq_client.chat.completions.create(
                model="llama-3.3-70b-versatile",
                messages=[
                    {"role": "system", "content": "You are a professional RAG assistant. Use the provided context to answer questions accurately and concisely."},
                    {"role": "user", "content": f"CONTEXT: {context}\n\nQUESTION: {request.query}"}
                ],
                temperature=0.5,
                max_tokens=800,
                stream=True # STREAMING ENABLED
            )
            for chunk in completion:
                content = chunk.choices[0].delta.content
                if content:
                    yield content

        return StreamingResponse(generate(), media_type="text/plain")

    except Exception as e:
        print(f"Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/")
def health_check():
    return {"status": "ok"}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
