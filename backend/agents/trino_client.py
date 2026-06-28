import os
import sqlite3
from typing import Dict, Any, List
from dotenv import load_dotenv

load_dotenv()

# Global variable to hold our in-memory SQLite seed DB for mocking
_mock_db_conn = None

def get_mock_db():
    global _mock_db_conn
    if _mock_db_conn is not None:
        return _mock_db_conn
        
    # Create in-memory SQLite connection
    conn = sqlite3.connect(":memory:", check_same_thread=False)
    cursor = conn.cursor()
    
    # 1. Create document_audit_logs table
    cursor.execute("""
    CREATE TABLE document_audit_logs (
        log_id INTEGER PRIMARY KEY,
        event_time TEXT,
        user_name TEXT,
        file_name TEXT,
        action_type TEXT
    )
    """)
    
    # Insert mock data
    logs_data = [
        (1, "2026-06-28 09:12:05", "jane.doe@company.com", "SharePoint_Guidelines.txt", "UPLOAD"),
        (2, "2026-06-28 10:30:11", "john.smith@company.com", "Project_Alpha_Q3_Plan.md", "VIEW"),
        (3, "2026-06-28 11:15:42", "jane.doe@company.com", "Project_Alpha_Q3_Plan.md", "MODIFY"),
        (4, "2026-06-28 13:45:00", "system_sync", "Quarterly_Sales_2026.csv", "UPLOAD"),
        (5, "2026-06-28 14:02:18", "bob.johnson@company.com", "Quarterly_Sales_2026.csv", "VIEW"),
        (6, "2026-06-28 16:11:55", "john.smith@company.com", "SharePoint_Guidelines.txt", "DELETE")
    ]
    cursor.executemany("INSERT INTO document_audit_logs VALUES (?, ?, ?, ?, ?)", logs_data)
    
    # 2. Create workspace_storage_stats table
    cursor.execute("""
    CREATE TABLE workspace_storage_stats (
        stat_id INTEGER PRIMARY KEY,
        department TEXT,
        total_files INTEGER,
        used_bytes INTEGER,
        max_limit_bytes INTEGER
    )
    """)
    
    # Insert mock statistics
    stats_data = [
        (1, "Sales & Operations", 25, 452098300, 10737418240), # ~450MB out of 10GB
        (2, "Engineering", 142, 8589934592, 53687091200),     # ~8GB out of 50GB
        (3, "Human Resources", 12, 15728640, 5368709120),        # ~15MB out of 5GB
        (4, "Marketing", 54, 1073741824, 21474836480)          # ~1GB out of 20GB
    ]
    cursor.executemany("INSERT INTO workspace_storage_stats VALUES (?, ?, ?, ?, ?)", stats_data)
    
    conn.commit()
    _mock_db_conn = conn
    return _mock_db_conn


def query_trino(sql_query: str) -> Dict[str, Any]:
    host = os.environ.get("TRINO_HOST")
    port = int(os.environ.get("TRINO_PORT", 8080))
    user = os.environ.get("TRINO_USER", "admin")
    catalog = os.environ.get("TRINO_CATALOG")
    schema = os.environ.get("TRINO_SCHEMA")
    
    # If host is configured, try running a real Trino query
    if host:
        try:
            import trino
            conn = trino.dbapi.connect(
                host=host,
                port=port,
                user=user,
                catalog=catalog,
                schema=schema
            )
            cur = conn.cursor()
            cur.execute(sql_query)
            rows = cur.fetchall()
            columns = [desc[0] for desc in cur.description]
            return {
                "success": True,
                "columns": columns,
                "rows": rows,
                "engine": "Trino DB Driver"
            }
        except Exception as e:
            # Fallback to local mock SQLite and note the connection issue
            print(f"Trino Connection Failed: {e}. Falling back to SQLite mock engine.")
            return query_sqlite_mock(sql_query, trino_error=str(e))
    
    # Default to sqlite simulation
    return query_sqlite_mock(sql_query)


def query_sqlite_mock(sql_query: str, trino_error: str = None) -> Dict[str, Any]:
    conn = get_mock_db()
    cursor = conn.cursor()
    
    # Simple formatting/cleaning to handle basic query inputs safely
    # SQLite is case insensitive but Trino queries might have catalog path qualifiers like "hive.default.document_audit_logs"
    # We strip catalog/schema qualifiers so they map to local SQLite tables
    clean_query = sql_query
    for qualifier in ["hive.default.", "memory.default.", "default."]:
        clean_query = clean_query.replace(qualifier, "")
        
    try:
        cursor.execute(clean_query)
        rows = cursor.fetchall()
        columns = [desc[0] for desc in cursor.description]
        
        info = "Mock Trino Engine (In-Memory SQLite)"
        if trino_error:
            info += f" [Real Trino Failed: {trino_error[:60]}]"
            
        return {
            "success": True,
            "columns": columns,
            "rows": rows,
            "engine": info
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "engine": "Mock Trino Engine (In-Memory SQLite)"
        }
