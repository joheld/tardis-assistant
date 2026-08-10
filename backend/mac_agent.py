import asyncio
import json
import os
import sys
import shutil
from typing import AsyncGenerator, Dict, Any, Optional

def safe_print(*args, **kwargs):
    try:
        print(*args, **kwargs)
    except (BrokenPipeError, OSError):
        pass

def find_agy_binary() -> str:
    """Locates the agy binary on the system."""
    custom_path = os.path.expanduser("~/.local/bin/agy")
    if os.path.exists(custom_path) and os.access(custom_path, os.X_OK):
        return custom_path
    which_path = shutil.which("agy")
    if which_path:
        return which_path
    raise FileNotFoundError("No se encontró el ejecutable 'agy'. Asegúrate de que antigravity CLI esté instalado.")

class MacAgentRunner:
    def __init__(self, agy_path: Optional[str] = None):
        self.agy_path = agy_path or find_agy_binary()
        self.active_processes: Dict[str, asyncio.subprocess.Process] = {}

    def abort_chat(self, conversation_id: Optional[str] = None) -> bool:
        """Aborts the active process for a given conversation_id or any active process."""
        aborted = False
        targets = []
        if conversation_id and conversation_id in self.active_processes:
            targets.append(self.active_processes[conversation_id])
        else:
            targets = list(self.active_processes.values())

        for proc in targets:
            if proc and proc.returncode is None:
                try:
                    proc.terminate()
                    aborted = True
                except Exception:
                    try:
                        proc.kill()
                        aborted = True
                    except Exception:
                        pass
        return aborted

    async def run_prompt_stream(
        self,
        prompt: str,
        cwd: str = os.path.expanduser("~"),
        conversation_id: Optional[str] = None,
        dangerously_skip_permissions: bool = True,
        mode: str = "accept-edits",
        effort: str = "high"
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """
        Executes agy CLI in print mode with stream-json output format,
        yielding real-time parsed events and 2s heartbeat pings during long commands.
        """
        cmd = [
            self.agy_path,
            "--output-format", "stream-json",
            "--mode", mode,
            "--effort", effort
        ]

        if dangerously_skip_permissions:
            cmd.append("--dangerously-skip-permissions")

        if conversation_id:
            cmd.extend(["--conversation", conversation_id])

        cmd.extend(["-p", prompt])

        safe_print(f"[MacAgentRunner] Executing: {' '.join(cmd)} in {cwd}", file=sys.stderr)

        env = dict(os.environ)
        env["PYTHONUNBUFFERED"] = "1"
        env["PAGER"] = "cat"

        process = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            stdin=asyncio.subprocess.DEVNULL,
            cwd=cwd,
            env=env
        )

        proc_key = conversation_id or "default"
        self.active_processes[proc_key] = process

        try:
            if not process.stdout:
                yield {"type": "error", "message": "No stdout stream from agy process"}
                return

            while True:
                try:
                    line_bytes = await asyncio.wait_for(process.stdout.readline(), timeout=2.0)
                    if not line_bytes:
                        break

                    line_str = line_bytes.decode('utf-8', errors='ignore').strip()
                    if not line_str:
                        continue

                    try:
                        data = json.loads(line_str)
                        event_type = data.get("event")

                        if event_type == "init":
                            conv_id = data.get("conversation_id")
                            yield {
                                "type": "init",
                                "conversation_id": conv_id,
                                "cwd": data.get("init", {}).get("cwd")
                            }

                        elif event_type == "step_update":
                            step = data.get("step_update", {})
                            stype = step.get("step_type")
                            text_delta = step.get("text_delta")

                            if text_delta:
                                yield {
                                    "type": "text",
                                    "delta": text_delta
                                }

                            if stype in ("tool", "tool_call"):
                                tool_name = step.get("tool_name")
                                tool_info = step.get("tool_info", {})
                                tool_args = tool_info.get("parameters") or step.get("tool_args")
                                yield {
                                    "type": "tool_call",
                                    "tool": tool_name,
                                    "args": tool_args,
                                    "status": step.get("state")
                                }

                        elif event_type == "result":
                            res = data.get("result", {})
                            yield {
                                "type": "done",
                                "status": res.get("status"),
                                "response": res.get("response"),
                                "conversation_id": res.get("conversation_id"),
                                "usage": res.get("usage")
                            }

                    except json.JSONDecodeError:
                        yield {"type": "log", "text": line_str}

                except asyncio.TimeoutError:
                    if process.returncode is None:
                        yield {"type": "ping"}
                    else:
                        break

            await process.wait()
            if process.returncode != 0 and process.returncode != -15:  # -15 is SIGTERM (abort)
                stderr_out = (await process.stderr.read()).decode('utf-8', errors='ignore') if process.stderr else ""
                if stderr_out.strip():
                    yield {"type": "error", "message": f"Ejecución finalizada (código {process.returncode}): {stderr_out.strip()}"}
        finally:
            self.active_processes.pop(proc_key, None)
