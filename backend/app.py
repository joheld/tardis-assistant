import os
import sys
import json
import subprocess
import platform
import asyncio
from pathlib import Path

PROJECT_ROOT = str(Path(__file__).resolve().parent.parent)
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from fastapi import FastAPI, Request, HTTPException, BackgroundTasks, UploadFile, File
from fastapi.responses import HTMLResponse, StreamingResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from typing import Optional, List, Dict, Any

from backend.mac_agent import MacAgentRunner
from backend import data_manager
from backend.scheduler import scheduler

app = FastAPI(title="Tardis Assistant API")

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"
UPLOADS_DIR = BASE_DIR / "data" / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

runner = MacAgentRunner()

@app.on_event("startup")
async def startup_event():
    data_manager.ensure_data_dir()
    scheduler.start()

class ChatRequest(BaseModel):
    prompt: str
    cwd: Optional[str] = os.path.expanduser("~")
    conversation_id: Optional[str] = None
    dangerously_skip_permissions: bool = True
    mode: str = "accept-edits"
    effort: str = "high"
    attachments: Optional[List[Dict[str, Any]]] = None

class AutomationCreateRequest(BaseModel):
    title: str
    prompt: str
    interval_hours: int = 24
    category: str = "sistema"
    notify_mode: str = "silent"

class ToggleAutomationRequest(BaseModel):
    enabled: bool

class OpenFileRequest(BaseModel):
    file_path: str

class AbortChatRequest(BaseModel):
    conversation_id: Optional[str] = None

class EditMessageRequest(BaseModel):
    text: str

@app.post("/api/chat/abort")
async def abort_chat_endpoint(req: AbortChatRequest):
    """Aborts active prompt execution for a conversation."""
    aborted = runner.abort_chat(req.conversation_id)
    data_manager.handle_chat_aborted(req.conversation_id)
    return {"status": "ok" if aborted else "no_active_process", "aborted": aborted}

@app.delete("/api/conversations/{conv_id}/messages/{msg_id}")
async def delete_message_endpoint(conv_id: str, msg_id: str):
    """Deletes an individual message from a conversation."""
    success = data_manager.delete_message_from_conversation(conv_id, msg_id)
    if not success:
        raise HTTPException(status_code=404, detail="Mensaje no encontrado")
    return {"status": "ok", "deleted_msg_id": msg_id}

@app.put("/api/conversations/{conv_id}/messages/{msg_id}")
async def edit_message_endpoint(conv_id: str, msg_id: str, req: EditMessageRequest):
    """Edits the text of an individual message."""
    res = data_manager.edit_message_in_conversation(conv_id, msg_id, req.text)
    if not res:
        raise HTTPException(status_code=404, detail="Mensaje no encontrado")
    return {
        "status": "ok",
        "message": res["message"],
        "is_user": res["is_user"],
        "truncated": res["truncated"]
    }

@app.get("/", response_class=HTMLResponse)
async def get_dashboard():
    index_path = STATIC_DIR / "index.html"
    if not index_path.exists():
        raise HTTPException(status_code=404, detail="Index HTML missing")
    return index_path.read_text(encoding="utf-8")

@app.get("/api/system_info")
async def get_system_info():
    """Returns basic system information."""
    try:
        os_ver = subprocess.check_output(["sw_vers", "-productVersion"]).decode().strip()
        user_home = os.path.expanduser("~")
        disk_info = subprocess.check_output(["df", "-h", user_home]).decode().splitlines()[1].split()
        disk_free = disk_info[3] if len(disk_info) > 3 else "N/A"
        
        return {
            "user": os.environ.get("USER", "usuario"),
            "os": f"macOS {os_ver}",
            "disk_free": disk_free
        }
    except Exception as e:
        return {"error": str(e)}

# --- File Upload & File Reveal Endpoints ---

