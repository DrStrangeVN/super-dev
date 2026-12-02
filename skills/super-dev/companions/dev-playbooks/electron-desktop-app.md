# Playbook: `electron-desktop-app`

**Use when:** Developing or packaging cross-platform / macOS Electron apps (IPC bridges, BrowserWindow lifecycles, auto-updater, DMG/app bundle signing).

## Engineering Sequence
1. **Zero-Trust Renderer Boundary:** enforce `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` where possible, and expose a narrow validated API through `contextBridge.exposeInMainWorld` inside `preload`.
2. **Main Process Stability:** validate every `ipcMain.handle` payload cleanly, dispose listeners on window close, handle single-instance lock cleanly.
3. **macOS Packaging & T-App Check (`companions/t-app-macos-standards/SKILL.md`):** verify exact output dir (`dist/` vs `build/`), confirm `electron.icns` / tray template icons (`*Template@2x.png`) render crisply on both light/dark macOS menu bars.

## Verification Gate
Verify TypeScript check + bundle build + macOS `codesign --verify --deep --strict` on the generated `.app`.
