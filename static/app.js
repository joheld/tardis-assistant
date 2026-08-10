let currentConversationId = null;
let isProcessing = false;
let pendingAttachments = [];
let cachedLogs = [];

// Universal SVG Pictograms (Terracotta Claude 4-Point Spark Emblem)
const SVG_ICONS = {
  chat: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  activity: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
  terminal: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>`,
  file: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
  user: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  bot: `<img src="/static/app_icon.png" class="bot-avatar-img" alt="Tardis" />`,
  trash: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
  sun: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`,
  moon: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
  paperclip: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>`
};

const CATEGORY_LABELS = {
  sistema: "⚡ Sistema",
  archivos: "📂 Archivos",
  reportes: "📊 Reportes",
  monitoreo: "🔍 Monitoreo"
};

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  initSidebarState();
  fetchSystemInfo();
  fetchConversations();
  fetchAutomations();
  fetchAutomationLogs();
  autoResizeTextarea();
  setupDragAndDrop();
  setupGlobalLinkInterceptor();
  setupSessionListeners();
});

// --- SIDEBAR TOGGLE & STATE PERSISTENCE ---

function initSidebarState() {
  const isCollapsed = localStorage.getItem("fabribot-sidebar-collapsed") === "true";
  const sidebar = document.getElementById("sidebar");
  if (!sidebar) return;

  if (window.innerWidth <= 1024 || isCollapsed) {
    sidebar.classList.add("collapsed");
  }
}

window.addEventListener("resize", () => {
  if (window.innerWidth <= 1024) {
    closeSidebarOnMobile();
  }
});

function toggleSidebar() {
  const sidebar = document.getElementById("sidebar");
  const backdrop = document.getElementById("sidebar-backdrop");
  if (!sidebar) return;

  const isCollapsed = sidebar.classList.toggle("collapsed");
  if (backdrop) {
    if (isCollapsed) {
      backdrop.classList.remove("active");
    } else {
      backdrop.classList.add("active");
    }
  }
  localStorage.setItem("fabribot-sidebar-collapsed", isCollapsed ? "true" : "false");
}

function closeSidebarOnMobile() {
  if (window.innerWidth <= 768) {
    const sidebar = document.getElementById("sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");
    if (sidebar && !sidebar.classList.contains("collapsed")) {
      sidebar.classList.add("collapsed");
      if (backdrop) backdrop.classList.remove("active");
      localStorage.setItem("fabribot-sidebar-collapsed", "true");
    }
  }
}

// --- GLOBAL LINK INTERCEPTOR & FILE PATH CHIP DETECTION ---

function setupGlobalLinkInterceptor() {
  document.addEventListener("click", (e) => {
    const link = e.target.closest("a");
    if (!link) return;

    const dataPath = link.getAttribute("data-path");
    const href = link.getAttribute("href");

    if (dataPath) {
      e.preventDefault();
      revealInFinder(dataPath);
      return;
    }

    if (!href || href === "#") return;

    if (href.startsWith("http://") || href.startsWith("https://")) {
      e.preventDefault();
      window.open(href, "_blank", "noopener,noreferrer");
    } else if (href.startsWith("file://") || href.startsWith("/") || href.startsWith("~")) {
      e.preventDefault();
      const filePath = href.replace(/^file:\/\//, "");
      revealInFinder(filePath);
    }
  });
}

// --- CUSTOM MARKED PARSER FOR CLEAN FILE CHIPS & VALID HTML ---

function createFileChipHtml(rawInput) {
  if (!rawInput) return "";
  let cleanPath = "";
  if (typeof rawInput === "string") {
    cleanPath = rawInput;
  } else if (typeof rawInput === "object") {
    cleanPath = rawInput.text || rawInput.raw || "";
  }
  
  cleanPath = cleanPath.trim();
  if (!cleanPath) return "";

  try {
    cleanPath = decodeURIComponent(cleanPath);
  } catch (e) {}
  
  cleanPath = cleanPath.replace(/^file:\/\//, "");
  const sanitizedPath = cleanPath.replace(/[.,;:)]+$/, "");
  const fileName = sanitizedPath.split("/").pop() || sanitizedPath;

  return `<a class="file-chip-link" href="#" data-path="${escapeHtml(sanitizedPath)}" title="${escapeHtml(sanitizedPath)}"><span class="chip-icon"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></span><span>${escapeHtml(fileName)}</span></a>`;
}

function renderFormattedMessage(rawText) {
  if (!rawText) return "";
  
  const customRenderer = new marked.Renderer();

  customRenderer.link = function(href, title, text) {
    const rawHref = (typeof href === "string" ? href : "") || "";
    if (rawHref.startsWith("file://") || rawHref.startsWith("/Users/") || rawHref.startsWith("~/")) {
      return createFileChipHtml(rawHref);
    }
    return marked.Renderer.prototype.link.call(this, href, title, text);
  };

  customRenderer.codespan = function(code) {
    let rawCode = "";
    if (typeof code === "string") {
      rawCode = code;
    } else if (code && typeof code === "object") {
      rawCode = code.text || code.raw || "";
    }

    if (rawCode.startsWith("file://") || rawCode.startsWith("/Users/") || rawCode.startsWith("~/")) {
      return createFileChipHtml(rawCode);
    }
    return marked.Renderer.prototype.codespan.call(this, code);
  };

  let html = marked.parse(rawText, { renderer: customRenderer });
  return html;
}

// --- THEME SWITCHER ---

function initTheme() {
  const savedTheme = localStorage.getItem("fabribot-theme") || "light";
  document.documentElement.setAttribute("data-theme", savedTheme);
  updateThemeIcon(savedTheme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("fabribot-theme", next);
  updateThemeIcon(next);
}

function updateThemeIcon(theme) {
  const iconEl = document.getElementById("theme-icon");
  if (iconEl) {
    iconEl.innerHTML = theme === "dark" ? SVG_ICONS.sun : SVG_ICONS.moon;
  }
}

function switchTab(tabName) {
  document.querySelectorAll(".nav-tab").forEach(btn => btn.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));

  if (tabName === "chat") {
    document.getElementById("tab-btn-chat").classList.add("active");
    document.getElementById("tab-chat-content").classList.add("active");
  } else {
    document.getElementById("tab-btn-auto").classList.add("active");
    document.getElementById("tab-auto-content").classList.add("active");
    fetchAutomations();
    fetchAutomationLogs();
  }
}

function autoResizeTextarea() {
  const textarea = document.getElementById("prompt-input");
  textarea.addEventListener("input", () => {
    textarea.style.height = "auto";
    textarea.style.height = Math.min(textarea.scrollHeight, 140) + "px";
  });
}

// --- FILE ATTACHMENT & DRAG AND DROP ---

function setupDragAndDrop() {
  const box = document.getElementById("input-box");
  if (!box) return;

  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    box.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
    }, false);
  });

  ['dragenter', 'dragover'].forEach(eventName => {
    box.addEventListener(eventName, () => box.style.borderColor = "var(--border-accent)", false);
  });

  ['dragleave', 'drop'].forEach(eventName => {
    box.addEventListener(eventName, () => box.style.borderColor = "var(--border-color)", false);
  });

  box.addEventListener('drop', (e) => {
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      uploadFiles(files);
    }
  });
}

async function handleFileSelect(event) {
  const files = event.target.files;
  if (files && files.length > 0) {
    await uploadFiles(files);
  }
  event.target.value = "";
}

async function uploadFiles(files) {
  for (const file of files) {
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData
      });
      if (!res.ok) throw new Error("Upload falló");
      const data = await res.json();
      pendingAttachments.push({
        filename: data.filename,
        file_path: data.file_path,
        size: data.size,
        type: data.content_type
      });
      renderAttachmentPreviews();
    } catch (err) {
      alert(`Error al subir ${file.name}: ${err.message}`);
    }
  }
}

function removeAttachment(index) {
  pendingAttachments.splice(index, 1);
  renderAttachmentPreviews();
}

function renderAttachmentPreviews() {
  const bar = document.getElementById("attachment-preview-bar");
  if (!bar) return;

  if (pendingAttachments.length === 0) {
    bar.style.display = "none";
    bar.innerHTML = "";
    return;
  }

  bar.style.display = "flex";
  bar.innerHTML = pendingAttachments.map((att, idx) => `
    <div class="file-chip">
      ${SVG_ICONS.paperclip}
      <span>${escapeHtml(att.filename)} (${att.size})</span>
      <button type="button" class="remove-file-btn" onclick="removeAttachment(${idx})">✕</button>
    </div>
  `).join("");
}

async function fetchSystemInfo() {
  try {
    const res = await fetch("/api/system_info");
    const data = await res.json();
    if (data.user) {
      document.getElementById("sys-disk").textContent = data.disk_free;
    }
  } catch (err) {
    console.error("Failed to load system info", err);
  }
}

// --- CONVERSATIONS & CHAT HISTORY ---

async function fetchConversations() {
  try {
    const res = await fetch("/api/conversations");
    const convs = await res.json();
    const container = document.getElementById("conversations-list");
    container.innerHTML = "";

    if (convs.length === 0) {
      container.innerHTML = `<div style="font-size: 0.75rem; color: var(--text-dim); text-align: center; padding: 0.5rem;">Sin conversaciones</div>`;
      return;
    }

    convs.forEach(c => {
      const item = document.createElement("div");
      item.className = `conv-item ${c.id === currentConversationId ? 'active' : ''}`;
      item.onclick = () => loadConversation(c.id);

      const iconSvg = SVG_ICONS[c.icon_type] || SVG_ICONS.chat;

      item.innerHTML = `
        <span class="conv-icon">${iconSvg}</span>
        <div class="conv-details">
          <span class="conv-title">${escapeHtml(c.title || 'Conversación')}</span>
          <span class="conv-date">${escapeHtml(c.date_formatted || 'Hoy')}</span>
        </div>
        <button class="conv-del-btn" onclick="deleteConversation('${c.id}', event)">${SVG_ICONS.trash}</button>
      `;
      container.appendChild(item);
    });

    if (!currentConversationId && convs.length > 0) {
      loadConversation(convs[0].id);
    }
  } catch (err) {
    console.error("Failed to fetch conversations", err);
  }
}

async function loadConversation(convId) {
  try {
    const res = await fetch(`/api/conversations/${convId}`);
    if (!res.ok) return;
    const conv = await res.json();

    currentConversationId = conv.id;
    document.getElementById("current-chat-title").textContent = conv.title || "FabriBot Assistant";

    const container = document.getElementById("messages-list");
    container.classList.remove("fade-slide-in");
    void container.offsetWidth;
    container.classList.add("fade-slide-in");
    container.innerHTML = "";

    if (!conv.messages || conv.messages.length === 0) {
      renderDefaultWelcome();
    } else {
      conv.messages.forEach(msg => {
        if (msg.sender === "user") {
          appendUserMessage(msg.text, msg.attachments, msg.id);
        } else {
          const bubble = createAssistantMessage(msg.id);
          bubble.innerHTML = renderFormattedMessage(msg.text || "");
          if (msg.tools && msg.tools.length > 0) {
            msg.tools.forEach(t => {
              const toolBadge = document.createElement("div");
              toolBadge.className = "tool-badge";
              toolBadge.innerHTML = `⚙️ <code>${escapeHtml(t)}</code>`;
              bubble.parentElement.appendChild(toolBadge);
            });
          }
        }
      });
    }

    fetchConversations();
    scrollToBottom();
    closeSidebarOnMobile();
  } catch (err) {
    console.error("Failed to load conversation", err);
  }
}

async function startNewChat() {
  const container = document.getElementById("messages-list");
  const welcome = document.getElementById("welcome-container");

  // If current active view is already an empty chat, do not create redundant sessions
  if (welcome || (container && container.children.length === 0)) {
    return;
  }

  try {
    const res = await fetch("/api/conversations/new", { method: "POST" });
    const newConv = await res.json();
    currentConversationId = newConv.id;
    document.getElementById("current-chat-title").textContent = newConv.title || "Nueva Conversación";
    
    container.classList.remove("fade-slide-in");
    void container.offsetWidth;
    container.classList.add("fade-slide-in");
    container.innerHTML = "";
    renderDefaultWelcome();
    
    await fetchConversations();
  } catch (err) {
    console.error("Failed to start new chat", err);
  }
}

async function deleteConversation(convId, event) {
  if (event) event.stopPropagation();
  if (!confirm("¿Eliminar esta conversación?")) return;
  try {
    const res = await fetch(`/api/conversations/${convId}`, { method: "DELETE" });
    if (!res.ok) throw new Error("No se pudo eliminar la conversación");

    if (currentConversationId === convId) {
      currentConversationId = null;
      document.getElementById("current-chat-title").textContent = "FabriBot Assistant";
      const container = document.getElementById("messages-list");
      container.innerHTML = "";
      renderDefaultWelcome();
    }
    await fetchConversations();
  } catch (err) {
    console.error("Failed to delete conversation", err);
    alert("No se pudo eliminar la conversación: " + err.message);
  }
}

function renderDefaultWelcome() {
  const container = document.getElementById("messages-list");
  container.innerHTML = `
    <div class="welcome-container" id="welcome-container">
      <div class="message assistant">
        <div class="avatar-orb">${SVG_ICONS.bot}</div>
        <div class="msg-bubble">
          <p>¡Hola! Soy **Tardis Assistant**.</p>
          <p style="color: var(--text-muted); font-size: 0.92rem; margin-top: 0.25rem;">Respondo preguntas, ejecuto comandos locales y cuido tu privacidad.</p>
        </div>
      </div>

      <div class="inspiration-panel">
        <div class="section-title">Sugerencias rápidas</div>
        <div class="inspiration-cards">
          <button class="inspiration-btn" onclick="runPrompt('Haz un diagnóstico rápido del espacio en disco y memoria')">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
            <span>"Haz un diagnóstico de espacio en disco y memoria"</span>
          </button>
          <button class="inspiration-btn" onclick="runPrompt('Inspecciona la carpeta ~/Downloads y muestra los archivos recientes')">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
            <span>"Inspecciona la carpeta Downloads y lista archivos recientes"</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

// --- AUTOMATIONS & INTERACTIVE LOG INSPECTOR ---

async function fetchAutomations() {
  try {
    const res = await fetch("/api/automations");
    const autos = await res.json();
    const container = document.getElementById("automations-list");
    container.innerHTML = "";

    if (autos.length === 0) {
      container.innerHTML = `<div style="font-size: 0.75rem; color: var(--text-dim); text-align: center; padding: 0.5rem;">Sin tareas programadas</div>`;
      return;
    }

    autos.forEach(a => {
      const card = document.createElement("div");
      card.className = "auto-card";
      const catLabel = CATEGORY_LABELS[a.category] || "⚡ Sistema";

      card.innerHTML = `
        <div class="auto-header">
          <span class="category-tag">${catLabel}</span>
          <input type="checkbox" ${a.enabled ? 'checked' : ''} onchange="toggleAutomation('${a.id}', this.checked)" title="Activar/Pausar" />
        </div>
        <div class="auto-title">${escapeHtml(a.title)}</div>
        <div class="auto-body">${escapeHtml(a.prompt)}</div>
        <div class="auto-footer">
          <span>Cada ${a.interval_hours}h · <em>Próxima: ${a.next_run || 'Pendiente'}</em> (${a.run_count || 0} ejecuciones)</span>
          <div style="display: flex; gap: 0.3rem;">
            <button class="btn-small" onclick="runAutomationNow('${a.id}')">▶ Ejecutar</button>
            <button class="btn-small" style="color: #ef4444;" onclick="deleteAutomation('${a.id}')">${SVG_ICONS.trash}</button>
          </div>
        </div>
      `;
      container.appendChild(card);
    });
  } catch (err) {
    console.error("Failed to load automations", err);
  }
}

async function fetchAutomationLogs() {
  try {
    const res = await fetch("/api/automations/logs");
    cachedLogs = await res.json();
    const container = document.getElementById("automation-logs-list");
    container.innerHTML = "";

    if (cachedLogs.length === 0) {
      container.innerHTML = `<div style="font-size: 0.73rem; color: var(--text-dim); padding: 0.3rem;">Sin registros</div>`;
      return;
    }

    cachedLogs.slice(0, 10).forEach(l => {
      const item = document.createElement("div");
      item.className = "log-item";
      item.onclick = () => openLogModal(l.id);

      const statusIcon = l.status === "Éxito" ? "✅" : "⚠️";
      const hasFiles = l.files_created && l.files_created.length > 0;
      const fileBadge = hasFiles ? `<small style="color: var(--accent-terracotta); margin-left: 4px;">📂 ${l.files_created.length} archivo(s)</small>` : "";

      item.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <strong>${escapeHtml(l.automation_title)}</strong>
          <small style="color:var(--text-dim);">${l.timestamp}</small>
        </div>
        <div style="color: var(--text-muted); margin-top: 3px; display:flex; align-items:center; justify-content:space-between;">
          <span>${statusIcon} ${escapeHtml(l.response.substring(0, 75))}${l.response.length > 75 ? '...' : ''}</span>
          ${fileBadge}
        </div>
      `;
      container.appendChild(item);
    });
  } catch (err) {
    console.error("Failed to load logs", err);
  }
}

function openLogModal(logId) {
  const log = cachedLogs.find(l => l.id === logId);
  if (!log) return;

  document.getElementById("log-modal-title").textContent = log.automation_title;
  document.getElementById("log-modal-time").textContent = log.timestamp;
  document.getElementById("log-modal-status").textContent = log.status === "Éxito" ? "✅ Éxito" : "⚠️ Error";
  document.getElementById("log-modal-output").innerHTML = renderFormattedMessage(log.response || "");

  const filesBox = document.getElementById("log-files-box");
  const filesList = document.getElementById("log-files-list");
  filesList.innerHTML = "";

  if (log.files_created && log.files_created.length > 0) {
    filesBox.style.display = "block";
    log.files_created.forEach(filePath => {
      const fileName = filePath.split("/").pop() || filePath;
      const item = document.createElement("div");
      item.className = "reveal-file-item";
      item.innerHTML = `
        <span style="font-family: var(--font-mono);">📄 ${escapeHtml(fileName)} <small style="color: var(--text-dim);">(${escapeHtml(filePath)})</small></span>
        <button class="reveal-file-btn" onclick="revealInFinder('${escapeHtml(filePath)}')">📁 Revelar en Finder</button>
      `;
      filesList.appendChild(item);
    });
  } else {
    filesBox.style.display = "none";
  }

  document.getElementById("log-modal-overlay").style.display = "flex";
}

function closeLogModal() {
  document.getElementById("log-modal-overlay").style.display = "none";
}

// --- TOAST NOTIFICATIONS & SESSION CONTROLS ---

function showToast(message, duration = 3000) {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = "toast-message";
  toast.innerHTML = message;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(10px)";
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

function openSessionModal() {
  const modal = document.getElementById("session-modal-overlay");
  if (modal) modal.style.display = "flex";
}

function closeSessionModal() {
  const modal = document.getElementById("session-modal-overlay");
  if (modal) modal.style.display = "none";
}

async function restartSession(event) {
  if (event && event.stopPropagation) event.stopPropagation();
  closeSessionModal();
  showToast("🔄 Reiniciando servidor y refrescando agente...");
  try {
    const res = await fetch("/api/session/restart", { method: "POST" });
    const data = await res.json();
    showToast("✅ " + (data.message || "Servidor reiniciado con éxito."));
    await fetchConversations();
    await fetchSystemInfo();
  } catch (err) {
    showToast("❌ Error al reiniciar: " + err.message);
  }
}

async function safeLogoutSession(event) {
  if (event && event.stopPropagation) event.stopPropagation();
  closeSessionModal();
  
  const overlay = document.getElementById("session-locked-overlay");
  if (overlay) overlay.style.display = "flex";

  try {
    await fetch("/api/session/stop", { method: "POST" });
  } catch (err) {
    console.error("Session stop error", err);
  }

  // Close browser tab & redirect to blank screen
  setTimeout(() => {
    try {
      window.close();
    } catch (e) {}
    setTimeout(() => {
      window.location.href = "about:blank";
    }, 300);
  }, 500);
}

function setupSessionListeners() {
  const btnSessionHeader = document.getElementById("btn-session-header");
  if (btnSessionHeader) {
    btnSessionHeader.addEventListener("click", (e) => {
      e.preventDefault();
      openSessionModal();
    });
  }

  const btnRestartSidebar = document.getElementById("btn-restart-sidebar");
  if (btnRestartSidebar) {
    btnRestartSidebar.addEventListener("click", (e) => {
      e.preventDefault();
      restartSession(e);
    });
  }

  const btnLogoutSidebar = document.getElementById("btn-logout-sidebar");
  if (btnLogoutSidebar) {
    btnLogoutSidebar.addEventListener("click", (e) => {
      e.preventDefault();
      safeLogoutSession(e);
    });
  }

  const btnRestartModal = document.getElementById("btn-restart-modal");
  if (btnRestartModal) {
    btnRestartModal.addEventListener("click", (e) => {
      e.preventDefault();
      restartSession(e);
    });
  }

  const btnLogoutModal = document.getElementById("btn-logout-modal");
  if (btnLogoutModal) {
    btnLogoutModal.addEventListener("click", (e) => {
      e.preventDefault();
      safeLogoutSession(e);
    });
  }
}

async function revealInFinder(filePath) {
  try {
    const res = await fetch("/api/open_file", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ file_path: filePath })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "No se pudo abrir el archivo");
  } catch (err) {
    alert(err.message);
  }
}

function setFreqPreset(hours) {
  document.querySelectorAll(".freq-pill").forEach(p => p.classList.remove("active"));
  event.target.classList.add("active");
  document.getElementById("auto-interval").value = hours;
}

function toggleAutomationForm() {
  const form = document.getElementById("auto-form");
  form.style.display = form.style.display === "none" ? "flex" : "none";
}

async function saveAutomation() {
  const title = document.getElementById("auto-title").value.trim();
  const prompt = document.getElementById("auto-prompt").value.trim();
  const interval = parseInt(document.getElementById("auto-interval").value) || 24;
  const category = document.getElementById("auto-category").value || "sistema";

  if (!title || !prompt) {
    alert("Por favor ingresa un nombre e instrucción para la tarea.");
    return;
  }

  try {
    await fetch("/api/automations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        prompt,
        interval_hours: interval,
        category,
        notify_mode: "silent"
      })
    });
    document.getElementById("auto-title").value = "";
    document.getElementById("auto-prompt").value = "";
    toggleAutomationForm();
    fetchAutomations();
  } catch (err) {
    console.error("Error saving automation", err);
  }
}

async function toggleAutomation(autoId, enabled) {
  try {
    await fetch(`/api/automations/${autoId}/toggle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled })
    });
    fetchAutomations();
  } catch (err) {
    console.error("Error toggling automation", err);
  }
}

