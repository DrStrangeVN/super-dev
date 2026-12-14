# Playbook: `macos-ios-swift-tapp`

**Use when:** Building native macOS or iOS applications (Swift 6, SwiftUI, WKWebView Hybrid, MenuBarExtra, SwiftData, Xcode/SPM) — especially Trí's **`T-App`** suite.

## Engineering Sequence
1. **Strict Swift 6 Concurrency (`engines/swift-concurrency/SKILL.md`):** annotate UI view models cleanly with `@MainActor`, keep background I/O/network in `actor` or `Sendable` tasks, avoid `@unchecked Sendable` hacks.
2. **Modern SwiftUI (`engines/swiftui-pro/SKILL.md`):** use `@Observable` over legacy `ObservableObject`, avoid side-effects inside `body`, keep NavigationSplitView / MenuBarExtra state minimal & responsive.
3. **MenuBar & Brand Discipline (`companions/t-app-macos-standards/SKILL.md`):** draw 18pt pure-black monochrome MenuBar icons (`NSImage.isTemplate = true`), embed matching `AppIcon.icns`/`Assets.car` into `Contents/Resources`, re-sign cleanly after bundle edits.
4. **iOS Edge-to-Edge Viewport & Snug Auto-Hide Dock Discipline (Pair with `super-ui/companions/presets/cupertino-native-ios.md`):**
   - **WKWebView / Hybrid iOS:** Always declare `<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">`, pin `WKWebView` directly to `view.topAnchor`/`view.bottomAnchor` (NOT `safeAreaLayoutGuide`), set `webView.scrollView.contentInsetAdjustmentBehavior = .never`, and inject `--ios-safe-top` / `--ios-safe-bottom` from `viewSafeAreaInsetsDidChange()` so iOS never double-pads the bottom edge. Position the 4-tab floating dock snug at `--ios-dock-bottom: max(10px, calc(var(--ios-safe-bottom) - 18px))` (`16px` above screen bottom, `54px` capsule height) with Facebook/Safari-style scroll auto-hide and rubber-band bounce protection.
   - **Native SwiftUI iOS:** Use `ios-loon-kit.swift` (`TAppIOSPalette`, `TAppIOSThemeQuickStrip`, `.tAppMinimizeTabBarOnScroll()` on iOS 26 / `TAppIOSDockAutoHideController` + `TAppIOSSnugFloatingDock` on iOS 17–18). Always guard date/countdown formatting with finite-number checks to prevent `NaN` labels.
5. **Unsigned Sideload IPA & 1-Tap In-App Updater Standard (External Certificate Workflow — T-Sign / ESign / KSign / Feather / AltStore):**
   - **Unsigned IPA Packaging:** Build with `CODE_SIGNING_ALLOWED=NO`, remove `_CodeSignature` and `embedded.mobileprovision`, and keep **zero restricted entitlements** (no Push/App Groups/iCloud entitlements that fail under third-party distribution certs).
   - **Info.plist Signer Schemes:** Declare `LSApplicationQueriesSchemes`: `tsign`, `feather`, `altstore`, `esign`, `ksign`.
   - **Mac Companion LAN OTA Endpoints:** Expose token-authenticated endpoints (`X-<App>-Token` header or `?token=` query) on the Mac LAN server:
     - `GET /v1/app/update` → JSON manifest (`version`, `build`, `ipaSha256`, `ipaSize`, `downloadURL`, `repoURL`, `releaseNotes`).
     - `GET /v1/app/repo.json` → AltStore/Feather/T-Sign-compatible source JSON (also publish static `app-repo.json` in repo/Cloudflare fallback).
     - `GET /v1/app/latest.ipa` → streams local unsigned `.ipa` binary.
   - **iOS Native Update Downloader:** Download `.ipa` via `URLSession` with progress callbacks, verify ZIP magic (`PK\x03\x04`) + SHA-256 checksum before handoff, then present `UIActivityViewController` Share Sheet (universal install into ESign / KSign / T-Sign / Feather) alongside 1-tap OTA source deep-links (`tsign://source?url=...`, `feather://source/...`, `altstore://source?url=...`).

## Verification Gate
```bash
swift build || xcodebuild -scheme <Scheme> -configuration Debug build
codesign --verify --deep --strict "/Applications/<App>.app"
# Unsigned iOS IPA sanity check (must return 0 matches for _CodeSignature / mobileprovision):
unzip -l "<App>-iOS-unsigned.ipa" | grep -E "_CodeSignature|embedded\.mobileprovision" || echo "UNSIGNED_OK"
```
Read: `engines/swiftui-pro/SKILL.md` · `engines/swift-concurrency/SKILL.md` · `companions/t-app-macos-standards/SKILL.md` · `super-ui/companions/presets/cupertino-native-ios.md`
