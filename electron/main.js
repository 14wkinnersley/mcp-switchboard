const { app, BrowserWindow, ipcMain, dialog, nativeTheme, Tray, Menu, nativeImage } = require("electron")
const path = require("path")
const fs = require("fs")
const os = require("os")
const { execFile, spawn } = require("child_process")
const { promisify } = require("util")

const execFileP = promisify(execFile)
const isDev = process.env.ELECTRON_DEV === "true"
const ICON_PATH = path.join(__dirname, "..", "assets", "favicon.ico")
const VALID_EXTENSION_ID = /^[A-Za-z0-9._-]+$/

let mainWindow = null
let tray = null
let configWatcher = null
let isQuitting = false

function claudeDir() {
  const base = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming")
  return path.join(base, "Claude")
}

const configPath = () => path.join(claudeDir(), "claude_desktop_config.json")
const extensionsManifestPath = () => path.join(claudeDir(), "extensions-installations.json")
const extensionSettingsPath = (id) => path.join(claudeDir(), "Claude Extensions Settings", `${id}.json`)

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 960,
    height: 720,
    minWidth: 720,
    minHeight: 500,
    icon: ICON_PATH,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#0f0f14" : "#f5f5f7",
    show: false,
  })

  mainWindow.once("ready-to-show", () => mainWindow.show())

  mainWindow.on("close", (e) => {
    if (!isQuitting) {
      e.preventDefault()
      mainWindow.hide()
    }
  })

  mainWindow.on("closed", () => { mainWindow = null })

  if (isDev) mainWindow.loadURL("http://localhost:5173")
  else mainWindow.loadFile(path.join(__dirname, "../dist/index.html"))
}

function showMainWindow() {
  if (!mainWindow) return createWindow()
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function createTray() {
  const image = nativeImage.createFromPath(ICON_PATH)
  tray = new Tray(image.isEmpty() ? nativeImage.createEmpty() : image)
  tray.setToolTip("MCP Switchboard")
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Open MCP Switchboard", click: showMainWindow },
    { type: "separator" },
    { label: "Restart Claude", click: () => { restartClaude().catch(() => {}) } },
    { type: "separator" },
    { label: "Quit", click: () => { isQuitting = true; app.quit() } },
  ]))
  tray.on("click", showMainWindow)
}

function startConfigWatcher() {
  if (configWatcher) return
  const cfg = configPath()
  const dir = path.dirname(cfg)
  const base = path.basename(cfg)
  if (!fs.existsSync(dir)) return

  let lastMtime = 0
  try { lastMtime = fs.statSync(cfg).mtimeMs } catch {}

  // fs.watch fires twice per save on most editors; debounce + mtime dedupe.
  let debounce = null
  try {
    configWatcher = fs.watch(dir, (_evt, filename) => {
      if (filename !== base) return
      clearTimeout(debounce)
      debounce = setTimeout(() => {
        try {
          const mtime = fs.statSync(cfg).mtimeMs
          if (mtime === lastMtime) return
          lastMtime = mtime
          mainWindow?.webContents.send("config-changed-externally")
        } catch {}
      }, 250)
    })
  } catch (err) {
    console.warn("Config watcher failed:", err.message)
  }
}

app.whenReady().then(() => {
  app.setAppUserModelId("com.wellsflix.mcp-switchboard")
  createWindow()
  createTray()
  startConfigWatcher()
})

app.on("before-quit", () => { isQuitting = true })
app.on("window-all-closed", () => { /* stay alive in tray */ })
app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
  else showMainWindow()
})

// Claude Desktop ships as MSIX (Store), Squirrel, or a plain installer.
// The path of the currently-running Claude.exe is the most reliable launcher
// for any install type — capture it before taskkill since after death we can't query it.

async function runPS(script) {
  try {
    const { stdout } = await execFileP(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
      { timeout: 8000 }
    )
    return stdout.trim()
  } catch {
    return ""
  }
}

const runningClaudePath = () =>
  runPS("Get-Process -Name Claude -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Path")

const claudeAumid = () =>
  runPS("(Get-StartApps | Where-Object { $_.Name -eq 'Claude' } | Select-Object -First 1).AppID")

