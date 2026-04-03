const { spawn, spawnSync } = require("child_process");
const { randomUUID } = require("crypto");
const path = require("path");

let pty = null;
try {
  pty = require("node-pty");
} catch {
  pty = null;
}

function toWslPath(winPath) {
  const normalized = winPath.replace(/\\/g, "/");
  if (/^[A-Za-z]:\//.test(normalized)) {
    const drive = normalized[0].toLowerCase();
    return `/mnt/${drive}${normalized.slice(2)}`;
  }
  return normalized;
}

class SessionManager {
  constructor() {
    this.sessions = new Map();
    this.hasWsl = this.detectWsl();
    this.hasPty = Boolean(pty);
  }

  detectWsl() {
    try {
      const probe = spawnSync("wsl.exe", ["-e", "bash", "-lc", "echo ok"], { timeout: 5000 });
      return probe.status === 0;
    } catch {
      return false;
    }
  }

  createSession({ challengePath, name }, onOutput, onExit) {
    if (!path.isAbsolute(challengePath)) throw new Error("Challenge path must be absolute");
    const id = randomUUID();
    const wslPath = toWslPath(challengePath);
    const runtime = this.hasWsl ? "wsl" : "powershell";
    const sessionName = name || "session";

    if (this.hasPty) {
      if (runtime === "wsl") {
        const shell = pty.spawn("wsl.exe", ["-e", "bash", "-lic", `cd '${wslPath}' && exec bash -i`], {
          name: "xterm-256color",
          cols: 140,
          rows: 40,
          cwd: challengePath,
          env: process.env
        });
        shell.onData((data) => onOutput({ id, data, stream: "stdout" }));
        shell.onExit(({ exitCode }) => {
          this.sessions.delete(id);
          onExit({ id, code: exitCode ?? 0 });
        });
        this.sessions.set(id, { id, name: sessionName, runtime, shell, challengePath, isPty: true });
        return { id, name: sessionName, runtime };
      }
      const shell = pty.spawn("powershell.exe", ["-NoLogo"], {
        name: "xterm-color",
        cols: 140,
        rows: 40,
        cwd: challengePath,
        env: process.env
      });
      shell.onData((data) => onOutput({ id, data, stream: "stdout" }));
      shell.onExit(({ exitCode }) => {
        this.sessions.delete(id);
        onExit({ id, code: exitCode ?? 0 });
      });
      this.sessions.set(id, { id, name: sessionName, runtime, shell, challengePath, isPty: true });
      return { id, name: sessionName, runtime };
    }

    let proc;
    if (runtime === "wsl") {
      proc = spawn("wsl.exe", ["-e", "bash", "-lc", `cd '${wslPath}' && bash -i`], {
        cwd: challengePath,
        stdio: "pipe"
      });
    } else {
      proc = spawn("powershell.exe", ["-NoExit", "-Command", `Set-Location -LiteralPath '${challengePath}'`], {
        cwd: challengePath,
        stdio: "pipe"
      });
    }

    proc.stdout.on("data", (data) => onOutput({ id, data: data.toString(), stream: "stdout" }));
    proc.stderr.on("data", (data) => onOutput({ id, data: data.toString(), stream: "stderr" }));
    proc.on("exit", (code) => {
      this.sessions.delete(id);
      onExit({ id, code: code ?? 0 });
    });

    this.sessions.set(id, { id, name: sessionName, runtime, proc, challengePath, isPty: false });
    onOutput({
      id,
      data: "\r\n[warning] node-pty not installed, terminal features may be limited. Install `node-pty` then restart.\r\n",
      stream: "stderr"
    });
    return { id, name: sessionName, runtime };
  }

  listSessions() {
    return Array.from(this.sessions.values()).map((s) => ({
      id: s.id,
      name: s.name,
      runtime: s.runtime,
      challengePath: s.challengePath
    }));
  }

  sendInput({ sessionId, input }) {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error("Session not found");
    if (session.isPty) {
      session.shell.write(input);
      return;
    }
    session.proc.stdin.write(input);
  }

  runCommand({ sessionId, command }) {
    const cleaned = String(command || "").replace(/[\r\n]+/g, " ").trim();
    if (!cleaned) return;
    this.sendInput({ sessionId, input: `${cleaned}\n` });
  }

  terminateSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    if (session.isPty) session.shell.kill();
    else session.proc.kill();
    this.sessions.delete(sessionId);
  }

  terminateByChallengePath(challengePath) {
    const targets = Array.from(this.sessions.values()).filter((s) => s.challengePath === challengePath);
    targets.forEach((session) => this.terminateSession(session.id));
    return { terminated: targets.length };
  }

  resizeSession({ sessionId, cols, rows }) {
    const session = this.sessions.get(sessionId);
    if (!session || !session.isPty) return;
    session.shell.resize(Math.max(40, cols), Math.max(12, rows));
  }

  getHealth() {
    return { hasWsl: this.hasWsl, hasPty: this.hasPty };
  }
}

module.exports = { SessionManager };
