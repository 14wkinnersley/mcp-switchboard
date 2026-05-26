const { contextBridge, ipcRenderer } = require("electron")

contextBridge.exposeInMainWorld("mcpApi", {
  readConfig: () => ipcRenderer.invoke("read-config"),
  writeConfig: (config) => ipcRenderer.invoke("write-config", config),
  restartClaude: () => ipcRenderer.invoke("restart-claude"),
  getConfigPath: () => ipcRenderer.invoke("get-config-path"),
  browseFile: () => ipcRenderer.invoke("browse-file"),
  readExtensions: () => ipcRenderer.invoke("read-extensions"),
  writeExtensionSettings: (id, patch) => ipcRenderer.invoke("write-extension-settings", id, patch),

  onConfigChangedExternally: (listener) => {
    const handler = () => listener()
    ipcRenderer.on("config-changed-externally", handler)
    return () => ipcRenderer.removeListener("config-changed-externally", handler)
  },
})
