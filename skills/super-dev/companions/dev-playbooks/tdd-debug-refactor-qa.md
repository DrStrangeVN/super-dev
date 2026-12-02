# Playbook: `tdd-debug-refactor-qa`

**Use when:** Planning complex features, hunting stubborn bugs, refactoring legacy modules cleanly, writing C4 architecture docs/ADRs, or prepping PRs/CI pipelines.

## Engineering Sequence
1. **Reproduce Before Fixing (`superpowers/systematic-debugging`):** write the minimal reproduction command or failing unit test FIRST. Trace root cause across boundaries before editing code.
2. **Red → Green → Refactor (`superpowers/test-driven-development`):** keep test assertions focused on real behavior, never mock away the bug you're fixing.
3. **Code Hygiene & CI (`addyosmani/code-review-and-quality`, `waza/skills/check`):** remove duplicated logic via clean helpers, preserve existing unrelated comments, keep functions short and shallow.
4. **Verification Before Claiming Done (`superpowers/verification-before-completion`):** run the exact build/test suite AFTER your last edit and cite observed command output.

Read: `engines/superpowers/skills/systematic-debugging/SKILL.md` · `engines/superpowers/skills/test-driven-development/SKILL.md` · `engines/addyosmani-skills/skills/code-review-and-quality/SKILL.md`
