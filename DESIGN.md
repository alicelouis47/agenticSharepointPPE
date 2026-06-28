# เอกสารการออกแบบระบบ (DESIGN.md) — SharePoint AI Hub

เอกสารฉบับนี้อธิบายรายละเอียดเกี่ยวกับสถาปัตยกรรมและการออกแบบระบบของ **SharePoint AI Hub** ซึ่งเป็นแพลตฟอร์มการจัดการเอกสารร่วมกับการวิเคราะห์ข้อมูลด้วย AI Agents ที่ขับเคลื่อนด้วย **FastAPI**, **React (TypeScript)** และ **LangGraph**

---

## 1. ภาพรวมสถาปัตยกรรม (System Architecture)

ระบบประกอบด้วย 3 ส่วนหลัก:
1. **Frontend (React + Vite + TypeScript)**: ส่วนต่อประสานผู้ใช้ที่เป็นแบบ Modern Fluent UI มีแผงควบคุมหลัก เมนูจัดการเอกสาร และห้องแชทกับ AI ในหน้าเดียว
2. **Backend (FastAPI)**: ทำหน้าที่ให้บริการ API ในการจัดการไฟล์ (อัปโหลด, ดูข้อมูลย้อนหลัง, ลบไฟล์) และทำหน้าที่เป็นตัวกลางในการเชื่อมต่อกับ LangGraph Workflow
3. **AI Agent Engine (LangGraph + LangChain)**: เครื่องมือควบคุม State และ Flow ของ AI Agents โดยใช้ LangGraph ในการตัดสินใจและส่งงานไปยัง Node ต่างๆ

### แผนผังการทำงานของระบบ (Architecture Diagram)

```mermaid
graph TD
    subgraph Frontend [React + TS Client]
        UI[User Interface]
        FS[File Selector]
        CT[Chat Window]
    end

    subgraph Backend [FastAPI Server]
        API[API Endpoints]
        UploadDir[data/ folder]
    end

    subgraph AgentEngine [LangGraph Workflow]
        State[AgentState]
        Router{Route by Agent Type}
        CallAgent[call_agent Node]
        
        subgraph TrinoPipeline [Trino Agent Pipeline]
            T2S[text2sql Node]
            Val[validate Node]
            Exec[execute Node]
            Save[save_file Node]
            Anal[analysis Node]
        end
    end

    subgraph DataStore [Database / Storage]
        Trino[Trino DB Server]
        SQLite[Mock SQLite DB]
    end

    UI -->|API Requests| API
    API -->|Save Files| UploadDir
    API -->|Invoke Graph| State
    State --> Router
    Router -->|Standard Agent| CallAgent
    Router -->|Trino Agent| T2S
    
    T2S --> Val
    Val --> Exec
    Exec -->|Queries| Trino
    Exec -->|Fallback Queries| SQLite
    Exec --> Save
    Save -->|Export CSV| UploadDir
    Save --> Anal
    
    CallAgent --> UI
    Anal --> UI
```

---

## 2. การออกแบบส่วนหน้า (Frontend Design)

