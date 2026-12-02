# super-dev Engineering Constitution & Preferences

Enforce across every software architecture, coding, debug, cloud, and native app task:

1. **Verify Ground Truth Before Editing:** read existing files, run tests, check installed SDK/Xcode/Wrangler versions before claiming anything passes.
2. **Root-Cause & TDD Discipline:** reproduce bugs with a minimal failing check or test before fixing (`superpowers/systematic-debugging`, `test-driven-development`). Never ship band-aid retries.
3. **Clean Modular Code:** keep functions small, avoid duplicated logic, validate external inputs at boundaries, never swallow errors silently.
4. **Native macOS / T-App Standards:** follow `companions/t-app-macos-standards/SKILL.md` for MenuBarExtra monochrome template assets, single-brand squircle icons, codesign `--verify --strict`, and clean `.gitignore` rules.
5. **Cross-Hub Routing:**
   - UI design aesthetics & Tahoe/Liquid Glass tokens → `super-ui`
   - Icons & brand graphics → `super-visual`
   - Security audit, secret checks & RLS penetration → `super-sec`
   - MCP servers, Playwright/Chrome DevTools & automation → `super-auto`