async function runAutomationNow(autoId) {
  try {
    await fetch(`/api/automations/${autoId}/run_now`, { method: "POST" });
    setTimeout(() => {
      fetchAutomations();
      fetchAutomationLogs();
    }, 2500);
  } catch (err) {
    console.error("Error running automation", err);
  }
}

async function deleteAutomation(autoId) {
  if (!confirm("¿Eliminar esta tarea programada?")) return;
  try {
    await fetch(`/api/automations/${autoId}`, { method: "DELETE" });
    fetchAutomations();
  } catch (err) {
    console.error("Error deleting automation", err);
  }
}

// --- CHAT INTERACTION & RESTRAINED THINKING LOADER ---

async function abortCurrentChat() {
  try {
    showToast("⏹ Cancelando consulta activa...");
    await fetch("/api/chat/abort", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversation_id: currentConversationId })
    });
  } catch (err) {
    console.error("Error aborting chat", err);
  } finally {
    removeThinkingLoader();
    isProcessing = false;
    restoreSendButton();
    showToast("⏹ Consulta cancelada.");
  }
}

function setSendButtonToAbort() {
  const btn = document.getElementById("send-btn");
  if (!btn) return;
  btn.disabled = false;
  btn.classList.add("abort-mode");
  btn.title = "Cancelar / Abortar consulta activa";
  btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>`;
}

function restoreSendButton() {
  const btn = document.getElementById("send-btn");
  if (!btn) return;
  btn.disabled = false;
  btn.classList.remove("abort-mode");
  btn.title = "Enviar mensaje";
  btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`;
}

