import { createStore } from "./src/renderer/state/store.js";
import { createTerminalView } from "./src/renderer/views/terminal.js";
import { renderWorkspaceList, renderFileList } from "./src/renderer/views/workspace.js";
import { renderScripts, renderScriptInputs } from "./src/renderer/views/scripts.js";
import { renderToolsStatus } from "./src/renderer/views/tools.js";

const store = createStore({
  challenges: [],
  activeChallenge: null,
  scripts: [],
  activeScript: null,
  sessionBuffers: {},
  selectedCategory: "all",
  currentRelPath: "."
});

const workspaceListEl = document.getElementById("workspaceList");
const fileListEl = document.getElementById("fileList");
const filePreviewEl = document.getElementById("filePreview");
const scriptListEl = document.getElementById("scriptList");
const scriptInputsEl = document.getElementById("scriptInputs");
const artifactsEl = document.getElementById("artifacts");
const toolsEl = document.getElementById("toolsStatus");
const runtimeStatusEl = document.getElementById("runtimeStatus");
const workspacePathEl = document.getElementById("workspacePath");

const terminalView = createTerminalView({
  terminalRoot: document.getElementById("terminalRoot"),
  tabsRoot: document.getElementById("terminalTabs"),
  onRunCommand: (sessionId, data) => window.api.sessions.sendInput({ sessionId, input: data }),
  onCloseSession: (sessionId) => window.api.sessions.terminate(sessionId)
});

window.api.sessions.onData((event) => {
  terminalView.write(event.id, event.data);
  const state = store.getState();
  state.sessionBuffers[event.id] = (state.sessionBuffers[event.id] || "") + event.data;
  store.setState({ sessionBuffers: state.sessionBuffers });
});

window.api.sessions.onExit((event) => {
  terminalView.write(event.id, `\n[session exited with code ${event.code}]\n`);
});

async function refreshChallenges() {
  const challenges = await window.api.workspace.list();
  store.setState({ challenges });
  renderWorkspaceList(workspaceListEl, challenges, async (challenge) => {
    store.setState({ activeChallenge: challenge, currentRelPath: "." });
    workspacePathEl.textContent = `Workspace path: ${challenge.path}`;
    await loadFiles(".");
    await ensureSessionForChallenge(challenge);
    await refreshArtifacts(challenge);
  });
  if (!store.getState().activeChallenge && challenges.length) {
    store.setState({ activeChallenge: challenges[0] });
    workspacePathEl.textContent = `Workspace path: ${challenges[0].path}`;
    await loadFiles(".");
  }
}

async function ensureSessionForChallenge(challenge) {
  try {
    const existing = (await window.api.sessions.list()).find((s) => s.challengePath === challenge.path);
    const session = existing || await window.api.sessions.create({
      challengePath: challenge.path,
      name: `${challenge.name}-shell`
    });
    terminalView.ensureSession(session);
  } catch (error) {
    filePreviewEl.textContent = `Terminal start failed: ${error.message}`;
  }
}

async function loadFiles(relPath) {
  const { activeChallenge } = store.getState();
  if (!activeChallenge) return;
  store.setState({ currentRelPath: relPath });
  const entries = await window.api.workspace.readDir(activeChallenge.id, relPath);
  renderFileList(
    fileListEl,
    entries,
    relPath,
    async (entry) => {
      const relative = entry.path.slice(activeChallenge.path.length).replace(/^[\\/]/, "").replace(/\\/g, "/");
      if (entry.isDirectory) {
        await loadFiles(relative || ".");
        return;
      }
      const text = await window.api.workspace.readFile(activeChallenge.id, relative);
      filePreviewEl.textContent = text.slice(0, 12000);
    },
    async () => {
      const parts = relPath.split("/").filter(Boolean);
      parts.pop();
      const parent = parts.length ? parts.join("/") : ".";
      await loadFiles(parent);
    }
  );
}

async function refreshScripts() {
  const scripts = await window.api.scripts.list();
  const { selectedCategory, activeScript } = store.getState();
  store.setState({ scripts });
  renderScripts(
    scriptListEl,
    scripts,
    selectedCategory,
    (category) => {
      store.setState({ selectedCategory: category });
      refreshScripts();
    },
    (script) => {
      store.setState({ activeScript: script });
      renderScriptInputs(scriptInputsEl, script, runScript);
    },
    activeScript?.id
  );
}

async function runScript(script, values) {
  const { activeChallenge } = store.getState();
  if (!activeChallenge) return;
  const command = await window.api.scripts.render(script.commandTemplate, values);
  const activeSessionId = terminalView.getActiveSessionId();
  if (!activeSessionId) return;
  const before = store.getState().sessionBuffers[activeSessionId] || "";
  await window.api.sessions.runCommand({ sessionId: activeSessionId, command });
  setTimeout(async () => {
    const after = store.getState().sessionBuffers[activeSessionId] || "";
    const output = after.slice(before.length);
    await window.api.artifacts.createRun(activeChallenge.path, {
      sessionId: activeSessionId,
      command,
      output,
      exitCode: null
    });
    await refreshArtifacts(activeChallenge);
  }, 1200);
}

