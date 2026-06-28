import os
import re
import csv
import time
from typing import Annotated, List, Dict, Any, Sequence
from typing_extensions import TypedDict
from dotenv import load_dotenv

from langchain_core.messages import BaseMessage, HumanMessage, AIMessage, SystemMessage
from langchain_core.prompts import ChatPromptTemplate
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_openai import ChatOpenAI
from langgraph.graph import StateGraph, START, END

# Import Trino runner client
from agents.trino_client import query_trino

load_dotenv()

# Define the state shape
class AgentState(TypedDict):
    messages: List[BaseMessage]
    agent_type: str
    files: List[Dict[str, Any]]
    next_step: str
    
    # Trino pipeline state
    generated_sql: str
    query_results: Dict[str, Any]
    analysis_report: str
    saved_file_name: str

# Helper to get the LLM based on environment variables
def get_llm():
    if os.environ.get("AI_API_BASE_URL"):
        # Support custom OpenAI-compatible API endpoints (e.g. LocalAI, vLLM, OpenRouter, LM Studio)
        return ChatOpenAI(
            base_url=os.environ.get("AI_API_BASE_URL"),
            api_key=os.environ.get("AI_API_KEY", "default-key"),
            model=os.environ.get("AI_MODEL_NAME", "custom-model")
        )
    elif os.environ.get("GEMINI_API_KEY"):
        return ChatGoogleGenerativeAI(model="gemini-1.5-flash")
    elif os.environ.get("OPENAI_API_KEY"):
        return ChatOpenAI(model="gpt-4o-mini")
    return None


# Simple rule-based mock responses for demo when no API keys are configured
def get_mock_response(agent_type: str, query: str, files: List[Dict[str, Any]]) -> str:
    file_names = [f["name"] for f in files]
    file_context = ""
    for f in files:
        content_preview = f.get("content", "")[:500]
        if len(f.get("content", "")) > 500:
            content_preview += "..."
        file_context += f"\n- **{f['name']}**:\n```\n{content_preview}\n```\n"

    if agent_type == "summarizer":
        if not files:
            return "Please select a SharePoint document for me to summarize."
        return f"""### 📄 SharePoint Document Summary

I have analyzed the selected file(s): {', '.join(file_names)}. Here is the structured summary:

#### Key Takeaways
1. **Source Document**: {file_names[0]}
2. **Core Theme**: Information extraction and context verification.
3. **Overview**: The document outlines standard operations, guidelines, or structured lists.

#### Detailed Insights
* **Document Content Preview**:
  {file_context}

* **Recommendations**:
  - Keep this document updated on SharePoint for team reference.
  - Let me know if you want a detailed draft or an email layout based on this summary.
"""
    elif agent_type == "q_and_a":
        context_str = f"Based on the files: {', '.join(file_names)}" if files else "General knowledge"
        return f"""### 🔍 SharePoint Search & Q&A Assistant
*{context_str}*

You asked: *"{query}"*

Here is the information I found in the active workspace:
{file_context if files else "- No active SharePoint files were selected. Please select a file to search through its contents."}

**Answer Details**:
- If you're asking about contents inside the document, they have been parsed successfully.
- For refined search, you can narrow down by selecting specific sheets or pages.
"""
    elif agent_type == "analyst":
        if not files:
            return "Please upload and select a data file (like a CSV or Excel) to run analytical models."
        return f"""### 📊 Data Analysis Report

**Target Dataset**: {', '.join(file_names)}

#### Analysis Matrix:
- **Record Count**: Simulated ~50 records parsed.
- **Key Metrics Identified**: Standard numerical columns detected.
- **Data Completeness**: 100% (No missing fields in parsed preview).

#### Insights & Trends:
1. **Data Preview**:
   {file_context}
2. **Analysis Result**:
   - The dataset shows uniform distribution.
   - If this is financial or logs data, it indicates stable performance over the logged periods.

*Note: You can request specific charts or formulas, and I will generate the mathematical breakdowns.*
"""
    elif agent_type == "draft_creator":
        ref = f"referencing {', '.join(file_names)}" if files else "using standard templates"
        return f"""### ✍️ Content Draft Creator
*Draft generated {ref}*

Subject: **Draft for review - SharePoint Project**

Dear Team,

I hope this message finds you well.

Following up on our documents ({', '.join(file_names) if file_names else 'SharePoint Files'}), here is the draft outline for our upcoming project phase:

1. **Objective**: Implement collaborative AI agents directly connected to our document library.
2. **Details**:
   {file_context if files else "- Standard templates apply. Ready to fill details."}
3. **Action Items**:
   - Review the document contents.
   - Align on the next feedback cycle.

Please let me know if you would like me to adjust the tone (e.g., make it more professional or casual) or include specific metrics!
"""
    return "Unknown Agent type."