function handleKeyDown(event) {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    if (isProcessing) {
      abortCurrentChat();
    } else {
      document.getElementById("chat-form").requestSubmit();
    }
  }
}

function handleSubmit(event) {
  event.preventDefault();
  if (isProcessing) {
    abortCurrentChat();
    return;
  }
  const input = document.getElementById("prompt-input");
  const text = input.value.trim();
  if (!text && pendingAttachments.length === 0) return;

  input.value = "";
  input.style.height = "auto";
  runPrompt(text);
}

function appendUserMessage(text, attachments = null, msgId = null) {
  const container = document.getElementById("messages-list");
  const welcome = document.getElementById("welcome-container");
  if (welcome) welcome.remove();

  const msg = document.createElement("div");
  msg.className = "message user";
  if (msgId) msg.setAttribute("data-msg-id", msgId);

  let attachmentHtml = "";
  if (attachments && attachments.length > 0) {
    attachmentHtml = attachments.map(att => `
      <div class="attached-file-card">
        ${SVG_ICONS.paperclip}
        <span>${escapeHtml(att.filename)} (${att.size})</span>
      </div>
    `).join("");
  }

  const actionsHtml = msgId ? `
    <div class="msg-actions">
      <button class="msg-action-btn edit-btn" onclick="editMessageInline('${msgId}')" title="Editar mensaje">✏️</button>
      <button class="msg-action-btn del-btn" onclick="deleteMessageInline('${msgId}')" title="Eliminar mensaje">🗑️</button>
    </div>
  ` : '';

  msg.innerHTML = `
    <div class="avatar-orb">${SVG_ICONS.user}</div>
    <div class="msg-bubble">
      ${actionsHtml}
      <div class="msg-content">${escapeHtml(text || "Analiza los archivos adjuntos")}</div>
      ${attachmentHtml}
    </div>
  `;
  container.appendChild(msg);
  scrollToBottom();
}