async function refreshArtifacts(challenge) {
  const runs = await window.api.artifacts.listRuns(challenge.path);
  artifactsEl.innerHTML = "";
  runs.slice(0, 20).forEach((run) => {
    const row = document.createElement("div");
    row.className = "artifact-row";
    row.textContent = `${run.timestamp} :: ${run.command}`;
    artifactsEl.appendChild(row);
  });
}

async function refreshTools() {
  const status = await window.api.tools.status();
  const result = renderToolsStatus(toolsEl, status);
  const toolsOkHint = document.getElementById("toolsOkHint");
  if (toolsOkHint) {
    if (result.mode === "all_ok" && status.runtimeOk !== false) {
      toolsOkHint.hidden = false;
      toolsOkHint.textContent = "All listed tools are available in WSL.";
    } else {
      toolsOkHint.hidden = true;
    }
  }
  if (status.runtimeOk === false) {
    runtimeStatusEl.textContent = "Runtime: WSL unavailable (service error)";
    if (toolsOkHint) toolsOkHint.hidden = true;
  }
}

async function refreshRuntimeStatus() {
  const health = await window.api.sessions.health();
  runtimeStatusEl.textContent = `Runtime: WSL=${health.hasWsl ? "yes" : "no"}, PTY=${health.hasPty ? "yes" : "no"}`;
}

document.getElementById("createChallengeBtn").onclick = async () => {
  const name = document.getElementById("challengeName").value.trim();
  const category = document.getElementById("challengeCategory").value.trim() || "misc";
  if (!name) return;
  const challenge = await window.api.workspace.create({ name, category });
  store.setState({ activeChallenge: challenge });
  await refreshChallenges();
  await ensureSessionForChallenge(challenge);
  await refreshArtifacts(challenge);
};

document.getElementById("runQuickCmdBtn").onclick = async () => {
  const command = document.getElementById("quickCmd").value.trim();
  if (!command) return;
  const sessionId = terminalView.getActiveSessionId();
  if (!sessionId) return;
  await window.api.sessions.runCommand({ sessionId, command });
  const { activeChallenge } = store.getState();
  if (activeChallenge) {
    await window.api.artifacts.createRun(activeChallenge.path, {
      sessionId,
      command,
      output: "[quick command dispatched]",
      exitCode: null
    });
    await refreshArtifacts(activeChallenge);
  }
};

document.getElementById("exportChallengeBtn").onclick = async () => {
  const { activeChallenge } = store.getState();
  if (!activeChallenge) return;
  const archive = await window.api.workspace.exportChallenge(activeChallenge.id);
  filePreviewEl.textContent = `Exported: ${archive}`;
};

document.getElementById("installBaseToolsBtn").onclick = async () => {
  const script = await window.api.tools.bootstrap("base");
  const sessionId = terminalView.getActiveSessionId();
  if (!sessionId) return;
  await window.api.sessions.runCommand({ sessionId, command: script });
};

document.getElementById("installWebToolsBtn").onclick = async () => {
  const script = await window.api.tools.bootstrap("web");
  const sessionId = terminalView.getActiveSessionId();
  if (!sessionId) return;
  await window.api.sessions.runCommand({ sessionId, command: script });
};

document.addEventListener("keydown", async (event) => {
  if (event.ctrlKey && event.key.toLowerCase() === "k") {
    event.preventDefault();
    document.getElementById("quickCmd").focus();
    document.getElementById("quickCmd").select();
  }
}, true);

document.getElementById("newSessionBtn").onclick = async () => {
  const { activeChallenge } = store.getState();
  if (!activeChallenge) return;
  const session = await window.api.sessions.create({
    challengePath: activeChallenge.path,
    name: `${activeChallenge.name}-extra`
  });
  terminalView.ensureSession(session);
};

document.getElementById("closeSessionBtn").onclick = async () => {
  const activeSessionId = terminalView.getActiveSessionId();
  if (!activeSessionId) return;
  await window.api.sessions.terminate(activeSessionId);
  terminalView.close(activeSessionId);
};

document.getElementById("deleteChallengeBtn").onclick = async () => {
  const { activeChallenge } = store.getState();
  if (!activeChallenge) return;
  const confirmed = window.confirm(`Delete challenge "${activeChallenge.name}" and all files?`);
  if (!confirmed) return;
  await window.api.workspace.delete(activeChallenge.id);
  store.setState({ activeChallenge: null, currentRelPath: "." });
  workspacePathEl.textContent = "Workspace path: -";
  filePreviewEl.textContent = "";
  await refreshChallenges();
};

refreshChallenges();
refreshScripts();
refreshTools();
refreshRuntimeStatus();