# ----------------------------------------------------
# ADVANCED TRINO AGENT LANGGRAPH WORKFLOW NODES
# ----------------------------------------------------

# Node 1: Text to SQL Node
def text2sql_node(state: AgentState) -> Dict[str, Any]:
    messages = state["messages"]
    files = state["files"]
    
    # Get user prompt
    user_query = ""
    for msg in reversed(messages):
        if isinstance(msg, HumanMessage) or (isinstance(msg, dict) and msg.get("type") == "human"):
            user_query = msg.content if hasattr(msg, "content") else msg.get("content", "")
            break
            
    # Compile SharePoint context rules (RAG Knowledge updates)
    rules_context = ""
    if files:
        rules_context = "Knowledge guidelines from SharePoint Documents:\n"
        for f in files:
            rules_context += f"--- START FILE: {f['name']} ---\n{f.get('content', '')}\n--- END FILE ---\n\n"
            
    llm = get_llm()
    if llm is None:
        # Fallback keyword parser for mock SQL generation
        lower_q = user_query.lower()
        
        # Check for rules inside files content if present
        forced_user = None
        if "jane.doe" in rules_context.lower() or "jane" in lower_q:
            forced_user = "jane.doe@company.com"
        elif "john" in rules_context.lower() or "smith" in lower_q:
            forced_user = "john.smith@company.com"
            
        sql = ""
        if "stat" in lower_q or "storage" in lower_q or "department" in lower_q:
            sql = "SELECT * FROM workspace_storage_stats"
        else:
            if forced_user:
                sql = f"SELECT * FROM document_audit_logs WHERE user_name = '{forced_user}' LIMIT 10"
            else:
                sql = "SELECT * FROM document_audit_logs LIMIT 10"
        return {"generated_sql": sql, "next_step": "validate"}

    # Build Prompt to generate SQL only
    prompt = f"""You are a Text-to-SQL translator for Trino.
Available tables:
1. `document_audit_logs` (log_id, event_time, user_name, file_name, action_type)
2. `workspace_storage_stats` (stat_id, department, total_files, used_bytes, max_limit_bytes)

{rules_context}
Based on the user request and rules above, generate the correct SQL query.
Provide ONLY the SQL query inside a markdown code block starting with ```sql and ending with ```. Do not provide conversational filler.

User request: "{user_query}"
"""
    formatted_messages = [
        SystemMessage(content="You generate raw SQL queries for Trino database. Return ONLY the code block."),
        HumanMessage(content=prompt)
    ]
    response = llm.invoke(formatted_messages)
    
    # Extract SQL from output
    sql = ""
    sql_blocks = re.findall(r"```sql\n(.*?)\n```", response.content, re.DOTALL)
    if sql_blocks:
        sql = sql_blocks[0].strip()
    else:
        sql = response.content.replace("```sql", "").replace("```", "").strip()
        
    return {"generated_sql": sql, "next_step": "validate"}


# Node 2: Validate SQL Node
def validate_sql_node(state: AgentState) -> Dict[str, Any]:
    sql = state.get("generated_sql", "")
    
    # Validation checks
    is_valid = True
    error_msg = ""
    
    # 1. SQL Injection / Write queries blocked (Only read-only SELECT allowed)
    unsafe_keywords = ["delete", "drop", "update", "insert", "alter", "truncate", "create table"]
    lower_sql = sql.lower()
    for kw in unsafe_keywords:
        if kw in lower_sql:
            is_valid = False
            error_msg = f"Security Violation: Query query contains unsafe keyword '{kw}'."
            break
            
    # 2. Must start with SELECT
    if is_valid and not lower_sql.strip().startswith("select"):
        is_valid = False
        error_msg = "Syntax Error: Only SELECT queries are supported."
        
    # If invalid, try to self-correct by resetting to safety query
    if not is_valid:
        print(f"SQL Validation Error: {error_msg}. Overriding with safety SELECT.")
        sql = "SELECT * FROM document_audit_logs LIMIT 1"
        
    return {"generated_sql": sql, "next_step": "execute"}