let thinkingTimerInterval = null;
let thinkingStartTime = null;

function renderThinkingLoader() {
  removeThinkingLoader();
  thinkingStartTime = Date.now();

  const container = document.getElementById("messages-list");
  const loader = document.createElement("div");
  loader.className = "message assistant";
  loader.id = "thinking-loader";
  loader.innerHTML = `
    <div class="avatar-orb thinking">${SVG_ICONS.bot}</div>
    <div class="thinking-container">
      <div class="thinking-header">
        <div class="abstract-thinking-orb"></div>
        <span class="thinking-status-text" id="thinking-status-text">💡 Analizando consulta y preparando acciones...</span>
        <span class="thinking-timer" id="thinking-timer">0s</span>
      </div>
      <div class="thinking-detail-log" id="thinking-detail-log" style="display: none;"></div>
    </div>
  `;
  container.appendChild(loader);
  scrollToBottom();

  thinkingTimerInterval = setInterval(() => {
    const elapsedSec = Math.floor((Date.now() - thinkingStartTime) / 1000);
    const timerEl = document.getElementById("thinking-timer");
    if (timerEl) {
      timerEl.textContent = `${elapsedSec}s`;
    }
  }, 1000);
}

function updateThinkingStatus(statusHtml, detailText = null) {
  if (statusHtml !== null) {
    const statusEl = document.getElementById("thinking-status-text");
    if (statusEl) {
      statusEl.innerHTML = statusHtml;
    }
  }
  const detailEl = document.getElementById("thinking-detail-log");
  if (detailEl) {
    if (detailText) {
      detailEl.style.display = "block";
      detailEl.textContent = detailText;
    } else if (detailText === "") {
      detailEl.style.display = "none";
    }
  }
}

