# 🚀 Tardis Assistant — Native macOS Local AI Agent

> **An ultra-lightweight, 100% private, native macOS AI Assistant & background automation runner powered by Antigravity CLI (`agy`), FastAPI, and WKWebView.**

<p align="center">
  <img src="static/app_icon.png" width="128" alt="Tardis Assistant Icon" />
</p>

---

## 💡 Overview

**Tardis Assistant** is a local-first desktop application for macOS. Unlike cloud-restricted chat apps, Tardis Assistant operates directly on your Mac. It can read and edit local files, execute terminal commands (`git`, `python`, `df`, `lsof`), run scheduled background automations (`scheduler.py`), and interact seamlessly with Finder.

Built with a custom **Doctor Who TARDIS Police Box Blue (`#003B6F`)** theme inspired by warm editorial UI design, it runs on macOS native **WKWebView** via `pywebview` with zero Electron RAM bloat.

> [!NOTE]
> **Privacy First:** 100% of your chat history, data, uploaded files, and scheduled tasks are stored locally on your Mac. No third-party SaaS cloud tracking.

---

## ✨ Features

- 🍏 **Native macOS App Bundle:** Built for Apple Silicon (M1/M2/M3) and Intel Macs with Retina icons.
- ⚡ **Zero-Bloat Performance:** Uses native WebKit (`pywebview`). Starts instantly and consumes minimal RAM compared to Electron apps.
- 🤖 **Agentic OS Control:** Executes terminal commands, manipulates local files, and interacts with system tools via Antigravity CLI (`agy`).
- ⏱️ **Background Automations (`scheduler.py`):** Program recurring autonomous tasks (e.g., daily disk health checks, folder monitoring, automated report generation) that run in the background.
- 📂 **Finder Integration:** Clickable file chips and links open files directly in macOS Finder (`revealInFinder`).
- ⏹️ **Interactive Abort Control:** Live streaming responses with a 1-click abort/cancel button.
- 🌙 **Dark & Light Mode:** Sleek Doctor Who TARDIS theme with instant theme switching.

---

## 🛠️ Architecture & Tech Stack

```mermaid
graph TD
    UI["Native Window (pywebview / WKWebView)"] <-->|REST API & SSE Streaming| Backend["FastAPI Local Server (http://127.0.0.1:8000)"]
    Backend <--> AgentRunner["MacAgentRunner (backend/mac_agent.py)"]
    AgentRunner <--> AGY["Antigravity CLI (agy engine)"]
    Backend <--> Scheduler["Background Scheduler (backend/scheduler.py)"]
    AGY <--> OS["macOS System & Local Filesystem"]
```

- **Backend:** Python 3.10+, FastAPI, Uvicorn, Asyncio.
- **Frontend:** Vanilla HTML5, CSS3, JavaScript (ES6+), Marked.js, Mermaid.js.
- **Desktop Container:** `pywebview` (macOS WKWebView wrapper).
- **Agent Engine:** Antigravity CLI (`agy`).

---

## 📋 System Requirements

- **macOS 10.13 (High Sierra) or higher** (Optimized for Apple Silicon M1/M2/M3 and Intel Macs).
- **Python 3.10+**
- **Antigravity CLI (`agy`)**: Installed locally at `~/.local/bin/agy` or available in your `$PATH`.

---

## 🚀 Quickstart & 1-Click Installation

### Option 1: 1-Click Automated Installer (Recommended)

1. Clone this repository:
   ```bash
   git clone https://github.com/your-username/tardis-assistant.git
   cd tardis-assistant
   ```

2. Double click **`Instalar_Tardis.command`** or run:
   ```bash
   ./Instalar_Tardis.command
   ```

3. The installer will automatically:
   - Create an isolated Python `venv`.
   - Install required dependencies (`fastapi`, `uvicorn`, `pywebview`, etc.).
   - Compile **`Tardis Assistant.app`** in your `~/Applications` folder.
   - Place a shortcut on your **Desktop**.

---

### Option 2: Manual Terminal Setup

1. Install Python dependencies:
   ```bash
   python3 -m venv venv
   source venv/bin/activate
   pip install -r requirements.txt
   ```

2. Launch the desktop app:
   ```bash
   python3 desktop_app.py
   ```

---

## 📄 Project Structure

```text
tardis-assistant/
├── backend/
│   ├── app.py              # FastAPI server & API endpoints
│   ├── mac_agent.py        # Subprocess runner for agy CLI with SSE streaming
│   ├── scheduler.py        # Background automation cron loop
│   └── data_manager.py     # JSON data persistence & conversation manager
├── static/
│   ├── index.html          # Web UI dashboard
│   ├── style.css           # TARDIS Blue theme & responsive design system
│   ├── app.js              # Frontend logic & event handling
│   └── app_icon.png        # Native Retina brand icon
├── desktop_app.py          # pywebview launcher script
├── build_desktop_apps.py   # macOS .app bundle generator
├── Instalar_Tardis.command # 1-Click macOS installer script
├── requirements.txt        # Python dependencies
├── AppIcon.icns            # Native macOS icon asset
└── LICENSE                 # MIT License
```

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome! Feel free to check the [issues page](https://github.com/your-username/tardis-assistant/issues).

---

## 📜 License

Distributed under the **MIT License**. See `LICENSE` for more information.