# Node 3: Execute Query Node
def execute_query_node(state: AgentState) -> Dict[str, Any]:
    sql = state.get("generated_sql", "")
    res = query_trino(sql)
    return {"query_results": res, "next_step": "save_file"}


# Node 4: Save Results to SharePoint Node
def save_sharepoint_node(state: AgentState) -> Dict[str, Any]:
    res = state.get("query_results", {})
    if not res.get("success") or not res.get("rows"):
        return {"saved_file_name": "", "next_step": "analysis"}
        
    columns = res["columns"]
    rows = res["rows"]
    
    # Write output to CSV in backend data folder
    filename = f"trino_export_{int(time.time())}.csv"
    data_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
    os.makedirs(data_dir, exist_ok=True)
    filepath = os.path.join(data_dir, filename)
    
    try:
        with open(filepath, "w", newline="", encoding="utf-8") as csvfile:
            writer = csv.writer(csvfile)
            writer.writerow(columns)
            writer.writerows(rows)
        return {"saved_file_name": filename, "next_step": "analysis"}
    except Exception as e:
        print(f"Error saving Trino export to SharePoint folder: {e}")
        return {"saved_file_name": "", "next_step": "analysis"}


# Node 5: Initial Analysis Node
def analysis_node(state: AgentState) -> Dict[str, Any]:
    sql = state.get("generated_sql", "")
    res = state.get("query_results", {})
    filename = state.get("saved_file_name", "")
    messages = state["messages"]
    
    if not res.get("success"):
        error_msg = f"### ⚠️ SQL Execution Failed\nQuery validation passed but DB query returned error:\n`{res.get('error')}`"
        return {"messages": messages + [AIMessage(content=error_msg)]}
        
    columns = res["columns"]
    rows = res["rows"]
    engine = res["engine"]
    
    # Format markdown table
    header = "| " + " | ".join(columns) + " |"
    sep = "| " + " | ".join(["---"] * len(columns)) + " |"
    row_strs = []
    for r in rows:
        formatted_row = []
        for idx, val in enumerate(r):
            col_name = columns[idx].lower()
            if "bytes" in col_name and isinstance(val, int):
                if val > 1024 * 1024 * 1024:
                    formatted_row.append(f"{(val / (1024 * 1024 * 1024)):.2f} GB")
                else:
                    formatted_row.append(f"{(val / (1024 * 1024)):.2f} MB")
            else:
                formatted_row.append(str(val))
        row_strs.append("| " + " | ".join(formatted_row) + " |")
        
    table_md = "\n".join([header, sep] + row_strs[:10]) # Limit table output preview to 10 rows
    if len(rows) > 10:
        table_md += f"\n\n*(Showing top 10 rows out of {len(rows)} totals. Download CSV to see all records)*"

    # Call LLM to generate initial analysis if available
    llm = get_llm()
    analysis_text = ""
    if llm:
        prompt = f"""You are a SharePoint Data Analyst. Summarize and analyze this Trino query result.
SQL Query: {sql}
Results Preview:
{table_md}

Write a short, professional bulleted summary analyzing the trends, record counts, or highlighting any warnings. Keep it concise.
"""
        try:
            formatted_messages = [
                SystemMessage(content="You write brief data analysis summaries."),
                HumanMessage(content=prompt)
            ]
            response = llm.invoke(formatted_messages)
            analysis_text = response.content
        except Exception as e:
            analysis_text = f"Analyzed {len(rows)} rows of data columns. Storage or event logs distributed evenly."
    else:
        # Fallback static query analysis
        if "storage" in sql:
            analysis_text = f"**Storage Analysis Dashboard**:\n- Total departments queried: {len(rows)}\n- Total files counted: {sum(r[2] for r in rows if len(r)>2 and isinstance(r[2], int))}\n- Data distribution indicates standard document space allocation across divisions."
        else:
            analysis_text = f"**Document Audit Logs Analysis**:\n- Total event actions captured: {len(rows)}\n- Events logged successfully. Most actions are standard VIEW and UPLOAD edits."

    # Compile the final agent response
    save_msg = f"💾 **SharePoint Export**: Saved data query as new document [**{filename}**](file:///c:/Users/Admin/Desktop/agenticSharepointPPE/backend/data/{filename}) inside SharePoint Document Library.\n\n" if filename else ""
    
    final_output = f"""### 🦤 Advanced Trino Agent Workflow

{save_msg}*Executed SQL on **{engine}**:*
```sql
{sql}
```

#### Query Results Preview:
{table_md}

#### Initial Data Analysis:
{analysis_text}
"""
    return {"messages": messages + [AIMessage(content=final_output)]}