async function findClaudeLauncher() {
  const localAppData = process.env.LOCALAPPDATA || ""
  const anthropicDir = path.join(localAppData, "AnthropicClaude")

  const updateExe = path.join(anthropicDir, "Update.exe")
  if (fs.existsSync(updateExe)) {
    return { exe: updateExe, args: ["--processStart", "Claude.exe"] }
  }

  if (fs.existsSync(anthropicDir)) {
    try {
      const versioned = fs.readdirSync(anthropicDir)
        .filter((d) => d.startsWith("app-"))
        .map((d) => ({ name: d, full: path.join(anthropicDir, d, "Claude.exe") }))
        .filter((v) => fs.existsSync(v.full))
        .sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }))
      if (versioned.length) return { exe: versioned[0].full, args: [] }
    } catch {}
  }

  const aumid = await claudeAumid()
  if (aumid) return { exe: "explorer.exe", args: [`shell:AppsFolder\\${aumid}`] }

  for (const loc of [
    path.join(localAppData, "Programs", "claude", "Claude.exe"),
    "C:\\Program Files\\Claude\\Claude.exe",
    "C:\\Program Files (x86)\\Claude\\Claude.exe",
  ]) {
    if (fs.existsSync(loc)) return { exe: loc, args: [] }
  }

  try {
    const { stdout } = await execFileP("where", ["Claude.exe"])
    const first = stdout.trim().split(/\r?\n/)[0]
    if (first && fs.existsSync(first)) return { exe: first, args: [] }
  } catch {}

  return null
}

function spawnDetached(exe, args) {
  spawn(exe, args, { detached: true, stdio: "ignore", windowsHide: false }).unref()
}

async function restartClaude() {
  const [runningPath, fallback] = await Promise.all([runningClaudePath(), findClaudeLauncher()])

  if (!runningPath && !fallback) {
    return {
      success: false,
      error: "Could not locate Claude (checked running process, MSIX AUMID, Squirrel install, and PATH).",
    }
  }

  await execFileP("taskkill", ["/IM", "Claude.exe", "/F"]).catch(() => {})
  await new Promise((r) => setTimeout(r, 800))

  const launchers = []
  if (runningPath && fs.existsSync(runningPath)) launchers.push({ exe: runningPath, args: [] })
  if (fallback) launchers.push(fallback)

  let lastErr = null
  for (const l of launchers) {
    try {
      spawnDetached(l.exe, l.args)
      return { success: true, launched: l.exe }
    } catch (err) {
      lastErr = err
    }
  }
  return { success: false, error: `Launch failed: ${lastErr?.message || "unknown"}` }
}

ipcMain.handle("get-config-path", () => configPath())

ipcMain.handle("read-config", () => {
  const p = configPath()
  try {
    if (!fs.existsSync(p)) return { success: false, error: `Config not found at:\n${p}` }
    return { success: true, data: JSON.parse(fs.readFileSync(p, "utf8")), path: p }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle("write-config", (_, config) => {
  const p = configPath()
  try {
    if (fs.existsSync(p)) fs.copyFileSync(p, p + ".bak")
    fs.writeFileSync(p, JSON.stringify(config, null, 2), "utf8")
    return { success: true }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle("restart-claude", restartClaude)

ipcMain.handle("read-extensions", () => {
  try {
    const manifestPath = extensionsManifestPath()
    if (!fs.existsSync(manifestPath)) return { success: true, data: {} }
    const raw = JSON.parse(fs.readFileSync(manifestPath, "utf8"))
    const extMap = raw.extensions || {}

    const result = {}
    for (const [id, ext] of Object.entries(extMap)) {
      if (!VALID_EXTENSION_ID.test(id)) continue
      let settings = {}
      const sp = extensionSettingsPath(id)
      if (fs.existsSync(sp)) {
        try { settings = JSON.parse(fs.readFileSync(sp, "utf8")) } catch {}
      }
      result[id] = {
        id: ext.id || id,
        version: ext.version,
        manifest: ext.manifest || {},
        settings,
      }
    }
    return { success: true, data: result }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle("write-extension-settings", (_, id, patch) => {
  if (!VALID_EXTENSION_ID.test(id)) {
    return { success: false, error: "Invalid extension id" }
  }
  try {
    const sp = extensionSettingsPath(id)
    const dir = path.dirname(sp)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })

    let current = {}
    if (fs.existsSync(sp)) {
      try { current = JSON.parse(fs.readFileSync(sp, "utf8")) } catch {}
    }
    const next = { ...current, ...patch }
    fs.writeFileSync(sp, JSON.stringify(next, null, 2), "utf8")
    return { success: true, data: next }
  } catch (err) {
    return { success: false, error: err.message }
  }
})

ipcMain.handle("browse-file", async () => {
  const result = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow(), {
    properties: ["openFile"],
    filters: [
      { name: "Executables & Scripts", extensions: ["exe", "js", "mjs", "py", "cmd", "bat"] },
      { name: "All Files", extensions: ["*"] },
    ],
  })
  return result.canceled ? null : result.filePaths[0]
})