function getToolActionText(toolName, toolArgs) {
  const t = (toolName || "").toLowerCase();
  let detail = "";
  let label = "⚙️ Procesando...";

  if (toolArgs) {
    if (typeof toolArgs === "object") {
      detail = toolArgs.CommandLine || toolArgs.AbsolutePath || toolArgs.TargetFile || toolArgs.DirectoryPath || toolArgs.Query || toolArgs.Url || toolArgs.Prompt || toolArgs.ImageName || "";
    } else {
      detail = String(toolArgs);
    }
  }

  if (t === "run_command") {
    const cmd = detail.toLowerCase();
    if (cmd.includes("brew install")) {
      label = "📦 Instalando paquete en macOS con Homebrew...";
    } else if (cmd.includes("git ")) {
      label = "🌿 Ejecutando comando Git...";
    } else if (cmd.includes("python") || cmd.includes("pip")) {
      label = "🐍 Ejecutando script de Python...";
    } else if (cmd.includes("lsof") || cmd.includes("ps ") || cmd.includes("df ")) {
      label = "🔍 Diagnosticando estado del sistema...";
    } else if (cmd.includes("markitdown")) {
      label = "📄 Convirtiendo documento a Markdown local...";
    } else if (cmd.includes("graphify")) {
      label = "🕸️ Generando mapa de dependencias de código...";
    } else {
      label = "⚡ Ejecutando comando en terminal...";
    }
  } else if (t.includes("view_file") || t.includes("read_resource")) {
    const fileName = detail.split("/").pop() || detail;
    label = fileName ? `📄 Leyendo archivo: <code>${escapeHtml(fileName)}</code>` : "📄 Leyendo archivo local...";
  } else if (t.includes("replace_file_content") || t.includes("multi_replace_file_content") || t.includes("write_to_file")) {
    const fileName = detail.split("/").pop() || detail;
    label = fileName ? `✏️ Modificando archivo: <code>${escapeHtml(fileName)}</code>` : "✏️ Editando archivo...";
  } else if (t.includes("list_dir")) {
    const dirName = detail.split("/").pop() || detail;
    label = dirName ? `📁 Explorando carpeta: <code>${escapeHtml(dirName)}</code>` : "📁 Explorando directorio...";
  } else if (t.includes("grep_search")) {
    label = detail ? `🔍 Buscando patrón: "<code>${escapeHtml(detail)}</code>"` : "🔍 Buscando en código...";
  } else if (t.includes("search_web")) {
    label = detail ? `🌐 Buscando en la web: "<code>${escapeHtml(detail)}</code>"` : "🌐 Buscando en la web...";
  } else if (t.includes("read_url_content")) {
    label = "🌐 Leyendo contenido de sitio web...";
  } else if (t.includes("generate_image")) {
    label = "🎨 Generando imagen...";
  } else if (t.includes("sequentialthinking")) {
    label = "🧠 Analizando arquitectura y estrategia...";
  } else {
    label = `⚙️ Ejecutando ${escapeHtml(toolName)}...`;
  }

  if (detail.length > 60) {
    detail = detail.substring(0, 60) + "...";
  }

  return { label, detail };
}

