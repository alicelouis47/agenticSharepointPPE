# เอกสารคำอธิบาย AI Agents (AGENT.md) — SharePoint AI Hub

เอกสารฉบับนี้อธิบายรายละเอียดการทำงาน ข้อกำหนดเฉพาะ และระบบรักษาความปลอดภัยของ **AI Agents** ทั้งหมดที่อยู่ในระบบ **SharePoint AI Hub** ซึ่งประมวลผลด้วยโมเดลภาษาขนาดใหญ่ (LLM) และควบคุมทิศทางการสนทนาด้วย **LangGraph**

---

## 1. รายชื่อและบทบาทของ AI Agents (Agents Directory)

ในระบบมี AI Agents ให้เลือกใช้งานตามความเหมาะสมของงานทั้งหมด 5 รูปแบบ:

### 1.1 Document Summarizer (`summarizer`)
* **วัตถุประสงค์**: ใช้สำหรับสรุปเอกสารที่มีความยาวหรือต้องการทราบใจความสำคัญอย่างรวดเร็ว
* **พฤติกรรมหลัก**:
  * วิเคราะห์ไฟล์ที่เลือกผ่านกลไก RAG (Retrieval-Augmented Generation)
  * แสดงผลลัพธ์เป็นโครงสร้างหัวข้อชัดเจน ประกอบด้วย: ประเด็นสำคัญ (Key Takeaways), ภาพรวมเอกสาร (Overview), รายละเอียดเชิงลึก (Detailed Insights), และข้อแนะนำ (Recommendations)

### 1.2 Q&A Search Assistant (`q_and_a`)
* **วัตถุประสงค์**: ค้นหาข้อมูลเชิงลึกและตอบคำถามอ้างอิงตามเนื้อหาเอกสารจริง
* **พฤติกรรมหลัก**:
  * ค้นหาข้อเท็จจริงในไฟล์บริบทที่เลือกมาตอบผู้ใช้โดยตรง
  * สามารถอ้างอิงแหล่งที่มาหรือข้อความบางส่วนจากในเอกสารได้อย่างแม่นยำ (Quotes & Citations)
  * มีระบบแจ้งเตือนกรณีที่ไม่มีการเลือกไฟล์บริบท เพื่อแนะนำให้ผู้ใช้เลือกไฟล์ก่อน

### 1.3 Data & Table Analyst (`analyst`)
* **วัตถุประสงค์**: วิเคราะห์ข้อมูลเชิงสถิติจากไฟล์ตาราง เช่น CSV หรือ Excel
* **พฤติกรรมหลัก**:
  * ค้นหาและคำนวณหาแนวโน้ม (Trends), อัตราการเติบโต (Growth Rate), หรือค่าเฉลี่ย
  * รายงานจำนวนแถวและข้อมูลที่สมบูรณ์แบบไม่สูญหาย
  * สามารถสร้างสูตรการคำนวณทางคณิตศาสตร์ให้ผู้ใช้เข้าใจขั้นตอนได้

### 1.4 Content Draft Creator (`draft_creator`)
* **วัตถุประสงค์**: ร่างเนื้อหาประเภทจดหมายอิเล็กทรอนิกส์ (Email), บันทึกข้อความ (Memo), หรือประกาศข่าวสาร
* **พฤติกรรมหลัก**:
  * นำรายละเอียดจากเอกสารอ้างอิงมาเขียนเรียบเรียงใหม่ตามรูปแบบที่กำหนด
  * รองรับการปรับเปลี่ยนน้ำเสียงและระดับความเป็นทางการ (Tone & Style Tuning) ให้เหมาะสมกับผู้รับสาร

### 1.5 Trino Data Explorer (`trino_agent`)
* **วัตถุประสงค์**: ค้นหาข้อมูลจากฐานข้อมูลของระบบ SharePoint โดยตรงด้วยการแปลงคำถามภาษาธรรมชาติเป็นคำสั่ง SQL
* **พฤติกรรมหลัก**:
  * เชื่อมโยงข้อมูลสองส่วนคือ: `document_audit_logs` และ `workspace_storage_stats`
  * สามารถรัน SQL Queries บนระบบของ Trino จริง หรือจำลองผ่านระบบ SQLite ภายในเครื่อง
  * ส่งออกผลลัพธ์คิวรีเป็นไฟล์ CSV เข้าสู่ระบบจัดการไฟล์เพื่อให้ผู้ใช้ดาวน์โหลดได้ทันที

---

## 2. โครงสร้างสเตตแกรฟของ Trino Agent (LangGraph Workflow)

**Trino Agent** ไม่ใช่เพียงแค่ LLM ตัวเดียว แต่มีโครงสร้างเป็น Workflow บน **LangGraph** ที่ทำหน้าที่แยกย่อยเป็นขั้นตอนต่างๆ (Nodes) เพื่อความเสถียรและความปลอดภัยของข้อมูล:

### State Metadata (`AgentState`)
ใช้จัดเก็บสถานะระหว่างแต่ละ Node ในคิวรีไลฟ์ไซเคิล:
* `messages`: ลำดับบทสนทนาประวัติแชททั้งหมด
* `agent_type`: ประเภทเอเจนต์ที่กำลังทำงาน (`trino_agent`)
* `files`: เนื้อหาเอกสาร RAG ที่แนบมา (เช่น ข้อกำหนดการค้นหาหรือกฎนโยบายองค์กร)
* `generated_sql`: คำสั่ง SQL ที่สร้างขึ้นในแต่ละรอบ
* `query_results`: ผลลัพธ์ข้อมูลดิบที่ได้จากฐานข้อมูล (Columns, Rows, Status)
* `saved_file_name`: ชื่อไฟล์ CSV ที่ได้รับการบันทึกลงระบบหลังจากคิวรีสำเร็จ
* `analysis_report`: คำวิเคราะห์สรุปผลข้อมูลโดย AI

