import sys
import os
import time
import urllib.request
import subprocess
import webview

PROJECT_DIR = os.path.dirname(os.path.abspath(__file__))
if PROJECT_DIR not in sys.path:
    sys.path.insert(0, PROJECT_DIR)

DEFAULT_PORT = 8000
APP_TITLE = "Tardis Assistant"

def is_server_running(port: int) -> bool:
    try:
        url = f"http://127.0.0.1:{port}/api/system_info"
        req = urllib.request.Request(url, headers={'User-Agent': 'FabriBot-Desktop'})
        with urllib.request.urlopen(req, timeout=1.5) as response:
            return response.status == 200
    except Exception:
        return False

def ensure_backend_server(port: int):
    if not is_server_running(port):
        app_path = os.path.join(PROJECT_DIR, "backend", "app.py")
        env = os.environ.copy()
        env["PORT"] = str(port)
        env["PYTHONPATH"] = PROJECT_DIR
        
        # Launch backend/app.py
        subprocess.Popen([sys.executable, app_path], cwd=PROJECT_DIR, env=env)
        
        attempts = 0
        while attempts < 40:
            if is_server_running(port):
                break
            time.sleep(0.25)
            attempts += 1

def main():
    port = DEFAULT_PORT
    if len(sys.argv) > 1 and sys.argv[1].isdigit():
        port = int(sys.argv[1])
    elif "PORT" in os.environ and os.environ["PORT"].isdigit():
        port = int(os.environ["PORT"])

    ensure_backend_server(port)
    url = f"http://127.0.0.1:{port}"

    # Create native macOS WKWebView window
    window = webview.create_window(
        title=f"{APP_TITLE} — Desktop App",
        url=url,
        width=1220,
        height=840,
        min_size=(420, 600),
        resizable=True,
        text_select=True,
        confirm_close=False
    )

    webview.start(debug=False)

if __name__ == "__main__":
    main()
