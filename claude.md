# 🧠 **Ollama Orchestrator Project Design**
Core language : Typescript
---

## **🗺️ System Flow Diagram**

```mermaid
flowchart TD
  U[User / Client] -->|1. POST /api/ask| API[Orchestrator API]
  API -->|2. (opt) retrieve context| VectorDB[Vector DB / Cache]
  API -->|3. POST /ollama/generate| Ollama[Ollama (gpt-oss-20b)]
  Ollama -->|4a. plain answer| API
  Ollama -->|4b. tool-call JSON| API
  API -->|5. POST /mcp/tools/:tool/call| MCP[MCP Server (existing)]
  MCP -->|6. result JSON| API
  API -->|7. (option) feed result back to Ollama for finalization| Ollama
  Ollama -->|8. final response| API
  API -->|9. response to user| U
  API --> Logs[(Audit & Logs)]
  API --> Metrics[(Metrics / Tracing)]
```

---

## **⚙️ Step-by-Step Workflow**

### **1. รับคำสั่งจากผู้ใช้**

* Endpoint: `POST /api/ask`
  รับ JSON เช่น

  ```json
  { "user_id": "u1", "session_id": "s1", "prompt": "ค้นข้อมูลลูกค้า", "options": {...} }
  ```
* ทำ validation: auth, schema, size limit, rate-limit

---

### **2. (Optional) เติม Context / Memory**

* Orchestrator ดึง context จาก VectorDB หรือ cache (RAG)
* รวม context เข้ากับ prompt ก่อนส่งให้ Ollama

---

### **3. เรียก Ollama เพื่อให้โมเดล “วางแผน/ตอบ”**

* ส่ง prompt ที่บังคับให้ output เป็น JSON:

  ```text
  SYSTEM: You are an agent. Output MUST be valid JSON.
  USER: {user_prompt}
  RULES:
   - If you need to call a tool, return {"tool_call": {...}}
   - If you can answer directly, return {"answer":"..."}
  ```
* ตั้งค่า timeout, tokens, temperature ตาม policy

---

### **4. Parse Ollama Output**

* ถ้า `{ "answer": ... }` → ส่งตอบผู้ใช้
* ถ้า `{ "tool_call": ... }` → ตรวจ schema, allowlist แล้วส่งต่อ MCP

---

### **5. เรียก MCP Server**

* `POST /mcp/tools/<tool_name>/call`
* ตรวจสอบ args, ทำ rate-limit, และเก็บ audit log
* รอผลจาก MCP (timeout / retry / backoff)

---

### **6. ส่งผล MCP กลับไป Ollama (optional)**

* ส่ง context: `<tool result>` ให้ Ollama ประมวลผลต่อ
* Ollama จะสรุปผลให้ผู้ใช้ (เช่น วิเคราะห์, แปล, หรือสรุปข้อมูล)

---

### **7. Return Final Response**

* Response structure:

  ```json
  {
    "request_id": "uuid",
    "status": "completed",
    "result": {
      "answer": "ข้อความตอบกลับ",
      "tool_result": {...}
    },
    "meta": { "timestamps": {...} }
  }
  ```

---

## **🛡️ Validation & Safety Rules**

| หมวด                    | รายละเอียด                                           |
| ----------------------- | ---------------------------------------------------- |
| **Allowlist tools**     | ใช้เฉพาะ tool ที่อยู่ใน allowlist เท่านั้น           |
| **Arg schema**          | Validate ตาม JSON Schema                             |
| **Injection guard**     | ป้องกัน prompt / arg injection                       |
| **Rate-limit**          | จำกัดจำนวน tool call ต่อผู้ใช้                       |
| **Human approval**      | Tool ที่เขียน/ลบข้อมูลต้องมี `require_approval=true` |
| **Prompt sanitization** | escape user input ก่อนส่งเข้า model                  |

---

## **🚨 Error Handling**

| กรณี              | การจัดการ                                                         |
| ----------------- | ----------------------------------------------------------------- |
| Ollama timeout    | retry 1 ครั้ง → ถ้ายัง error คืน 504                              |
| MCP timeout       | mark tool result = error                                          |
| Invalid JSON      | พยายาม parse JSON → ถ้า fail เรียก Ollama ซ้ำให้คืน JSON เท่านั้น |
| Unexpected output | ติด tag request_id เพื่อ trace ทุกขั้นตอน                         |

---

## **📊 Observability / Audit / Metrics**

* เก็บ log: `request_id, user_id, prompt, llm_output, tool_calls, mcp_responses`
* Propagate `x-request-id` ทุก call
* Metrics: latency, error rate, % tool-call
* Alert ถ้า latency สูงหรือ error rate เกิน threshold

---

## **🧱 API Contract**

### `POST /api/ask`

**Request:**

```json
{
  "user_id": "string",
  "session_id": "string",
  "prompt": "string",
  "options": {
    "use_context": true,
    "max_tokens": 512,
    "allow_tool_calls": true
  }
}
```

**Response:**

```json
{
  "request_id": "uuid",
  "status": "completed",
  "result": {
    "answer": "string",
    "tool_call": {"name":"tool","args":{}},
    "tool_result": {}
  }
}
```

---

### `POST /internal/mcp/proxy`

**Request:**

```json
{
  "request_id":"uuid",
  "tool":"tool_name",
  "args":{},
  "user_id":"string",
  "session_id":"string"
}
```

**Response:**

```json
{
  "success": true,
  "result": {},
  "mcp_raw": {}
}
```

---

## **🧩 Example Sequence**

```
User → /api/ask "สรุปข้อมูลลูกค้า id=123"
↓
Orchestrator → Ollama
↓
Ollama → {"tool_call":{"name":"get_customer_profile","args":{"customer_id":123}}}
↓
Orchestrator → MCP /tools/get_customer_profile/call
↓
MCP → {"name":"John","spend":10000,"tier":"Gold"}
↓
Orchestrator → Ollama → Final summary
↓
User ← "ลูกค้า John เป็นลูกค้าระดับ Gold ใช้จ่ายรวม 10,000 บาท"
```

---

## **🔒 Deployment & Infra Notes**

* Deploy เป็น Docker container หลัง load balancer
* HTTPS + mutual TLS สำหรับ internal MCP calls
* Secrets → Vault / KMS
* Add CI tests:

  * Normal response
  * tool_call flow
  * malformed JSON
  * MCP error

---

## **🧠 Minimal Prompt Template (Enforce JSON Output)**

**System:**

```
You are an assistant that MUST output JSON only.
Allowed keys: "answer", "tool_call".
If tool call is needed: {"tool_call":{"name":"...","args":{...}}}
If direct answer: {"answer":"..."}
```

**User Example:**

```
USER: Summarize customer 123. 
If missing data, call get_customer_profile with args {"customer_id":123}.
```

---

> **Summary:**
> โปรเจคนี้คือ “Orchestrator API” ที่อยู่ตรงกลางระหว่าง **User ↔ Ollama ↔ MCP**,
> มีหน้าที่ควบคุมการประมวลผล, ตรวจสอบความปลอดภัย, และทำให้ LLM สามารถ “เรียก tool” ได้อย่างปลอดภัย มีการเก็บ log, metrics และออกแบบให้รองรับทั้ง human approval และ structured output เต็มรูปแบบ
