export function createTerminalView({ terminalRoot, tabsRoot, onRunCommand, onCloseSession }) {
  const sessions = new Map();
  let activeSessionId = null;

  function ensureSession(session) {
    if (sessions.has(session.id)) return sessions.get(session.id);
    const pane = document.createElement("div");
    pane.className = "terminal-pane";
    pane.dataset.sessionId = session.id;
    pane.style.display = "none";
    terminalRoot.appendChild(pane);

    const term = new Terminal({
      convertEol: true,
      cursorBlink: true,
      fontFamily: '"Cascadia Code", monospace',
      fontSize: 13,
      theme: { background: "#0b0f14", foreground: "#d7e0ea", cursor: "#7ee787" },
      scrollback: 5000
    });
    term.open(pane);
    term.writeln(`Session: ${session.name} (${session.runtime})`);
    term.onData((data) => onRunCommand(session.id, data));
    term.attachCustomKeyEventHandler((event) => {
      const key = event.key.toLowerCase();
      if (event.ctrlKey && event.shiftKey && key === "c" && event.type === "keydown") {
        const selected = term.getSelection();
        if (selected) navigator.clipboard.writeText(selected);
        return false;
      }
      if (event.ctrlKey && event.shiftKey && key === "v" && event.type === "keydown") {
        navigator.clipboard.readText().then((text) => {
          if (text) onRunCommand(session.id, text);
        });
        return false;
      }
      return true;
    });
    term.onResize(({ cols, rows }) => {
      window.api.sessions.resize({ sessionId: session.id, cols, rows });
    });

    const tab = document.createElement("button");
    tab.className = "tab";
    tab.textContent = session.name;
    tab.title = "Click to focus";
    tab.onclick = () => activate(session.id);
    tabsRoot.appendChild(tab);

    const entry = { session, term, pane, tab };
    sessions.set(session.id, entry);
    activate(session.id);
    return entry;
  }

  function activate(sessionId) {
    activeSessionId = sessionId;
    sessions.forEach((entry, id) => {
      const active = id === sessionId;
      entry.pane.style.display = active ? "block" : "none";
      entry.tab.classList.toggle("active", active);
    });
  }

  function write(sessionId, data) {
    const entry = sessions.get(sessionId);
    if (entry) entry.term.write(data);
  }

  async function close(sessionId) {
    const entry = sessions.get(sessionId);
    if (!entry) return;
    if (onCloseSession) await onCloseSession(sessionId);
    entry.term.dispose();
    entry.pane.remove();
    entry.tab.remove();
    sessions.delete(sessionId);
    const remaining = Array.from(sessions.keys());
    if (remaining.length) activate(remaining[0]);
    else activeSessionId = null;
  }

  return {
    ensureSession,
    write,
    close,
    getActiveSessionId: () => activeSessionId
  };
}