function removeThinkingLoader() {
  if (thinkingTimerInterval) {
    clearInterval(thinkingTimerInterval);
    thinkingTimerInterval = null;
  }
  const loader = document.getElementById("thinking-loader");
  if (loader) {
    loader.remove();
  }
}

function createAssistantMessage(msgId = null) {
  const container = document.getElementById("messages-list");
  const msg = document.createElement("div");
  msg.className = "message assistant";
  if (msgId) msg.setAttribute("data-msg-id", msgId);
  
  const avatar = document.createElement("div");
  avatar.className = "avatar-orb";
  avatar.innerHTML = SVG_ICONS.bot;

  const bubble = document.createElement("div");
  bubble.className = "msg-bubble";

  const actionsHtml = msgId ? `
    <div class="msg-actions">
      <button class="msg-action-btn edit-btn" onclick="editMessageInline('${msgId}')" title="Editar respuesta">✏️</button>
      <button class="msg-action-btn del-btn" onclick="deleteMessageInline('${msgId}')" title="Eliminar mensaje">🗑️</button>
    </div>
  ` : '';

  bubble.innerHTML = `${actionsHtml}<div class="msg-content"></div>`;

  msg.appendChild(avatar);
  msg.appendChild(bubble);
  container.appendChild(msg);
  scrollToBottom();

  return bubble.querySelector(".msg-content");
}

