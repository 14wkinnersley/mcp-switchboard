# MCP Switchboard

A Windows desktop app for managing Claude Desktop's MCP servers and extensions without editing JSON by hand.

## Download

Grab the latest installer from [Releases](../../releases). Run `MCP Switchboard Setup.exe` and follow the prompts.

## Features

- Toggle MCP servers on/off (disabled servers are preserved in `_disabled_mcpServers`, not deleted)
- Add, edit, and delete servers through a form, or paste a JSON snippet to bulk-import
- Toggle Claude Desktop extensions
- Browse for executable paths
- Sensitive env var values (keys containing KEY, TOKEN, SECRET, PASSWORD) are masked in the UI
- Every save writes a `.bak` of your config first
- Restart Claude Desktop from the app or system tray
- Detects external edits to your config and prompts to reload
- Minimizes to the system tray instead of quitting

## Config location

Reads and writes `%APPDATA%\Claude\claude_desktop_config.json`. Disabled servers live under `_disabled_mcpServers` in the same file. Claude Desktop ignores unknown keys, so this is safe.

Extension toggles are written to `%APPDATA%\Claude\Claude Extensions Settings\{id}.json`.

## Building from source

Requirements: Node.js 18+.

```bash
npm install
npm run dev          # run in dev mode with hot reload
npm run dist         # build the NSIS installer to release/
```

## License

[MIT](LICENSE)
