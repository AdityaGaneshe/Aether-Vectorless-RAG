from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import time
import os
from dotenv import load_dotenv
import ollama

from graph_engine import KnowledgeGraph
from traversal import extract_query_concepts, multi_hop_traverse, build_context_from_traversal
from document_parser import parse_file

load_dotenv()

app = FastAPI(title="NEXUS RAG API")

app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

kg = KnowledgeGraph()
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.2")

@app.post("/upload")
async def upload_document(file: UploadFile = File(...)):
    content = await file.read()
    text = parse_file(content, file.filename)
    kg.ingest_document(text, file.filename)
    return {"status": "indexed", "stats": kg.get_stats()}

@app.post("/query")
async def query(payload: dict):
    query_text = payload.get("query", "")
    mode = payload.get("mode", "factual")
    t0 = time.time()
    
    # Step 1: find seed nodes from query
    seeds = extract_query_concepts(query_text, kg.graph)
    
    # Step 2: multi-hop traversal
    traversal = multi_hop_traverse(kg.graph, seeds, max_hops=3)
    
    # Step 3: build context
    context = build_context_from_traversal(traversal)
    
    # Step 4: call LLM (Ollama) — trim context to avoid token overflow
    MAX_CONTEXT_CHARS = 6000
    if len(context) > MAX_CONTEXT_CHARS:
        context = context[:MAX_CONTEXT_CHARS] + "\n...[context trimmed]"

    try:
        response = ollama.chat(
            model=OLLAMA_MODEL,
            messages=[
                {"role": "system", "content": f"You are NEXUS, a vectorless reasoning RAG. Mode: {mode}. Use the provided graph traversal evidence to answer precisely. Always show your reasoning steps."},
                {"role": "user", "content": f"{context}\n\nQUESTION: {query_text}"}
            ]
        )
        answer = response.message.content
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Ollama error: {str(e)}")
    
    latency = int((time.time() - t0) * 1000)
    
    return {
        "answer": answer,
        "traversal": traversal,
        "latency_ms": latency,
        "seeds": seeds
    }

@app.get("/graph")
def get_graph():
    return kg.to_json()

@app.get("/stats")
def get_stats():
    return kg.get_stats()

@app.delete("/reset")
def reset_graph():
    global kg
    kg = KnowledgeGraph()
    return {"status": "cleared", "stats": kg.get_stats()}