async function runPrompt(promptText, isRetrigger = false) {
  if (isProcessing) return;
  isProcessing = true;
  setSendButtonToAbort();

  const currentAttachments = [...pendingAttachments];
  pendingAttachments = [];
  renderAttachmentPreviews();

  if (!isRetrigger) {
    const titleEl = document.getElementById("current-chat-title");
    if (titleEl.textContent === "FabriBot Assistant" || titleEl.textContent === "Nueva Conversación") {
      const displayTitle = promptText || (currentAttachments.length > 0 ? currentAttachments[0].filename : "Nuevo Chat");
      titleEl.textContent = displayTitle.length > 28 ? displayTitle.substring(0, 28) + "..." : displayTitle;
    }

    appendUserMessage(promptText, currentAttachments);
  }

  renderThinkingLoader();

  let bubble = null;
  let rawText = "";

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: promptText,
        conversation_id: currentConversationId,
        dangerously_skip_permissions: true,
        effort: "high",
        attachments: currentAttachments
      })
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    while (isProcessing) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n\n");
      buffer = lines.pop() || "";

      for (const block of lines) {
        if (!isProcessing) break;
        const line = block.trim();
        if (line.startsWith("data: ")) {
          const jsonStr = line.replace(/^data: /, "");
          try {
            const data = JSON.parse(jsonStr);
            
            if (!bubble && data.type === "text") {
              removeThinkingLoader();
              bubble = createAssistantMessage();
            }

            handleSSEEvent(data, bubble, (text) => { rawText = text; });
          } catch (e) {
            console.error("Error parsing event:", e, jsonStr);
          }
        }
      }
    }
  } catch (err) {
    removeThinkingLoader();
    if (!bubble) bubble = createAssistantMessage();
    bubble.innerHTML += `<div style="color: #ff453a; margin-top: 0.5rem;">❌ Error de conexión: ${escapeHtml(err.message)}</div>`;
  } finally {
    removeThinkingLoader();
    isProcessing = false;
    restoreSendButton();
    fetchConversations();
    scrollToBottom();
  }
}

function handleSSEEvent(data, bubble, textUpdater) {
  if (data.type === "init") {
    if (data.conversation_id) {
      currentConversationId = data.conversation_id;
    }
    updateThinkingStatus("⚡ Inicializando agente en macOS...");
  } else if (data.type === "ping") {
    const statusEl = document.getElementById("thinking-status-text");
    if (statusEl && (statusEl.textContent.includes("Pensando") || statusEl.textContent.includes("Analizando"))) {
      statusEl.innerHTML = "⚡ Ejecutando tarea en segundo plano...";
    }
  } else if (data.type === "text") {
    if (bubble) {
      let currentRaw = bubble.getAttribute("data-raw") || "";
      currentRaw += data.delta;
      bubble.setAttribute("data-raw", currentRaw);
      bubble.innerHTML = renderFormattedMessage(currentRaw);
      textUpdater(currentRaw);
      scrollToBottom();
    }
  } else if (data.type === "tool_call") {
    const toolInfo = getToolActionText(data.tool, data.args);
    updateThinkingStatus(toolInfo.label, toolInfo.detail);
    
    if (bubble) {
      const toolBadge = document.createElement("div");
      toolBadge.className = "tool-badge";
      toolBadge.innerHTML = `⚙️ <code>${escapeHtml(data.tool || 'ejecutando')}</code>`;
      bubble.appendChild(toolBadge);
      scrollToBottom();
    }
  } else if (data.type === "log") {
    if (data.text) {
      updateThinkingStatus(null, data.text.substring(0, 75));
    }
  } else if (data.type === "done") {
    if (data.conversation_id) {
      currentConversationId = data.conversation_id;
    }
  } else if (data.type === "error") {
    removeThinkingLoader();
    if (bubble) {
      const errDiv = document.createElement("div");
      errDiv.style.color = "#ff453a";
      errDiv.style.marginTop = "0.5rem";
      errDiv.innerHTML = `⚠️ ${escapeHtml(data.message)}`;
      bubble.appendChild(errDiv);
    } else {
      updateThinkingStatus(`⚠️ <span style="color: #ff453a;">Error: ${escapeHtml(data.message)}</span>`);
    }
  }
}