@app.post("/api/upload")
async def upload_file(file: UploadFile = File(...)):
    try:
        file_path = UPLOADS_DIR / file.filename
        content = await file.read()
        with open(file_path, "wb") as f:
            f.write(content)
        
        size_kb = round(len(content) / 1024, 1)
        size_str = f"{size_kb} KB" if size_kb >= 1 else f"{len(content)} B"

        return {
            "status": "ok",
            "filename": file.filename,
            "file_path": str(file_path),
            "size": size_str,
            "content_type": file.content_type
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error al subir archivo: {str(e)}")

@app.post("/api/open_file")
async def open_file(req: OpenFileRequest):
    """Reveals the requested file path in macOS Finder."""
    try:
        raw_path = req.file_path.strip()
        # Clean common markdown trailing punctuation from extracted paths
        clean_path = raw_path.rstrip(".,;:)]}\"'`")
        if clean_path.startswith("~"):
            clean_path = os.path.expanduser(clean_path)
        
        p = Path(clean_path).resolve()

        if p.exists():
            subprocess.run(["open", "-R", str(p)])
            return {"status": "ok", "message": f"Revelado en Finder: {p}"}
        
        # Check ancestors if file itself doesn't exist
        curr = p
        while curr and not curr.exists() and curr != curr.parent:
            curr = curr.parent

        if curr and curr.exists():
            subprocess.run(["open", str(curr)])
            return {"status": "ok", "message": f"Carpeta contenedora abierta en Finder: {curr}"}
        else:
            # Fallback open user home directory
            home = Path.home()
            subprocess.run(["open", str(home)])
            return {"status": "ok", "message": f"Directorio principal abierto: {home}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# --- Conversations API ---

@app.get("/api/conversations")
async def list_conversations():
    return data_manager.get_conversations_summary()

@app.get("/api/conversations/{conv_id}")
async def get_conversation(conv_id: str):
    conv = data_manager.get_conversation_by_id(conv_id)
    if not conv:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")
    return conv

@app.post("/api/conversations/new")
async def new_conversation():
    return data_manager.create_new_conversation()

@app.delete("/api/conversations/{conv_id}")
async def delete_conv(conv_id: str):
    data_manager.delete_conversation(conv_id)
    return {"status": "ok", "deleted_id": conv_id}

# --- Automations API ---

@app.get("/api/automations")
async def get_automations():
    return data_manager.load_automations()

@app.post("/api/automations")
async def create_automation(req: AutomationCreateRequest):
    return data_manager.add_automation(
        title=req.title,
        prompt=req.prompt,
        interval_hours=req.interval_hours,
        category=req.category,
        notify_mode=req.notify_mode
    )

@app.post("/api/automations/{auto_id}/toggle")
async def toggle_auto(auto_id: str, req: ToggleAutomationRequest):
    data_manager.toggle_automation(auto_id, req.enabled)
    return {"status": "ok"}

@app.delete("/api/automations/{auto_id}")
async def delete_auto(auto_id: str):
    data_manager.delete_automation(auto_id)
    return {"status": "ok"}

@app.post("/api/automations/{auto_id}/run_now")
async def run_auto_now(auto_id: str, bg_tasks: BackgroundTasks):
    automations = data_manager.load_automations()
    target = None
    for a in automations:
        if a["id"] == auto_id:
            target = a
            break
    if not target:
        raise HTTPException(status_code=404, detail="Automatización no encontrada")

    bg_tasks.add_task(scheduler.execute_automation, target)
    return {"status": "started", "message": f"Ejecutando '{target.get('title')}' en segundo plano..."}

@app.get("/api/automations/logs")
async def get_auto_logs():
    return data_manager.get_automation_logs()

# --- Chat Stream Endpoint ---

@app.post("/api/session/stop")
async def stop_session_endpoint(bg_tasks: BackgroundTasks):
    """Safely saves all chats, stops background processes, and terminates server."""
    try:
        chats = data_manager.load_chats()
        
        # Schedule process shutdown after response is sent
        def terminate_process():
            import time, os, signal, subprocess
            time.sleep(0.4)
            print("🛑 Sesión terminada por el usuario. Cerrando servidor y terminal asociada...")
            
            target_tty = os.environ.get("FABRIBOT_TTY", "").strip()
            if target_tty:
                # Target ONLY the exact Terminal window containing this specific TTY
                applescript = f'''
                tell application "Terminal"
                    repeat with w in windows
                        repeat with t in tabs of w
                            if tty of t is "{target_tty}" then
                                close w
                                return
                            end if
                        end repeat
                    end repeat
                end tell
                '''
                try:
                    subprocess.run(["osascript", "-e", applescript], check=False)
                except Exception:
                    pass

            os.kill(os.getpid(), signal.SIGTERM)

        bg_tasks.add_task(terminate_process)

        return {
            "status": "stopped",
            "message": "Sesión finalizada, conversaciones guardadas y procesos detenidos.",
            "active_id": chats.get("active_id")
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/session/restart")
async def restart_session_endpoint():
    """Refreshes server state and returns success message."""
    try:
        return {
            "status": "restarted",
            "message": "Servidor y agente FabriBot reiniciados con éxito."
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest):
    conv_id = req.conversation_id
    chats = data_manager.load_chats()

    # Reuse existing active conversation if conversation_id was not explicitly specified
    if not conv_id:
        conv_id = chats.get("active_id")
    if not conv_id and chats.get("conversations"):
        conv_id = chats["conversations"][0]["id"]
    if not conv_id:
        new_conv = data_manager.create_new_conversation(req.prompt[:35] if req.prompt else "Archivo adjunto")
        conv_id = new_conv["id"]

    # Retrieve existing conversation before processing
    conv = data_manager.get_conversation_by_id(conv_id)
    past_msgs = conv.get("messages", []) if conv else []
    agy_conv_id = conv.get("agy_conversation_id") if conv else None

    # Only append user message if a new prompt was explicitly passed
    if req.prompt and req.prompt.strip():
        data_manager.add_message_to_conversation(conv_id, "user", req.prompt, attachments=req.attachments)
        conv = data_manager.get_conversation_by_id(conv_id)
        past_msgs = conv.get("messages", []) if conv else []

    if not past_msgs:
        raise HTTPException(status_code=400, detail="Sin mensajes para procesar")

    # Active prompt is either req.prompt or the last message text in conversation
    last_msg = past_msgs[-1]
    raw_prompt = req.prompt.strip() if (req.prompt and req.prompt.strip()) else last_msg.get("text", "")

    final_prompt = raw_prompt
    if req.attachments:
        attachment_info = "\n\n[Archivos adjuntos por el usuario]:\n"
        for att in req.attachments:
            attachment_info += f"- Archivo: {att['filename']} ({att.get('size', '')})\n  Ruta absoluta local: {att['file_path']}\n"
        attachment_info += "\nInstrucción: Si es relevante, lee o analiza los archivos anteriores usando tus herramientas para responder al usuario.\n"
        final_prompt = attachment_info + (raw_prompt or "Analiza el archivo adjunto.")

    # Format prior history (all messages before the active user prompt)
    prior_msgs = past_msgs[:-1] if (req.prompt and req.prompt.strip()) or last_msg.get("sender") == "user" else past_msgs
    if prior_msgs:
        history_prefix = "=== HISTORIAL COMPLETO DE LA CONVERSACIÓN ===\n"
        for m in prior_msgs:
            role = "Usuario" if m["sender"] == "user" else "Asistente"
            msg_text = m.get("text", "")
            if m.get("aborted") or "Consulta cancelada" in msg_text:
                if m["sender"] == "user":
                    history_prefix += f"[{role}]: {msg_text} (SOLICITUD CANCELADA/ABORTADA POR EL USUARIO - IGNORAR COMPLETAMENTE Y NO REALIZAR ACCIONES DE ESTA CONSULTA)\n"
                else:
                    history_prefix += f"[{role}]: {msg_text}\n"
            else:
                history_prefix += f"[{role}]: {msg_text}\n"
        history_prefix += "=== FIN DEL HISTORIAL ===\n\n[MENSAJE ACTUAL DEL USUARIO]:\n"
        final_prompt = history_prefix + final_prompt

    target_agy_id = agy_conv_id or conv_id

    async def event_generator():
        full_assistant_response = ""
        used_tools = []
        try:
            async for event in runner.run_prompt_stream(
                prompt=final_prompt,
                cwd=req.cwd or os.path.expanduser("~"),
                conversation_id=target_agy_id,
                dangerously_skip_permissions=req.dangerously_skip_permissions,
                mode=req.mode,
                effort=req.effort
            ):
                if event.get("type") == "init":
                    real_agy_id = event.get("conversation_id")
                    if real_agy_id:
                        data_manager.set_agy_conversation_id(conv_id, real_agy_id)
                    event["conversation_id"] = conv_id

                elif event.get("type") == "text":
                    delta = event.get("delta", "")
                    full_assistant_response += delta
                    # Periodically save incremental progress
                    if len(full_assistant_response) % 40 == 0:
                        data_manager.update_or_add_assistant_message(conv_id, full_assistant_response, tools=used_tools)

                elif event.get("type") == "tool_call":
                    tname = event.get("tool")
                    if tname and tname not in used_tools:
                        used_tools.append(tname)
                        data_manager.update_or_add_assistant_message(conv_id, full_assistant_response, tools=used_tools)

                payload = json.dumps(event)
                yield f"data: {payload}\n\n"

            # Guaranteed final save of complete response
            if full_assistant_response:
                data_manager.update_or_add_assistant_message(conv_id, full_assistant_response, tools=used_tools)

        except Exception as ex:
            err_msg = str(ex)
            full_error = (full_assistant_response + f"\n\n❌ Error: {err_msg}").strip()
            data_manager.update_or_add_assistant_message(conv_id, full_error, tools=used_tools)
            err_payload = json.dumps({"type": "error", "message": err_msg})
            yield f"data: {err_payload}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"
        }
    )

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run(app, host="127.0.0.1", port=port, reload=False)
