import os
import json
import uuid
import re
from datetime import datetime, timedelta
from pathlib import Path
from typing import List, Dict, Any, Optional

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
CHATS_FILE = DATA_DIR / "chats.json"
AUTOMATIONS_FILE = DATA_DIR / "automations.json"
AUTOMATION_LOGS_FILE = DATA_DIR / "automation_logs.json"

def ensure_data_dir():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not CHATS_FILE.exists():
        CHATS_FILE.write_text(json.dumps({"active_id": None, "conversations": []}, indent=2), encoding="utf-8")
    if not AUTOMATIONS_FILE.exists():
        default_automations = [
            {
                "id": str(uuid.uuid4()),
                "title": "Reporte Diario de Disco",
                "prompt": "Revisa el espacio libre en disco y genera un reporte breve con carpetas pesadas.",
                "interval_hours": 24,
                "category": "sistema",
                "notify_mode": "silent",
                "enabled": False,
                "last_run": None,
                "last_status": "Sin ejecutar",
                "run_count": 0
            },
            {
                "id": str(uuid.uuid4()),
                "title": "Limpieza Semanal de Temporales",
                "prompt": "Revisa la carpeta ~/Downloads y lista archivos antiguos de más de 30 días.",
                "interval_hours": 168,
                "category": "archivos",
                "notify_mode": "silent",
                "enabled": False,
                "last_run": None,
                "last_status": "Sin ejecutar",
                "run_count": 0
            }
        ]
        AUTOMATIONS_FILE.write_text(json.dumps(default_automations, indent=2), encoding="utf-8")
    if not AUTOMATION_LOGS_FILE.exists():
        AUTOMATION_LOGS_FILE.write_text(json.dumps([], indent=2), encoding="utf-8")

def format_date_human(iso_str: Optional[str]) -> str:
    if not iso_str:
        return "Reciente"
    try:
        dt = datetime.fromisoformat(iso_str)
        now = datetime.now()
        if dt.date() == now.date():
            return f"Hoy, {dt.strftime('%H:%M')}"
        elif (now.date() - dt.date()).days == 1:
            return f"Ayer, {dt.strftime('%H:%M')}"
        else:
            months = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
            return f"{dt.day} {months[dt.month-1]}, {dt.strftime('%H:%M')}"
    except Exception:
        return "Reciente"

def extract_file_paths(text: str) -> List[str]:
    """Scans response text for file paths created or referenced."""
    pattern = r'(?:[\/\.][\w\.\-\_]+)+[\/\.][\w\.\-\_]+'
    matches = re.findall(pattern, text)
    valid_paths = []
    for m in matches:
        if len(m) > 4 and ('/Users/' in m or '/tmp/' in m or '/data/' in m or m.endswith(('.txt', '.json', '.py', '.md', '.csv', '.sh', '.log', '.png', '.jpg', '.pdf', '.doc', '.docx'))):
            if m not in valid_paths:
                valid_paths.append(m)
    return valid_paths

# --- Conversation Management ---