### ขั้นตอนการทำงานทีละ Node:

```
[START] ──> text2sql Node ──> validate Node ──> execute Node ──> save_file Node ──> analysis Node ──> [END]
```

1. **`text2sql_node` (Text-to-SQL)**: 
   * ทำหน้าที่รับคำถามของผู้ใช้งาน ร่วมกับบริบทของเอกสาร SharePoint (เช่น หากเอกสารระบุว่าผู้ใช้คนใดมีหน้าที่อะไร)
   * ใช้ LLM ในการแปลงคำพูดให้เป็นคำสั่ง SQL ที่เหมาะสมกับ Trino
2. **`validate_sql_node` (SQL Validation & Guardrails)**:
   * **[CRITICAL]** ทำการสแกนคำสั่ง SQL เพื่อป้องกัน SQL Injection และบล็อกชุดคำสั่งอันตรายที่ไม่ใช่ `SELECT`
3. **`execute_query_node` (Execute Query)**:
   * รันคำสั่ง SQL ที่ผ่านการตรวจสอบแล้วบนเซิร์ฟเวอร์ Trino หากเชื่อมต่อไม่ได้จะเลือกทำผ่าน Mock SQLite อัตโนมัติ
4. **`save_sharepoint_node` (Save to SharePoint)**:
   * แปลงผลลัพธ์ของคิวรีให้อยู่ในรูปไฟล์ CSV และบันทึกลงระบบเก็บไฟล์ `backend/data/trino_export_<timestamp>.csv`
   * ไฟล์นี้จะปรากฏอยู่ในลิสต์ไฟล์เอกสาร SharePoint ทันที ทำให้ผู้ใช้งานสามารถพรีวิวหรือลบออกได้เหมือนเอกสารทั่วไป
5. **`analysis_node` (Analysis & Presentation)**:
   * จัดรูปแบบผลลัพธ์ในตารางให้อยู่ในรูป Markdown Table ที่อ่านง่าย (จำกัดแสดงสูงสุด 10 แถวแรกเพื่อความรวดเร็ว)
   * ฟอร์แมตขนาดไฟล์ที่เป็นไบต์ (Bytes) ให้อยู่ในหน่วย MB หรือ GB อัตโนมัติ
   * ส่งข้อมูลดิบและ SQL ให้ LLM สรุปประเด็นหลักและแนวโน้มที่น่าสนใจให้ผู้ใช้อ่านเข้าใจง่าย

---

## 3. ระบบรักษาความปลอดภัยของคำสั่ง SQL (SQL Validation Guardrails)

เพื่อความมั่นคงปลอดภัยของข้อมูลองค์กร ระบบได้ตั้งกฎเหล็กในการคัดกรอง SQL (ใน [validate_sql_node](file:///c:/Users/Admin/Desktop/agenticSharepointPPE/backend/agents/graph.py#L214)) ดังนี้:

* **คำสั่งประเภท Read-Only เท่านั้น**: อนุญาตเฉพาะคำสั่งที่เริ่มต้นด้วยคำว่า `SELECT`
* **การบล็อกคำสั่งอันตราย (Blacklisted Keywords)**: บล็อกคำสั่งต่อไปนี้อย่างเด็ดขาดโดยไม่คำนึงถึงพิมพ์เล็กพิมพ์ใหญ่:
  * `DELETE`
  * `DROP`
  * `UPDATE`
  * `INSERT`
  * `ALTER`
  * `TRUNCATE`
  * `CREATE TABLE`
* **มาตรการโต้ตอบเมื่อตรวจพบภัยคุกคาม (Self-Correction Fallback)**:
  * หากตรวจพบคำสั่งที่มีคีย์เวิร์ดอันตราย ระบบจะไม่รันคำสั่งดังกล่าว และทำการเปลี่ยนคิวรีแบบอัตโนมัติให้เป็นคำสั่งที่ปลอดภัยทันที เช่น `SELECT * FROM document_audit_logs LIMIT 1`

---

## 4. การตั้งค่าระบบเชื่อมต่อ LLM (Configuration)

สามารถเลือกใช้งานและกำหนดคีย์เชื่อมโยงโมเดลได้ตามความเหมาะสมผ่านโฟลเดอร์ไฟล์คอนฟิก [backend/.env](file:///c:/Users/Admin/Desktop/agenticSharepointPPE/backend/.env) (หรือสร้างจาก [.env.example](file:///c:/Users/Admin/Desktop/agenticSharepointPPE/backend/.env.example)):

1. **Option 1: Custom OpenAI Gateway** (เช่น LocalAI, OpenRouter, LM Studio):
   ```env
   AI_API_BASE_URL=http://localhost:1234/v1
   AI_API_KEY=your-custom-gateway-api-key
   AI_MODEL_NAME=meta-llama-3-8b-instruct
   ```
2. **Option 2: Google Gemini API (แนะนำ)**:
   ```env
   GEMINI_API_KEY=AIzaSyYourGeminiApiKey
   ```
3. **Option 3: OpenAI (Official)**:
   ```env
   OPENAI_API_KEY=sk-proj-YourOpenAIApiKey
   ```