function scrollToBottom() {
  const container = document.getElementById("messages-list");
  container.scrollTop = container.scrollHeight;
}

function escapeHtml(str) {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

async function deleteMessageInline(msgId) {
  if (!currentConversationId || !msgId) return;
  if (!confirm("¿Eliminar este mensaje de la conversación?")) return;

  try {
    const res = await fetch(`/api/conversations/${currentConversationId}/messages/${msgId}`, {
      method: "DELETE"
    });
    if (!res.ok) throw new Error("No se pudo eliminar el mensaje");

    const msgEl = document.querySelector(`.message[data-msg-id="${msgId}"]`);
    if (msgEl) {
      msgEl.style.transition = "all 0.25s ease";
      msgEl.style.opacity = "0";
      msgEl.style.transform = "scale(0.95)";
      setTimeout(() => msgEl.remove(), 250);
    }
    showToast("🗑️ Mensaje eliminado.");
  } catch (err) {
    showToast("❌ Error al eliminar: " + err.message);
  }
}

function editMessageInline(msgId) {
  if (!msgId) return;
  const msgEl = document.querySelector(`.message[data-msg-id="${msgId}"]`);
  if (!msgEl) return;

  const contentEl = msgEl.querySelector(".msg-content");
  if (!contentEl) return;

  if (msgEl.querySelector(".edit-msg-textarea")) return;

  const originalText = contentEl.innerText || contentEl.textContent || "";
  const actionsEl = msgEl.querySelector(".msg-actions");
  if (actionsEl) actionsEl.style.display = "none";

  contentEl.style.display = "none";

  const editContainer = document.createElement("div");
  editContainer.className = "edit-msg-container";
  editContainer.innerHTML = `
    <textarea class="edit-msg-textarea">${escapeHtml(originalText)}</textarea>
    <div class="edit-msg-actions">
      <button class="btn-small save-edit-btn" onclick="saveEditedMessage('${msgId}')">Guardar</button>
      <button class="btn-small cancel-edit-btn" onclick="cancelEditMessage('${msgId}')">Cancelar</button>
    </div>
  `;

  contentEl.parentElement.appendChild(editContainer);
  const textarea = editContainer.querySelector(".edit-msg-textarea");
  textarea.focus();
  textarea.setSelectionRange(textarea.value.length, textarea.value.length);
}

function cancelEditMessage(msgId) {
  const msgEl = document.querySelector(`.message[data-msg-id="${msgId}"]`);
  if (!msgEl) return;

  const editContainer = msgEl.querySelector(".edit-msg-container");
  if (editContainer) editContainer.remove();

  const contentEl = msgEl.querySelector(".msg-content");
  if (contentEl) contentEl.style.display = "block";

  const actionsEl = msgEl.querySelector(".msg-actions");
  if (actionsEl) actionsEl.style.display = "flex";
}

async function saveEditedMessage(msgId) {
  const msgEl = document.querySelector(`.message[data-msg-id="${msgId}"]`);
  if (!msgEl) return;

  const textarea = msgEl.querySelector(".edit-msg-textarea");
  if (!textarea) return;

  const newText = textarea.value.trim();
  if (!newText) {
    alert("El mensaje no puede estar vacío.");
    return;
  }

  try {
    const res = await fetch(`/api/conversations/${currentConversationId}/messages/${msgId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: newText })
    });
    if (!res.ok) throw new Error("Error al guardar el mensaje");
    const resData = await res.json();

    const isUser = msgEl.classList.contains("user");

    const contentEl = msgEl.querySelector(".msg-content");
    if (contentEl) {
      if (isUser) {
        contentEl.textContent = newText;
      } else {
        contentEl.innerHTML = renderFormattedMessage(newText);
      }
      contentEl.style.display = "block";
    }

    const editContainer = msgEl.querySelector(".edit-msg-container");
    if (editContainer) editContainer.remove();

    const actionsEl = msgEl.querySelector(".msg-actions");
    if (actionsEl) actionsEl.style.display = "flex";

    if (isUser) {
      // Remove all subsequent message DOM elements after this user prompt
      let nextEl = msgEl.nextElementSibling;
      while (nextEl) {
        const toRemove = nextEl;
        nextEl = nextEl.nextElementSibling;
        toRemove.remove();
      }
      showToast("✏️ Consulta editada. Buscando respuesta actualizada...");
      // Re-trigger assistant execution for the newly edited prompt
      runPrompt("", true);
    } else {
      showToast("✏️ Mensaje actualizado.");
    }
  } catch (err) {
    showToast("❌ Error al editar: " + err.message);
  }
}
