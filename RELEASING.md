# Releasing

The full cycle to ship a new version of MCP Switchboard.

## 1. Bump the version

Edit `package.json`:

```json
"version": "1.1.0"
```

Follow [SemVer](https://semver.org/): `MAJOR.MINOR.PATCH` — patch for bug fixes, minor for new features, major for breaking changes.

## 2. Build the installer

```powershell
npm run dist
```

Output lands in `release/` as `MCP Switchboard Setup <version>.exe` (~80 MB).

Before building, make sure no `MCP Switchboard.exe` is running (dev or installed) — file locks on shared DLLs will fail the build with `Access is denied`. FileCloud Sync on the `Downloads` folder can also cause this; pause sync if it recurs.

## 3. Commit and tag

```powershell
git add .
git commit -m "Release v1.1.0"
git push
git tag v1.1.0
git push origin v1.1.0
```

The tag must match the `package.json` version with a `v` prefix.

## 4. Draft the GitHub release

1. Open the repo on GitHub → **Releases** → **Draft a new release**
2. **Choose a tag:** select the tag you just pushed (e.g. `v1.1.0`)
3. **Release title:** `MCP Switchboard <version>`
4. **Description:** a short changelog. Format:
   ```
   ### Added
   - ...

   ### Fixed
   - ...

   ### Changed
   - ...
   ```
5. **Attach binaries:** drag `release\MCP Switchboard Setup <version>.exe` into the upload zone. Wait for the upload to complete.
6. Click **Publish release**

## 5. Verify

- Releases page shows the new version with the `.exe` attached
- README's `[Releases](../../releases)` link still resolves correctly
- Download the `.exe` from the release page and run it to confirm it installs and launches

## Troubleshooting

**`Access is denied` on a DLL during `npm run dist`** — A previous build's `MCP Switchboard.exe` is still running, or a file-sync service (FileCloud Sync, OneDrive, Dropbox) is holding handles on `release/`. Close any running instances and pause sync, then re-run.

**Push rejected as non-fast-forward** — Someone (or another machine) pushed since you last pulled. Run `git pull --rebase` before pushing again. Never `--force` on a published branch.

**Tag already exists** — You're re-running step 3 after a partial release. Delete the tag locally and remotely, then re-tag:
```powershell
git tag -d v1.1.0
git push origin :refs/tags/v1.1.0
git tag v1.1.0
git push origin v1.1.0
```
