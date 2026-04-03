const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { execFile } = require("child_process");
const { ChallengeService } = require("./src/main/services/challenge-service");
const { SessionManager } = require("./src/main/services/session-manager");
const { ScriptService } = require("./src/main/services/script-service");
const { ArtifactService } = require("./src/main/services/artifact-service");
const { ToolsService } = require("./src/main/services/tools-service");

let mainWindow;
let challengeService;
let sessionManager;
let scriptService;
let artifactService;
let toolsService;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#080a0d",
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.loadFile("index.html");

  if (process.env.NODE_ENV === "development") {
    mainWindow.webContents.openDevTools();
  }
}

function registerIpc() {
  ipcMain.handle("workspace:list", () => challengeService.listChallenges());
  ipcMain.handle("workspace:create", (_, payload) => challengeService.createChallenge(payload || {}));
  ipcMain.handle("workspace:update", (_, id, patch) => challengeService.updateChallenge(id, patch));
  ipcMain.handle("workspace:get", (_, id) => challengeService.getChallenge(id));
  ipcMain.handle("workspace:delete", (_, id) => {
    const challenge = challengeService.getChallenge(id);
    if (!challenge) throw new Error("Challenge not found");
    sessionManager.terminateByChallengePath(challenge.path);
    return challengeService.deleteChallenge(id);
  });

  ipcMain.handle("workspace:readDir", (_, challengeId, relPath = ".") => {
    const { target } = challengeService.resolveSafePath(challengeId, relPath);
    return fs.readdirSync(target, { withFileTypes: true }).map((entry) => ({
      name: entry.name,
      isDirectory: entry.isDirectory(),
      path: path.join(target, entry.name)
    }));
  });

  ipcMain.handle("workspace:readFile", (_, challengeId, relPath) => {
    const { target } = challengeService.resolveSafePath(challengeId, relPath);
    const stat = fs.statSync(target);
    if (stat.size > 2 * 1024 * 1024) return `[File too large: ${stat.size} bytes]`;
    return fs.readFileSync(target, "utf-8");
  });

  ipcMain.handle("workspace:export", async (_, challengeId) => {
    const challenge = challengeService.getChallenge(challengeId);
    if (!challenge) throw new Error("Challenge not found");
    const exportDir = path.join(os.homedir(), "Downloads");
    fs.mkdirSync(exportDir, { recursive: true });
    const archivePath = path.join(exportDir, `${path.basename(challenge.path)}.zip`);
    const command = `Compress-Archive -Path '${challenge.path}\\*' -DestinationPath '${archivePath}' -Force`;
    await new Promise((resolve, reject) => {
      execFile("powershell.exe", ["-NoProfile", "-Command", command], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    return archivePath;
  });

  ipcMain.handle("workspace:import", async (_, archivePath) => {
    const tempName = `imported-${Date.now()}`;
    const challengeDir = path.join(app.getPath("userData"), "challenges", tempName);
    fs.mkdirSync(challengeDir, { recursive: true });
    const command = `Expand-Archive -Path '${archivePath}' -DestinationPath '${challengeDir}' -Force`;
    await new Promise((resolve, reject) => {
      execFile("powershell.exe", ["-NoProfile", "-Command", command], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    return challengeDir;
  });

  ipcMain.handle("scripts:list", () => scriptService.listScripts());
  ipcMain.handle("scripts:render", (_, template, inputs) => scriptService.renderCommand(template, inputs || {}));

  ipcMain.handle("sessions:create", (_, payload) =>
    sessionManager.createSession(payload, (event) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("sessions:data", event);
    }, (event) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("sessions:exit", event);
    })
  );
  ipcMain.handle("sessions:list", () => sessionManager.listSessions());
  ipcMain.handle("sessions:input", (_, payload) => sessionManager.sendInput(payload));
  ipcMain.handle("sessions:run", (_, payload) => sessionManager.runCommand(payload));
  ipcMain.handle("sessions:terminate", (_, sessionId) => sessionManager.terminateSession(sessionId));
  ipcMain.handle("sessions:resize", (_, payload) => sessionManager.resizeSession(payload));
  ipcMain.handle("sessions:health", () => sessionManager.getHealth());

  ipcMain.handle("artifacts:createRun", (_, challengePath, payload) => artifactService.createRun(challengePath, payload));
  ipcMain.handle("artifacts:listRuns", (_, challengePath) => artifactService.listRuns(challengePath));

  ipcMain.handle("tools:status", () => toolsService.getStatus());
  ipcMain.handle("tools:bootstrap", (_, profile) => toolsService.getBootstrapScript(profile));
}

app.whenReady().then(() => {
  const challengesRoot = path.join(app.getPath("userData"), "challenges");
  challengeService = new ChallengeService(challengesRoot);
  sessionManager = new SessionManager();
  scriptService = new ScriptService(path.join(__dirname, "script-packs"));
  artifactService = new ArtifactService();
  toolsService = new ToolsService();
  registerIpc();
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