หน้าจอผู้ใช้ได้รับการออกแบบตามหลัก Modern UI ที่เรียบหรูและตอบสนองได้รวดเร็ว (Responsive layout) โดยใช้เทคโนโลยีดังนี้:
* **Framework**: React 18, Vite, TypeScript
* **Icons**: [Lucide React](https://lucide.dev/)
* **CSS**: Custom vanilla CSS (`App.css`, `index.css`) ที่มีระบบธีมแบบพรีเมียม (Premium glassmorphism, โทนสีน้ำเงินคอร์ปอเรตสไตล์ Microsoft SharePoint และมี Micro-animations ตอนโต้ตอบ)
* **โครงสร้างเมนูหลัก (Navigation)**:
  * **Dashboard**: แสดงสถานะระบบ, แผงควบคุม AI Agents, และเอกสารล่าสุด
  * **Documents**: สำหรับจัดการเอกสารหลัก (การอัปโหลดไฟล์ใหม่, การพรีวิวเนื้อหาของไฟล์, และการลบไฟล์ที่ไม่ใช้แล้ว)
  * **AI Chat**: ระบบห้องสนทนาแยกตามโมเดล Agent ที่ผู้ใช้เลือก พร้อมการอ้างอิงไฟล์บริบท (Context Selection) ทางแถบขวา

---

## 3. การออกแบบส่วนหลัง (Backend Design)

Backend ถูกพัฒนาขึ้นด้วย **FastAPI** เพื่อประสิทธิภาพและความง่ายในการสร้าง API:
* **API Endpoints**:
  * `GET /api/files`: ดึงรายการไฟล์ทั้งหมดในไดเรกทอรี `backend/data/` (ข้อมูลที่แสดง ได้แก่ ชื่อไฟล์, ขนาด, วันเวลาแก้ไข, ประเภทไฟล์)
  * `POST /api/files/upload`: อัปโหลดไฟล์จากไคลเอนต์ไปยังโฟลเดอร์เก็บข้อมูลเซิร์ฟเวอร์
  * `GET /api/files/{filename}`: ดึงเนื้อหาภายในไฟล์ออกมาแสดงผล (รองรับ text/markdown/csv)
  * `DELETE /api/files/{filename}`: ลบไฟล์จากระบบจัดเก็บข้อมูล
  * `POST /api/chat`: จุดรับคำถามและส่งข้อมูลต่อให้ LangGraph ประมวลผล โดยรับโครงสร้างข้อมูล `ChatRequest` (มีข้อความประวัติแชท, ชนิดของ Agent, และไฟล์บริบทที่เลือก)

---

## 4. โครงสร้างฐานข้อมูลและการจำลองข้อมูล (Database & Trino Integration)

สำหรับ **Trino Data Explorer** ระบบมีการเชื่อมต่อข้อมูล 2 แบบ:
1. **Real Trino Server**: หากมีการกำหนดค่าแปรผันในไฟล์สภาพแวดล้อม (`TRINO_HOST` ใน `.env`) ระบบจะรันผ่านไดรเวอร์ของ `trino` จริง
2. **In-Memory SQLite Mockup**: หากไม่มีการกำหนดค่า Trino ระบบจะจำลองฐานข้อมูลไว้ในหน่วยความจำชั่วคราวผ่าน SQLite3 เพื่อสาธิตการทำงาน โดยมีโครงสร้างตารางดังนี้:

### ตาราง `document_audit_logs` (ประวัติการใช้งานเอกสาร)
ตารางนี้ใช้เก็บข้อมูลประวัติการทำงานของพนักงานที่เกี่ยวข้องกับเอกสารใน SharePoint

| Column Name | Data Type | Description |
| :--- | :--- | :--- |
| `log_id` | INTEGER (PK) | ไอดีบันทึกประวัติหลัก |
| `event_time` | TEXT | วันเวลาที่เกิดเหตุการณ์ |
| `user_name` | TEXT | อีเมลหรือรหัสของผู้ใช้งาน |
| `file_name` | TEXT | ชื่อไฟล์เอกสารที่เกี่ยวข้อง |
| `action_type` | TEXT | กิจกรรมที่ทำ (UPLOAD, VIEW, MODIFY, DELETE) |

### ตาราง `workspace_storage_stats` (สถิติพื้นที่จัดเก็บของแผนก)
ตารางนี้ใช้เก็บข้อมูลสรุปปริมาณการใช้งานพื้นที่เก็บข้อมูลแบ่งตามแผนก

| Column Name | Data Type | Description |
| :--- | :--- | :--- |
| `stat_id` | INTEGER (PK) | ไอดีสถิติหลัก |
| `department` | TEXT | ชื่อแผนก |
| `total_files` | INTEGER | จำนวนไฟล์ทั้งหมดของแผนก |
| `used_bytes` | INTEGER | ปริมาณพื้นที่ที่ใช้งานจริง (Bytes) |
| `max_limit_bytes` | INTEGER | ปริมาณโควต้าพื้นที่สูงสุดที่อนุญาต (Bytes) |

---

## 5. ขั้นตอนการประมวลผลข้อมูล (Data Flow)

ลำดับการประมวลผลเมื่อผู้ใช้ป้อนคำสั่งมีดังนี้:

```
[ผู้ใช้ป้อนคำสั่งบน UI]
        │
        ▼
[Frontend ส่งข้อมูลไปยัง API `/api/chat`]
        │
        ▼
[FastAPI ดึงเนื้อหาเอกสาร RAG และตั้งต้นข้อมูลให้ LangGraph]
        │
        ▼
[LangGraph Node ตัดสินใจเลือก Pipeline]
 ├── ถ้าเป็น Standard Agent (Summarizer, Q&A, Analyst, Draft)
 │     └── LLM ประมวลผลจากเนื้อหาไฟล์บริบท -> ส่งคำตอบคืนผู้ใช้
 └── ถ้าเป็น Trino Agent
       ├── 1. Text-to-SQL (แปลงภาษาพูดเป็น SQL ด้วย LLM หรือ Fallback Parser)
       ├── 2. SQL Validator (ตรวจสอบคำสั่ง SQL เพื่อความปลอดภัย ห้ามรันเขียน/ลบข้อมูล)
       ├── 3. Execute DB (รันคิวรีผ่าน Trino หรือ Mock SQLite)
       ├── 4. Export CSV (บันทึกผลลัพธ์เป็นไฟล์ CSV ใหม่ในโฟลเดอร์ของ SharePoint อัตโนมัติ)
       └── 5. AI Analysis (วิเคราะห์สรุปข้อมูลดิบในตารางเป็นข้อความที่อ่านง่าย)
        │
        ▼
[ส่งคำตอบแบบ Markdown กลับไปยัง Frontend เพื่อแสดงผล]
```
