import asyncio
import sys
from datetime import datetime, timedelta
from typing import Dict, Any

from backend import data_manager
from backend.mac_agent import MacAgentRunner, safe_print

class AutomationScheduler:
    def __init__(self):
        self.runner = MacAgentRunner()
        self._running = False
        self._task = None

    def start(self):
        if not self._running:
            self._running = True
            self._task = asyncio.create_task(self._loop())
            safe_print("[Scheduler] Automation background loop started.", file=sys.stderr)

    def stop(self):
        self._running = False
        if self._task:
            self._task.cancel()

    async def _loop(self):
        while self._running:
            try:
                await self.check_and_run_due_automations()
            except Exception as e:
                safe_print(f"[Scheduler] Error in check loop: {e}", file=sys.stderr)
            await asyncio.sleep(60) # Check every 60 seconds

    async def check_and_run_due_automations(self):
        automations = data_manager.load_automations()
        now = datetime.now()

        for auto in automations:
            if not auto.get("enabled"):
                continue

            last_run_str = auto.get("last_run")
            interval_hours = auto.get("interval_hours", 24)

            should_run = False
            if not last_run_str:
                should_run = True
            else:
                try:
                    last_run_dt = datetime.strptime(last_run_str, "%Y-%m-%d %H:%M:%S")
                    if now >= last_run_dt + timedelta(hours=interval_hours):
                        should_run = True
                except ValueError:
                    should_run = True

            if should_run:
                safe_print(f"[Scheduler] Triggering scheduled automation: {auto.get('title')}", file=sys.stderr)
                asyncio.create_task(self.execute_automation(auto))

    async def execute_automation(self, auto: Dict[str, Any]) -> str:
        auto_id = auto["id"]
        title = auto.get("title", "Automatización")
        prompt = auto.get("prompt", "")

        data_manager.update_automation_last_run(auto_id, "Ejecutando...")
        full_response = ""
        status = "Éxito"

        try:
            async for event in self.runner.run_prompt_stream(
                prompt=prompt,
                dangerously_skip_permissions=True,
                effort="high"
            ):
                if event.get("type") == "text":
                    full_response += event.get("delta", "")
                elif event.get("type") == "error":
                    status = "Error"
                    full_response += f"\n[Error]: {event.get('message')}"

            if not full_response:
                full_response = "Tarea completada sin salida de texto."

        except Exception as ex:
            status = "Error"
            full_response = f"Excepción durante la ejecución: {str(ex)}"

        data_manager.update_automation_last_run(auto_id, status)
        data_manager.add_automation_log(auto_id, title, full_response, status)
        safe_print(f"[Scheduler] Finished automation {title} with status {status}", file=sys.stderr)
        return full_response

scheduler = AutomationScheduler()