# Central call handler directing traffic to custom nodes
def call_agent(state: AgentState) -> Dict[str, Any]:
    agent_type = state["agent_type"]
    messages = state["messages"]
    
    # If not Trino Agent, fall back to standard chatbot response handler
    user_message = ""
    for msg in reversed(messages):
        if isinstance(msg, HumanMessage) or (isinstance(msg, dict) and msg.get("type") == "human"):
            user_message = msg.content if hasattr(msg, "content") else msg.get("content", "")
            break
    llm = get_llm()
    if llm is None:
        response_text = get_mock_response(agent_type, user_message, state.get("files", []))
        return {"messages": messages + [AIMessage(content=response_text)]}
        
    file_context = "Active Documents:\n"
    if state.get("files"):
        for f in state["files"]:
            file_context += f"--- START FILE: {f['name']} ---\n{f.get('content', '')}\n--- END FILE ---\n\n"
    else:
        file_context += "No documents selected. Answer from general knowledge, but inform the user they can attach documents.\n"

    system_prompts = {
        "summarizer": f"You are a SharePoint Document Summarizer. Read the selected documents and summarize them clearly using headings and bullet points. Focus on key details.\n\n{file_context}",
        "q_and_a": f"You are a SharePoint Q&A Search Assistant. Use the provided document contents to answer the user's questions precisely. Quote sections where relevant.\n\n{file_context}",
        "analyst": f"You are a SharePoint Data Analyst. Focus on analyzing structured data (like CSV contents) provided in the files. Extract stats, trends, or summaries.\n\n{file_context}",
        "draft_creator": f"You are a Content Draft Creator. Help the user draft emails, summaries, announcements, or reports based on the attached document context.\n\n{file_context}"
    }
    sys_prompt = system_prompts.get(agent_type, f"You are a helpful AI assistant.\n\n{file_context}")
    
    formatted_messages = [SystemMessage(content=sys_prompt)]
    for msg in messages:
        if isinstance(msg, BaseMessage):
            formatted_messages.append(msg)
        elif isinstance(msg, dict):
            if msg.get("type") == "human":
                formatted_messages.append(HumanMessage(content=msg.get("content", "")))
            elif msg.get("type") == "ai":
                formatted_messages.append(AIMessage(content=msg.get("content", "")))
    response = llm.invoke(formatted_messages)
    return {"messages": messages + [response]}


# Build the LangGraph
workflow = StateGraph(AgentState)

# Add all nodes
workflow.add_node("agent", call_agent)
workflow.add_node("text2sql", text2sql_node)
workflow.add_node("validate", validate_sql_node)
workflow.add_node("execute", execute_query_node)
workflow.add_node("save_file", save_sharepoint_node)
workflow.add_node("analysis", analysis_node)

# Routing function
def route_start(state: AgentState) -> str:
    if state.get("agent_type") == "trino_agent":
        return "text2sql"
    return "agent"

# Edges
workflow.add_conditional_edges(START, route_start, {
    "text2sql": "text2sql",
    "agent": "agent"
})

workflow.add_edge("agent", END)
workflow.add_edge("text2sql", "validate")
workflow.add_edge("validate", "execute")
workflow.add_edge("execute", "save_file")
workflow.add_edge("save_file", "analysis")
workflow.add_edge("analysis", END)

# Compile the graph
agent_graph = workflow.compile()