def load_chats() -> Dict[str, Any]:
    ensure_data_dir()
    try:
        return json.loads(CHATS_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {"active_id": None, "conversations": []}

def save_chats(data: Dict[str, Any]):
    ensure_data_dir()
    CHATS_FILE.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")

def get_conversations_summary() -> List[Dict[str, Any]]:
    chats = load_chats()
    summary = []
    for c in chats.get("conversations", []):
        msg_count = len(c.get("messages", []))
        icon_type = "chat"
        title_lower = c.get("title", "").lower()
        if "disco" in title_lower or "reporte" in title_lower:
            icon_type = "activity"
        elif "código" in title_lower or "script" in title_lower or "python" in title_lower:
            icon_type = "terminal"
        elif "buscar" in title_lower or "pdf" in title_lower or "downloads" in title_lower or "archivo" in title_lower:
            icon_type = "file"

        summary.append({
            "id": c["id"],
            "title": c.get("title", "Conversación"),
            "icon_type": icon_type,
            "created_at_raw": c.get("created_at"),
            "date_formatted": format_date_human(c.get("created_at")),
            "message_count": msg_count,
            "agy_conversation_id": c.get("agy_conversation_id")
        })
    return summary

def get_conversation_by_id(conv_id: str) -> Optional[Dict[str, Any]]:
    chats = load_chats()
    for c in chats.get("conversations", []):
        if c["id"] == conv_id:
            return c
    return None

def create_new_conversation(title: Optional[str] = None) -> Dict[str, Any]:
    chats = load_chats()
    conversations = chats.get("conversations", [])
    empty_convs = [c for c in conversations if len(c.get("messages", [])) == 0]
    
    if empty_convs:
        existing = empty_convs[0]
        if title:
            existing["title"] = title
        chats["active_id"] = existing["id"]
        save_chats(chats)
        return existing

    conv_id = f"conv-{uuid.uuid4().hex[:8]}"
    new_conv = {
        "id": conv_id,
        "title": title or "Nueva Conversación",
        "created_at": datetime.now().isoformat(),
        "messages": [],
        "agy_conversation_id": None
    }
    chats.setdefault("conversations", []).insert(0, new_conv)
    chats["active_id"] = conv_id
    save_chats(chats)
    return new_conv

def set_agy_conversation_id(conv_id: str, agy_conv_id: str):
    chats = load_chats()
    for c in chats.get("conversations", []):
        if c["id"] == conv_id:
            c["agy_conversation_id"] = agy_conv_id
            save_chats(chats)
            break

def add_message_to_conversation(conv_id: str, sender: str, text: str, tools: Optional[List[str]] = None, attachments: Optional[List[Dict[str, Any]]] = None):
    chats = load_chats()
    conv = None
    for c in chats.get("conversations", []):
        if c["id"] == conv_id:
            conv = c
            break

    if not conv:
        conv = {
            "id": conv_id,
            "title": text[:30] + "..." if len(text) > 30 else text,
            "created_at": datetime.now().isoformat(),
            "messages": []
        }
        chats.setdefault("conversations", []).insert(0, conv)

    if sender == "user" and (not conv.get("messages") or conv.get("title") == "Nueva Conversación"):
        clean_text = text.strip()
        conv["title"] = clean_text[:32] + ("..." if len(clean_text) > 32 else "")

    msg = {
        "id": f"msg-{uuid.uuid4().hex[:6]}",
        "sender": sender,
        "text": text,
        "timestamp": datetime.now().isoformat(),
    }
    if tools:
        msg["tools"] = tools
    if attachments:
        msg["attachments"] = attachments

    conv.setdefault("messages", []).append(msg)
    chats["active_id"] = conv_id
    save_chats(chats)

def update_or_add_assistant_message(conv_id: str, text: str, tools: Optional[List[str]] = None):
    chats = load_chats()
    for c in chats.get("conversations", []):
        if c["id"] == conv_id:
            msgs = c.setdefault("messages", [])
            if msgs and msgs[-1]["sender"] == "assistant":
                msgs[-1]["text"] = text
                if tools:
                    existing_tools = msgs[-1].get("tools", [])
                    for t in tools:
                        if t not in existing_tools:
                            existing_tools.append(t)
                    msgs[-1]["tools"] = existing_tools
            else:
                msg = {
                    "id": f"msg-{uuid.uuid4().hex[:6]}",
                    "sender": "assistant",
                    "text": text,
                    "timestamp": datetime.now().isoformat(),
                }
                if tools:
                    msg["tools"] = tools
                msgs.append(msg)
            save_chats(chats)
            break

def delete_conversation(conv_id: str):
    chats = load_chats()
    chats["conversations"] = [c for c in chats.get("conversations", []) if c["id"] != conv_id]
    if chats.get("active_id") == conv_id:
        chats["active_id"] = chats["conversations"][0]["id"] if chats["conversations"] else None
    save_chats(chats)

def handle_chat_aborted(conv_id: Optional[str] = None):
    chats = load_chats()
    target_id = conv_id or chats.get("active_id")
    if not target_id and chats.get("conversations"):
        target_id = chats["conversations"][0]["id"]
    if not target_id:
        return

    for c in chats.get("conversations", []):
        if c["id"] == target_id:
            c["agy_conversation_id"] = None  # Reset agy session so aborted subprocess memory is cleared
            msgs = c.setdefault("messages", [])
            if msgs:
                if msgs[-1]["sender"] == "user":
                    msgs[-1]["aborted"] = True
                    msg = {
                        "id": f"msg-{uuid.uuid4().hex[:6]}",
                        "sender": "assistant",
                        "text": "⏹ *Consulta cancelada por el usuario.*",
                        "timestamp": datetime.now().isoformat(),
                        "aborted": True
                    }
                    msgs.append(msg)
                elif msgs[-1]["sender"] == "assistant":
                    if "cancelada" not in msgs[-1].get("text", "").lower():
                        msgs[-1]["text"] = (msgs[-1].get("text", "") + "\n\n⏹ *Consulta cancelada por el usuario.*").strip()
                    msgs[-1]["aborted"] = True
                    if len(msgs) >= 2 and msgs[-2]["sender"] == "user":
                        msgs[-2]["aborted"] = True
            save_chats(chats)
            break

def delete_message_from_conversation(conv_id: str, msg_id: str) -> bool:
    chats = load_chats()
    for c in chats.get("conversations", []):
        if c["id"] == conv_id:
            msgs = c.get("messages", [])
            initial_count = len(msgs)
            c["messages"] = [m for m in msgs if m.get("id") != msg_id]
            if len(c["messages"]) < initial_count:
                c["agy_conversation_id"] = None  # Reset CLI cache state on edit/delete
                save_chats(chats)
                return True
    return False

def edit_message_in_conversation(conv_id: str, msg_id: str, new_text: str) -> Optional[Dict[str, Any]]:
    chats = load_chats()
    for c in chats.get("conversations", []):
        if c["id"] == conv_id:
            msgs = c.get("messages", [])
            for idx, m in enumerate(msgs):
                if m.get("id") == msg_id:
                    m["text"] = new_text
                    m.pop("aborted", None)  # Remove aborted flag if user edited it
                    c["agy_conversation_id"] = None  # Reset CLI cache state on edit
                    
                    is_user = (m.get("sender") == "user")
                    if is_user:
                        # Truncate all messages after this user prompt so response is re-generated fresh
                        c["messages"] = msgs[:idx + 1]
                    
                    save_chats(chats)
                    return {"message": m, "is_user": is_user, "truncated": is_user}
    return None

# --- Enhanced Automation Management ---

def load_automations() -> List[Dict[str, Any]]:
    ensure_data_dir()
    try:
        autos = json.loads(AUTOMATIONS_FILE.read_text(encoding="utf-8"))
        for a in autos:
            a.setdefault("category", "sistema")
            a.setdefault("notify_mode", "silent")
            a.setdefault("run_count", 0)
            
            if a.get("enabled") and a.get("last_run"):
                try:
                    last_dt = datetime.strptime(a["last_run"], "%Y-%m-%d %H:%M:%S")
                    next_dt = last_dt + timedelta(hours=a.get("interval_hours", 24))
                    a["next_run"] = format_date_human(next_dt.isoformat())
                except Exception:
                    a["next_run"] = "En breve"
            elif a.get("enabled"):
                a["next_run"] = "Pendiente"
            else:
                a["next_run"] = "Pausada"

        return autos
    except Exception:
        return []

def save_automations(automations: List[Dict[str, Any]]):
    ensure_data_dir()
    AUTOMATIONS_FILE.write_text(json.dumps(automations, indent=2, ensure_ascii=False), encoding="utf-8")

def add_automation(title: str, prompt: str, interval_hours: int, category: str = "sistema", notify_mode: str = "silent") -> Dict[str, Any]:
    autos = load_automations()
    new_auto = {
        "id": str(uuid.uuid4()),
        "title": title,
        "prompt": prompt,
        "interval_hours": max(1, interval_hours),
        "category": category,
        "notify_mode": notify_mode,
        "enabled": True,
        "last_run": None,
        "last_status": "Programada",
        "run_count": 0
    }
    autos.append(new_auto)
    save_automations(autos)
    return new_auto

def toggle_automation(auto_id: str, enabled: bool):
    autos = load_automations()
    for a in autos:
        if a["id"] == auto_id:
            a["enabled"] = enabled
            break
    save_automations(autos)

def delete_automation(auto_id: str):
    autos = load_automations()
    autos = [a for a in autos if a["id"] != auto_id]
    save_automations(autos)

def update_automation_last_run(auto_id: str, status: str):
    autos = load_automations()
    for a in autos:
        if a["id"] == auto_id:
            a["last_run"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            a["last_status"] = status
            if status == "Éxito":
                a["run_count"] = a.get("run_count", 0) + 1
            break
    save_automations(autos)

def add_automation_log(auto_id: str, auto_title: str, response: str, status: str):
    ensure_data_dir()
    logs = []
    try:
        logs = json.loads(AUTOMATION_LOGS_FILE.read_text(encoding="utf-8"))
    except Exception:
        logs = []

    files_created = extract_file_paths(response)

    logs.insert(0, {
        "id": str(uuid.uuid4()),
        "automation_id": auto_id,
        "automation_title": auto_title,
        "timestamp": datetime.now().strftime("%d %b, %H:%M:%S"),
        "response": response,
        "status": status,
        "files_created": files_created
    })
    logs = logs[:50]
    AUTOMATION_LOGS_FILE.write_text(json.dumps(logs, indent=2, ensure_ascii=False), encoding="utf-8")

def get_automation_logs() -> List[Dict[str, Any]]:
    ensure_data_dir()
    try:
        return json.loads(AUTOMATION_LOGS_FILE.read_text(encoding="utf-8"))
    except Exception:
        return []
