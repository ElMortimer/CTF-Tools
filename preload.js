const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("api", {
  workspace: {
    list: () => ipcRenderer.invoke("workspace:list"),
    create: (payload) => ipcRenderer.invoke("workspace:create", payload),
    update: (id, patch) => ipcRenderer.invoke("workspace:update", id, patch),
    get: (id) => ipcRenderer.invoke("workspace:get", id),
    delete: (id) => ipcRenderer.invoke("workspace:delete", id),
    readDir: (challengeId, relPath) => ipcRenderer.invoke("workspace:readDir", challengeId, relPath),
    readFile: (challengeId, relPath) => ipcRenderer.invoke("workspace:readFile", challengeId, relPath),
    exportChallenge: (challengeId) => ipcRenderer.invoke("workspace:export", challengeId),
    importArchive: (archivePath) => ipcRenderer.invoke("workspace:import", archivePath)
  },
  sessions: {
    create: (payload) => ipcRenderer.invoke("sessions:create", payload),
    list: () => ipcRenderer.invoke("sessions:list"),
    sendInput: (payload) => ipcRenderer.invoke("sessions:input", payload),
    runCommand: (payload) => ipcRenderer.invoke("sessions:run", payload),
    terminate: (sessionId) => ipcRenderer.invoke("sessions:terminate", sessionId),
    resize: (payload) => ipcRenderer.invoke("sessions:resize", payload),
    health: () => ipcRenderer.invoke("sessions:health"),
    onData: (handler) => ipcRenderer.on("sessions:data", (_, event) => handler(event)),
    onExit: (handler) => ipcRenderer.on("sessions:exit", (_, event) => handler(event))
  },
  scripts: {
    list: () => ipcRenderer.invoke("scripts:list"),
    render: (template, inputs) => ipcRenderer.invoke("scripts:render", template, inputs)
  },
  artifacts: {
    createRun: (challengePath, payload) => ipcRenderer.invoke("artifacts:createRun", challengePath, payload),
    listRuns: (challengePath) => ipcRenderer.invoke("artifacts:listRuns", challengePath)
  },
  tools: {
    status: () => ipcRenderer.invoke("tools:status"),
    bootstrap: (profile) => ipcRenderer.invoke("tools:bootstrap", profile)
  }
});
