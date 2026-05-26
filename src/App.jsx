import { useState, useEffect, useCallback } from "react"

const IconEdit = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
  </svg>
)

const IconTrash = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6M14 11v6" />
    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
  </svg>
)

const IconPlus = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
)

const IconRefresh = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="23 4 23 10 17 10" />
    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
  </svg>
)

const IconFolder = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
  </svg>
)

const IconClose = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
)

function Toggle({ checked, onChange }) {
  return (
    <button
      className={`toggle ${checked ? "toggle--on" : ""}`}
      onClick={onChange}
      aria-label={checked ? "Disable" : "Enable"}
    >
      <span className="toggle__thumb" />
    </button>
  )
}

function ServerCard({ name, cfg, enabled, onToggle, onEdit, onDelete }) {
  const cmdPreview = [cfg.command, ...(cfg.args || [])].join(" ")
  const envCount = cfg.env ? Object.keys(cfg.env).length : 0

  return (
    <div className={`card ${enabled ? "card--enabled" : "card--disabled"}`}>
      <div className="card__left">
        <div className="card__status-dot" />
      </div>
      <div className="card__body">
        <div className="card__name">{name}</div>
        <div className="card__cmd" title={cmdPreview}>{cmdPreview}</div>
        {envCount > 0 && (
          <div className="card__meta">{envCount} env var{envCount !== 1 ? "s" : ""}</div>
        )}
      </div>
      <div className="card__actions">
        <button className="icon-btn" onClick={() => onEdit(name, enabled)} title="Edit">
          <IconEdit />
        </button>
        <button className="icon-btn icon-btn--danger" onClick={() => onDelete(name, enabled)} title="Delete">
          <IconTrash />
        </button>
        <Toggle checked={enabled} onChange={() => onToggle(name, enabled)} />
      </div>
    </div>
  )
}

function cfgToEnvRows(env) {
  return env ? Object.entries(env).map(([k, v]) => ({ k, v, id: Math.random() })) : []
}

function isSensitiveKey(k) {
  const l = k.toLowerCase()
  return l.includes("key") || l.includes("token") || l.includes("secret") || l.includes("password")
}

function normalizeEntry(name, cfg) {
  const { command, args, env } = cfg
  return {
    name,
    cfg: {
      command,
      ...(args ? { args } : {}),
      ...(env ? { env } : {}),
    },
  }
}

function parseJsonPaste(raw) {
  const parsed = JSON.parse(raw)

  if (parsed.mcpServers && typeof parsed.mcpServers === "object") {
    return Object.entries(parsed.mcpServers).map(([name, cfg]) => normalizeEntry(name, cfg))
  }

  if (Array.isArray(parsed)) {
    return parsed.map((item) => normalizeEntry(item.name || "", item))
  }

  const keys = Object.keys(parsed)
  if (keys.length > 0 && parsed[keys[0]]?.command !== undefined) {
    return keys.map((name) => normalizeEntry(name, parsed[name]))
  }

  if (parsed.command) {
    return [normalizeEntry("", parsed)]
  }

  throw new Error("Could not detect server format. Expected { command, args, env } or { name: { command, ... } }")
}

