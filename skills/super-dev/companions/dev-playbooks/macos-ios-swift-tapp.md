# Playbook: `macos-ios-swift-tapp`

**Use when:** Building native macOS or iOS applications (Swift 6, SwiftUI, MenuBarExtra, SwiftData, Xcode/SPM) — especially Trí's **`T-App`** suite.

## Engineering Sequence
1. **Strict Swift 6 Concurrency (`engines/swift-concurrency/SKILL.md`):** annotate UI view models cleanly with `@MainActor`, keep background I/O/network in `actor` or `Sendable` tasks, avoid `@unchecked Sendable` hacks.
2. **Modern SwiftUI (`engines/swiftui-pro/SKILL.md`):** use `@Observable` over legacy `ObservableObject`, avoid side-effects inside `body`, keep NavigationSplitView / MenuBarExtra state minimal & responsive.
3. **MenuBar & Brand Discipline (`companions/t-app-macos-standards/SKILL.md`):** draw 18pt pure-black monochrome MenuBar icons (`NSImage.isTemplate = true`), embed matching `AppIcon.icns`/`Assets.car` into `Contents/Resources`, re-sign cleanly after bundle edits.

## Verification Gate
```bash
swift build || xcodebuild -scheme <Scheme> -configuration Debug build
codesign --verify --deep --strict "/Applications/<App>.app"
```
Read: `engines/swiftui-pro/SKILL.md` · `engines/swift-concurrency/SKILL.md` · `companions/t-app-macos-standards/SKILL.md`
