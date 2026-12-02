---
name: t-app-macos-standards
description: Standing macOS SwiftUI and Electron build, MenuBarExtra template rendering, AppIcon packaging, and codesign verification standards for Trí's T-App suite.
---

# macOS T-App Packaging & Brand Standards (`t-app-macos-standards`)

Enforce on every `/Applications/T-*.app` or macOS utility build:

1. **Menu Bar Template Icons (`NSImage.isTemplate = true`):**
   - Draw strictly in pure black `#000000` alpha (`18x18` pt, `36x36` px `@2x` crisp vector/CGPath) with transparent background and hairline strokes (`1.5–1.65pt`) matching macOS system status items.
   - Never rely on runtime color inversion hacks on multi-color icons when dark/light wallpaper shifts occur.
2. **App Icons (`AppIcon.icns` & `Assets.car`):**
   - Generate crisp `16..1024px` iconsets cleanly; never hardcode gitignore exclusions on required `AppIcon.png`/`.icns` if build scripts depend on them.
   - Copy `Assets.car` / `AppIcon.icns` cleanly inside `Contents/Resources/` AND verify Finder + Dock badge (`killall Dock Finder` only when testing icon refresh, never disrupt unrelated work).
3. **Signing & Entitlements Verification:**
   - If the app carries an existing Developer ID / `T-Tool Development` certificate, re-sign carefully after modifying `Contents/Resources` and verify strictly:
     ```bash
     codesign --verify --deep --strict "/Applications/T-App.app"
     ```
4. **Electron IPC & Build:** keep `contextIsolation: true`, `nodeIntegration: false`, expose typed bridges strictly via `preload.ts`, and verify actual packaged `.app` output directory (`dist/` vs `build/`).