function ServerModal({ server, enabled, onSave, onClose }) {
  const isNew = !server
  const [tab, setTab] = useState("form")

  const [name, setName] = useState(server?.name || "")
  const [command, setCommand] = useState(server?.command || "")
  const [args, setArgs] = useState((server?.args || []).join("\n"))
  const [envRows, setEnvRows] = useState(cfgToEnvRows(server?.env))
  const [errors, setErrors] = useState({})

  const [jsonText, setJsonText] = useState("")
  const [jsonError, setJsonError] = useState("")
  const [jsonPreviews, setJsonPreviews] = useState([])

  const addEnvRow = () => setEnvRows((r) => [...r, { k: "", v: "", id: Math.random() }])
  const updateEnvRow = (id, field, val) =>
    setEnvRows((r) => r.map((row) => (row.id === id ? { ...row, [field]: val } : row)))
  const removeEnvRow = (id) => setEnvRows((r) => r.filter((row) => row.id !== id))

  const browsePath = async () => {
    const p = await window.mcpApi.browseFile()
    if (p) setCommand(p)
  }

  const buildCfg = () => {
    const env = {}
    envRows.forEach(({ k, v }) => { if (k.trim()) env[k.trim()] = v })
    return {
      command: command.trim(),
      ...(args.trim() ? { args: args.split("\n").map((a) => a.trim()).filter(Boolean) } : {}),
      ...(Object.keys(env).length ? { env } : {}),
    }
  }

  const validateForm = () => {
    const e = {}
    if (!name.trim()) e.name = "Required"
    if (!command.trim()) e.command = "Required"
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const handleFormSave = () => {
    if (!validateForm()) return
    onSave({ originalName: server?.name, name: name.trim(), wasEnabled: enabled, cfg: buildCfg() })
  }

  const handleJsonChange = (val) => {
    setJsonText(val)
    setJsonError("")
    setJsonPreviews([])
    if (!val.trim()) return
    try {
      setJsonPreviews(parseJsonPaste(val))
    } catch (e) {
      setJsonError(e.message)
    }
  }

  const handleJsonImport = () => {
    if (jsonPreviews.length === 0) return
    jsonPreviews.forEach((entry, i) => {
      onSave({
        originalName: null,
        name: entry.name || `server-${i + 1}`,
        wasEnabled: true,
        cfg: entry.cfg,
        keepOpen: i < jsonPreviews.length - 1,
      })
    })
  }

  const handleKeyDown = (e) => {
    if (e.key === "Escape") onClose()
    if (e.key === "Enter" && e.ctrlKey) tab === "form" ? handleFormSave() : handleJsonImport()
  }

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()} onKeyDown={handleKeyDown}>
      <div className="modal">
        <div className="modal__header">
          <h2>{isNew ? "Add Server" : `Edit: ${server.name}`}</h2>
          <button className="icon-btn" onClick={onClose}><IconClose /></button>
        </div>

        {isNew && (
          <div className="tabs">
            <button className={`tab ${tab === "form" ? "tab--active" : ""}`} onClick={() => setTab("form")}>Form</button>
            <button className={`tab ${tab === "json" ? "tab--active" : ""}`} onClick={() => setTab("json")}>Paste JSON</button>
          </div>
        )}

        {tab === "form" && (
          <>
            <div className="modal__body">
              <div className="field">
                <label className="label">Server Name</label>
                <input
                  className={`input ${errors.name ? "input--error" : ""}`}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. n8n-mcp"
                  disabled={!isNew}
                  autoFocus={isNew}
                />
                {errors.name && <span className="field-error">{errors.name}</span>}
              </div>

              <div className="field">
                <label className="label">Command</label>
                <div className="input-row">
                  <input
                    className={`input ${errors.command ? "input--error" : ""}`}
                    value={command}
                    onChange={(e) => setCommand(e.target.value)}
                    placeholder="node, npx, python, C:\path\to\server.exe"
                    autoFocus={!isNew}
                  />
                  <button className="btn btn--ghost btn--sm" onClick={browsePath} title="Browse for file">
                    <IconFolder />
                  </button>
                </div>
                {errors.command && <span className="field-error">{errors.command}</span>}
              </div>

              <div className="field">
                <label className="label">Args <span className="label-hint">one per line</span></label>
                <textarea
                  className="input input--textarea"
                  value={args}
                  onChange={(e) => setArgs(e.target.value)}
                  placeholder={"E:\\my-mcp-server\\build\\index.js\n--some-flag"}
                  rows={3}
                />
              </div>

              <div className="field">
                <div className="field-header">
                  <label className="label">Environment Variables</label>
                  <button className="btn btn--ghost btn--sm" onClick={addEnvRow}><IconPlus /> Add</button>
                </div>
                {envRows.length === 0 && <div className="empty-hint">No env vars configured</div>}
                <div className="env-list">
                  {envRows.map((row) => (
                    <div key={row.id} className="env-row">
                      <input
                        className="input input--mono"
                        value={row.k}
                        onChange={(e) => updateEnvRow(row.id, "k", e.target.value)}
                        placeholder="KEY"
                      />
                      <input
                        className="input input--mono input--value"
                        value={row.v}
                        onChange={(e) => updateEnvRow(row.id, "v", e.target.value)}
                        placeholder="value"
                        type={isSensitiveKey(row.k) ? "password" : "text"}
                      />
                      <button className="icon-btn icon-btn--danger" onClick={() => removeEnvRow(row.id)}>
                        <IconClose size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="modal__footer">
              <span className="hint">Ctrl+Enter to save</span>
              <div className="modal__footer-actions">
                <button className="btn btn--ghost" onClick={onClose}>Cancel</button>
                <button className="btn btn--primary" onClick={handleFormSave}>
                  {isNew ? "Add Server" : "Save Changes"}
                </button>
              </div>
            </div>
          </>
        )}

        {tab === "json" && (
          <>
            <div className="modal__body">
              <div className="field">
                <label className="label">
                  Paste JSON
                  <span className="label-hint">single entry, mcpServers block, or array</span>
                </label>
                <textarea
                  className={`input input--textarea input--mono input--json ${jsonError ? "input--error" : ""}`}
                  value={jsonText}
                  onChange={(e) => handleJsonChange(e.target.value)}
                  placeholder={`// Any of these work:\n\n{ "command": "npx", "args": ["n8n-mcp"], "env": { "KEY": "val" } }\n\n{ "my-server": { "command": "node", "args": ["index.js"] } }\n\n{ "mcpServers": { "server1": {...}, "server2": {...} } }`}
                  rows={10}
                  autoFocus
                  spellCheck={false}
                />
                {jsonError && <span className="field-error">{jsonError}</span>}
              </div>

              {jsonPreviews.length > 0 && (
                <div className="json-preview">
                  <div className="json-preview__label">
                    {jsonPreviews.length} server{jsonPreviews.length !== 1 ? "s" : ""} detected
                  </div>
                  {jsonPreviews.map((entry, i) => (
                    <div key={i} className="json-preview__entry">
                      <div className="json-preview__name">
                        {entry.name || <span className="text-dim">unnamed - will be "server-{i + 1}"</span>}
                      </div>
                      <div className="json-preview__cmd">
                        {[entry.cfg.command, ...(entry.cfg.args || [])].join(" ")}
                      </div>
                      {entry.cfg.env && (
                        <div className="json-preview__env">
                          {Object.keys(entry.cfg.env).length} env var{Object.keys(entry.cfg.env).length !== 1 ? "s" : ""}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="modal__footer">
              <span className="hint">Ctrl+Enter to import</span>
              <div className="modal__footer-actions">
                <button className="btn btn--ghost" onClick={onClose}>Cancel</button>
                <button className="btn btn--primary" onClick={handleJsonImport} disabled={jsonPreviews.length === 0}>
                  Import {jsonPreviews.length > 1 ? `${jsonPreviews.length} Servers` : "Server"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Toast({ msg, type }) {
  return <div className={`toast toast--${type}`}>{msg}</div>
}

function Confirm({ msg, onConfirm, onCancel, confirmLabel = "Delete", confirmVariant = "danger" }) {
  return (
    <div className="overlay">
      <div className="modal modal--sm">
        <div className="modal__body">
          <p className="confirm-msg">{msg}</p>
        </div>
        <div className="modal__footer">
          <div className="modal__footer-actions">
            <button className="btn btn--ghost" onClick={onCancel}>Cancel</button>
            <button className={`btn btn--${confirmVariant}`} onClick={onConfirm}>{confirmLabel}</button>
          </div>
        </div>
      </div>
    </div>
  )
}

function ExtensionCard({ id, ext, onToggle }) {
  const { manifest, settings, version } = ext
  const enabled = settings?.isEnabled !== false
  const toolCount = manifest?.tools?.length ?? 0
  const author = manifest?.author?.name ?? ""
  const initials = (manifest?.display_name || id).slice(0, 2).toUpperCase()

  return (
    <div className={`card ext-card ${enabled ? "card--enabled" : "card--disabled"}`}>
      <div className="ext-card__avatar">{initials}</div>
      <div className="card__body">
        <div className="ext-card__top">
          <span className="card__name">{manifest?.display_name || id}</span>
          <span className="ext-card__version">v{version}</span>
          {author && <span className="ext-card__author">by {author}</span>}
        </div>
        {manifest?.description && (
          <div className="ext-card__desc">{manifest.description}</div>
        )}
        {toolCount > 0 && (
          <div className="card__meta">{toolCount} tool{toolCount !== 1 ? "s" : ""}</div>
        )}
      </div>
      <div className="card__actions">
        <Toggle checked={enabled} onChange={() => onToggle(id, enabled)} />
      </div>
    </div>
  )
}

export default function App() {
  const [view, setView] = useState("servers")
  const [config, setConfig] = useState(null)
  const [configPath, setConfigPath] = useState("")
  const [error, setError] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [modal, setModal] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [toast, setToast] = useState(null)
  const [extensions, setExtensions] = useState(null)

  const showToast = useCallback((msg, type = "success") => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3500)
  }, [])

  const loadConfig = useCallback(async () => {
    const result = await window.mcpApi.readConfig()
    if (result.success) {
      setConfig(result.data)
      setConfigPath(result.path)
      setDirty(false)
      setError(null)
    } else {
      setError(result.error)
    }
  }, [])

  const loadExtensions = useCallback(async () => {
    const result = await window.mcpApi.readExtensions()
    if (result.success) setExtensions(result.data)
  }, [])

  useEffect(() => {
    loadConfig()
    loadExtensions()
  }, [loadConfig, loadExtensions])

  useEffect(() => {
    if (!window.mcpApi.onConfigChangedExternally) return
    return window.mcpApi.onConfigChangedExternally(() => {
      setConfirm({
        msg: dirty
          ? "Config file was modified outside this app, but you have unsaved changes. Reload and discard your edits?"
          : "Config file was modified outside this app. Reload from disk?",
        confirmLabel: dirty ? "Discard & Reload" : "Reload",
        confirmVariant: dirty ? "danger" : "primary",
        onConfirm: () => {
          loadConfig()
          loadExtensions()
          setConfirm(null)
        },
      })
    })
  }, [dirty, loadConfig, loadExtensions])

  const handleExtensionToggle = async (id, currentlyEnabled) => {
    const patch = { isEnabled: !currentlyEnabled }
    setExtensions((prev) => ({
      ...prev,
      [id]: { ...prev[id], settings: { ...prev[id].settings, ...patch } },
    }))
    const result = await window.mcpApi.writeExtensionSettings(id, patch)
    if (!result.success) {
      showToast(`Failed to update extension: ${result.error}`, "error")
      loadExtensions()
    } else {
      const label = extensions[id]?.manifest?.display_name || id
      showToast(`${label} ${patch.isEnabled ? "enabled" : "disabled"}. Restart Claude to apply.`)
    }
  }

  const mutate = (fn) => {
    setConfig((prev) => {
      const next = structuredClone(prev)
      fn(next)
      return next
    })
    setDirty(true)
  }

  const handleToggle = (name, currentlyEnabled) => {
    mutate((c) => {
      if (currentlyEnabled) {
        c._disabled_mcpServers = c._disabled_mcpServers || {}
        c._disabled_mcpServers[name] = c.mcpServers[name]
        delete c.mcpServers[name]
      } else {
        c.mcpServers[name] = c._disabled_mcpServers[name]
        delete c._disabled_mcpServers[name]
      }
    })
  }

  const handleDelete = (name, enabled) => {
    setConfirm({
      msg: `Delete "${name}"? This cannot be undone (a .bak is created on save).`,
      onConfirm: () => {
        mutate((c) => {
          if (enabled) delete c.mcpServers[name]
          else delete c._disabled_mcpServers[name]
        })
        setConfirm(null)
      },
    })
  }

  const handleEdit = (name, enabled) => {
    const cfg = enabled ? config.mcpServers[name] : config._disabled_mcpServers[name]
    setModal({ server: { name, ...cfg }, enabled })
  }

  const handleModalSave = ({ originalName, name, wasEnabled, cfg, keepOpen }) => {
    mutate((c) => {
      if (originalName) {
        if (wasEnabled) {
          delete c.mcpServers[originalName]
          c.mcpServers[name] = cfg
        } else {
          delete c._disabled_mcpServers[originalName]
          c._disabled_mcpServers = c._disabled_mcpServers || {}
          c._disabled_mcpServers[name] = cfg
        }
      } else {
        c.mcpServers[name] = cfg
      }
    })
    if (!keepOpen) setModal(null)
  }

  const handleSave = async () => {
    setSaving(true)
    const result = await window.mcpApi.writeConfig(config)
    setSaving(false)
    if (result.success) {
      setDirty(false)
      showToast("Saved. Restart Claude to apply changes.")
    } else {
      showToast(`Save failed: ${result.error}`, "error")
    }
  }

  const handleRestartClaude = async () => {
    if (dirty) {
      setConfirm({
        msg: "You have unsaved changes. Save first before restarting?",
        confirmLabel: "Save & Restart",
        confirmVariant: "primary",
        onConfirm: async () => {
          setConfirm(null)
          await handleSave()
          await window.mcpApi.restartClaude()
          showToast("Claude is restarting...")
        },
      })
      return
    }
    await window.mcpApi.restartClaude()
    showToast("Claude is restarting...")
  }

  if (error) {
    return (
      <div className="error-state">
        <h2>Could not load config</h2>
        <pre>{error}</pre>
        <button className="btn btn--primary" onClick={loadConfig}>Retry</button>
      </div>
    )
  }

  if (!config) {
    return <div className="loading">Loading config...</div>
  }

  const active = Object.entries(config.mcpServers || {})
  const disabled = Object.entries(config._disabled_mcpServers || {})
  const extEntries = Object.entries(extensions || {})

  return (
    <div className="app">
      <header className="header">
        <div className="header__left">
          <img src="./favicon.svg" alt="" className="logo logo--img" width="28" height="28" />
          <div>
            <h1 className="header__title">MCP Switchboard</h1>
            <div className="header__path" title={configPath}>{configPath}</div>
          </div>
        </div>
        <div className="header__right">
          {dirty && <span className="badge badge--warn">Unsaved changes</span>}
          <button
            className="btn btn--ghost btn--sm"
            onClick={() => { loadConfig(); loadExtensions() }}
            title="Reload from disk"
          >
            <IconRefresh />
          </button>
          <button className="btn btn--secondary" onClick={handleRestartClaude}>
            Restart Claude
          </button>
          {view === "servers" && (
            <button className="btn btn--primary" onClick={handleSave} disabled={!dirty || saving}>
              {saving ? "Saving..." : "Save Config"}
            </button>
          )}
        </div>
      </header>

      <div className="nav-tabs">
        <button
          className={`nav-tab ${view === "servers" ? "nav-tab--active" : ""}`}
          onClick={() => setView("servers")}
        >
          MCP Servers
          <span className={`pill ${view === "servers" ? "pill--green" : "pill--dim"}`}>{active.length}</span>
        </button>
        <button
          className={`nav-tab ${view === "extensions" ? "nav-tab--active" : ""}`}
          onClick={() => setView("extensions")}
        >
          Extensions
          <span className={`pill ${view === "extensions" ? "pill--green" : "pill--dim"}`}>{extEntries.length}</span>
        </button>
      </div>

      {view === "servers" && (
        <main className="main">
          <div className="section-header">
            <div className="section-title">
              Active
              <span className="pill pill--green">{active.length}</span>
            </div>
            <button
              className="btn btn--primary btn--sm"
              onClick={() => setModal({ server: null, enabled: true })}
            >
              <IconPlus /> Add Server
            </button>
          </div>

          <div className="card-list">
            {active.length === 0 && <div className="empty">No active servers. Add one above.</div>}
            {active.map(([name, cfg]) => (
              <ServerCard
                key={name}
                name={name}
                cfg={cfg}
                enabled={true}
                onToggle={handleToggle}
                onEdit={handleEdit}
                onDelete={handleDelete}
              />
            ))}
          </div>

          {disabled.length > 0 && (
            <>
              <div className="section-header" style={{ marginTop: "2rem" }}>
                <div className="section-title">
                  Disabled
                  <span className="pill pill--dim">{disabled.length}</span>
                </div>
              </div>
              <div className="card-list">
                {disabled.map(([name, cfg]) => (
                  <ServerCard
                    key={name}
                    name={name}
                    cfg={cfg}
                    enabled={false}
                    onToggle={handleToggle}
                    onEdit={handleEdit}
                    onDelete={handleDelete}
                  />
                ))}
              </div>
            </>
          )}
        </main>
      )}

      {view === "extensions" && (
        <main className="main">
          <div className="section-header">
            <div className="section-title">
              Installed Extensions
              <span className="pill pill--green">{extEntries.length}</span>
            </div>
          </div>
          <div className="card-list">
            {extEntries.length === 0 && (
              <div className="empty">No extensions installed. Install them from Claude Desktop settings.</div>
            )}
            {extEntries.map(([id, ext]) => (
              <ExtensionCard key={id} id={id} ext={ext} onToggle={handleExtensionToggle} />
            ))}
          </div>
          <div className="ext-footnote">
            Toggles write directly to extension settings files. Restart Claude to apply changes.
          </div>
        </main>
      )}

      {modal !== null && (
        <ServerModal
          server={modal.server}
          enabled={modal.enabled}
          onSave={handleModalSave}
          onClose={() => setModal(null)}
        />
      )}

      {confirm && (
        <Confirm
          msg={confirm.msg}
          onConfirm={confirm.onConfirm}
          onCancel={() => setConfirm(null)}
          confirmLabel={confirm.confirmLabel}
          confirmVariant={confirm.confirmVariant}
        />
      )}

      {toast && <Toast msg={toast.msg} type={toast.type} />}
    </div>
  )
}
