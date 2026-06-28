import os
import shutil
from typing import List, Dict, Any
from fastapi import FastAPI, UploadFile, File, HTTPException, Form
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

# Import our LangGraph agent graph
from agents.graph import agent_graph
from langchain_core.messages import HumanMessage, AIMessage

load_dotenv()

app = FastAPI(title="SharePoint AI Agent Backend")

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify frontend origin
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
os.makedirs(UPLOAD_DIR, exist_ok=True)

# Pydantic models
class MessageModel(BaseModel):
    role: str # 'user' or 'assistant'
    content: str

class ChatRequest(BaseModel):
    messages: List[MessageModel]
    agent_type: str
    selected_files: List[str]

# Seed some mock documents if the data directory is empty
def seed_mock_files():
    mock_files = {
        "SharePoint_Guidelines.txt": """SharePoint AI Workspace Guidelines
1. Keep documents organized in relevant libraries.
2. Tag files with appropriate metadata for better indexing.
3. Use the integrated AI Agents to summarize large docs.
4. Make sure sensitive files are restricted to permitted teams only.
5. Project updates should be posted weekly in the announcements folder.""",
        "Project_Alpha_Q3_Plan.md": """# Project Alpha Q3 Operations Plan

## Executive Summary
This document outlines the strategic priorities for Project Alpha during the third quarter of fiscal year 2026.

## Major Deliverables
* **Milestone 1**: Deploy FastAPI backend infrastructure (Target: July 15)
* **Milestone 2**: Design React minimalist Fluent dashboard (Target: August 1)
* **Milestone 3**: Integrations of LangChain and LangGraph workflow (Target: August 20)

## Resource Allocation
* Engineering: 4 Full-time Employees (FTE)
* Design: 1 FTE
* QA Testing: 1 FTE""",
        "Quarterly_Sales_2026.csv": """Quarter,Product_Line,Sales_USD,Growth_Pct
Q1,Software Licenses,150000,12.5
Q1,Cloud Subscriptions,280000,24.0
Q1,Consulting Services,95000,5.0
Q2,Software Licenses,165000,10.0
Q2,Cloud Subscriptions,340000,21.4
Q2,Consulting Services,110000,15.8"""
    }
    for filename, content in mock_files.items():
        filepath = os.path.join(UPLOAD_DIR, filename)
        if not os.path.exists(filepath):
            with open(filepath, "w", encoding="utf-8") as f:
                f.write(content)

@app.on_event("startup")
def on_startup():
    seed_mock_files()

@app.get("/api/files")
def list_files():
    files_list = []
    for filename in os.listdir(UPLOAD_DIR):
        filepath = os.path.join(UPLOAD_DIR, filename)
        if os.path.isfile(filepath):
            stat = os.stat(filepath)
            _, ext = os.path.splitext(filename)
            files_list.append({
                "name": filename,
                "size": stat.st_size,
                "modified": stat.st_mtime * 1000,  # millisecond timestamp
                "type": ext[1:].upper() if ext else "FILE",
                "modifiedBy": "SharePoint System"
            })
    return files_list

@app.post("/api/files/upload")
async def upload_file(file: UploadFile = File(...)):
    if not file:
        raise HTTPException(status_code=400, detail="No file uploaded")
    
    # Avoid path traversal attacks by securing filename
    safe_filename = os.path.basename(file.filename)
    filepath = os.path.join(UPLOAD_DIR, safe_filename)
    
    try:
        with open(filepath, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Could not save file: {str(e)}")
        
    return {"message": "File uploaded successfully", "filename": safe_filename}

@app.get("/api/files/{filename}")
def get_file_content(filename: str):
    safe_filename = os.path.basename(filename)
    filepath = os.path.join(UPLOAD_DIR, safe_filename)
    
    if not os.path.exists(filepath) or not os.path.isfile(filepath):
        raise HTTPException(status_code=404, detail="File not found")
        
    try:
        with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
            content = f.read()
        return {"name": safe_filename, "content": content}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error reading file: {str(e)}")

@app.delete("/api/files/{filename}")
def delete_file(filename: str):
    safe_filename = os.path.basename(filename)
    filepath = os.path.join(UPLOAD_DIR, safe_filename)
    
    if not os.path.exists(filepath) or not os.path.isfile(filepath):
        raise HTTPException(status_code=404, detail="File not found")
        
    try:
        os.remove(filepath)
        return {"message": "File deleted successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error deleting file: {str(e)}")

@app.post("/api/chat")
async def chat_endpoint(request: ChatRequest):
    # Load requested files content
    files_context = []
    for filename in request.selected_files:
        safe_filename = os.path.basename(filename)
        filepath = os.path.join(UPLOAD_DIR, safe_filename)
        if os.path.exists(filepath) and os.path.isfile(filepath):
            try:
                with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
                    content = f.read()
                files_context.append({
                    "name": safe_filename,
                    "content": content
                })
            except Exception as e:
                # Log error and continue
                print(f"Error reading {safe_filename} for chat context: {e}")
                
    # Build message list for LangGraph State
    messages = []
    for msg in request.messages:
        if msg.role == "user":
            messages.append(HumanMessage(content=msg.content))
        else:
            messages.append(AIMessage(content=msg.content))
            
    # Run through LangGraph
    state_input = {
        "messages": messages,
        "agent_type": request.agent_type,
        "files": files_context,
        "next_step": "agent"
    }
    
    try:
        result = agent_graph.invoke(state_input)
        # Extract the last AI response
        last_msg = result["messages"][-1]
        
        return {
            "response": last_msg.content,
            "agent_type": request.agent_type
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error executing agent workflow: {str(e)}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
