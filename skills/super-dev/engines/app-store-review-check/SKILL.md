---
name: app-store-review-check
description: Audits an iOS app against the App Store Review Guidelines before you submit (binary, permissions, IAP, privacy, store metadata, 4.3/2.1 risk), and builds a response plan when a rejection comes back. Use before submitting, when asked "is this ready for review", "why was this rejected", when an Apple rejection message is pasted, or for 4.3 / 2.1 / 5.x questions.
license: MIT
version: 1.1.0
---

# App Store Review Check

Goal: get a real app through review on the first try. No tricks: obfuscating code,
moving the same app to another account, or resubmitting an unchanged build are not
recommended and do not work.

Findings are **signals, not verdicts**. The static scan prefers a missed heuristic over
a noisy false accusation, so it under-reports on purpose. Every finding names a guideline
and, where it can, the file that triggered it, so a human can judge it. The submit
decision is always the user's.

**Severity:** `BLOCKER` (likely rejection), `WARNING` (risk, check it), `MANUAL` (a human
must look; the scanner cannot see it).

**Current rules are the source of truth.** The one authority is the live text at
https://developer.apple.com/app-store/review/guidelines/ . Everything in `references/` is
dated guidance; verify a guideline number there before you rely on it.

Optional: keep your own `references/rejection-log.md` (copy the `.template.md`). Past
rejections are the best predictor of the next one. Read it before each run.

## Mode A: pre-submission audit

0. Check whether the rules changed:
   ```bash
   python3 scripts/guideline_watch.py
   ```
   If it prints "CHANGED", read the new sections, update `references/field-tips.md` if
   needed, then run again with `--ack`.
1. Find the project folder, the latest build (.ipa, or the .app inside the .xcarchive)
   and the App Store Connect app id (from the project's own notes or docs).
2. Run the scanner (read-only, ~15-60s):
   ```bash
   python3 scripts/preflight.py \
     --project <dir> --app-bundle <X.ipa|X.app> \
     [--asc-app <APP_ID> --version <1.0>] \
     [--shots <screenshot root with <locale>/ subfolders> --shot-locales en-US,de] \
     [--compare-root <another of your project dirs> ...] \
     [--format text|json] [--fail-on never|blocker|warning]
   ```
   What it checks:
   - **Source:** permissions, placeholder text, IAP/Restore/Terms, account deletion,
     Sign in with Apple, ATT, privacy manifest, IPv4 literals, dormant features, review
     prompt in onboarding, paywall delay and CTA text, pre-permission screen, debug
     switches, remote flags, permission-string localization, cross-platform permission
     packages (React Native / Expo / Flutter).
   - **Build:** unused entitlements, unused frameworks, dev files that shipped in the
     bundle, ATS, launch screen.
   - **App Store Connect** (only with `--asc-app`, needs the `asc` CLI signed in):
     name/subtitle/keyword limits, explicit/brand/price/hype/platform words (every
     locale), that links open, name match, demo account, review-note sections, attached
     build, age-rating questions, IAP states and review screenshots, similar apps on the
     account.
   - **Images** (`--shots`): Vision OCR for price, "free", "#1", brand, explicit words and
     blank screens.
   - **4.3(a)** (`--compare-root`): byte-identical assets shared across your own apps.
   - `--format json` and `--fail-on` make it usable as a CI gate (exit 1 at/above the
     level).
2b. Draft the review notes:
   ```bash
   python3 scripts/review_notes.py --project <dir> --app-bundle <X.app> \
     --name "<Name>" --purchase-path "<Home -> ... -> paywall>"
   ```
   Fill the TODOs from the code. Verify every claim in the draft (retry button, EULA link
   in the description) against the code or ASC; delete anything you cannot verify. Do not
   write to ASC without showing the user first.
3. Check what the scanner cannot see:
   - Saturated category (4.3b): do the first launch and first 3 screenshots show your
     distinctive feature? Do the notes have a "What makes it different"?
   - Read the paywall screenshot/code: are price and period, the auto-renew sentence,
     Restore, Terms and Privacy, and the way to close it all visible? Is the price shown
     *before* the purchase flow (before Subscribe), not only on a final confirmation
     sheet (3.1.2)?
   - Are the screenshots actually screens from the app (2.3.3)?
   - Do the App Privacy labels match the SDKs (RevenueCat = Purchases + Identifiers)?
   - If there is user content, is there report/block/filter (1.2)?
4. Report in order: BLOCKERs first (file:line or field + fix), then WARNINGs, then MANUAL.
   Separate out the scanner's false alarms and say so.
5. Apply fixes only if the user asks. The submit decision is theirs.

## Mode B: when a rejection comes back

1. Record Apple's message verbatim: clause number, sentence, device, build.
2. Pick one path:
   - **FIX:** Apple is right -> root cause, change, new build number.
   - **CLARIFY:** the feature exists but they missed it -> step-by-step path, screenshot
     or video.
   - **APPEAL:** you comply and clarification did not work -> short, documented appeal.
   - **REQUEST INTERPRETATION:** the message is ambiguous -> one clear question.
3. Response draft (English, polite, one request):
   ```
   Thank you for reviewing version <V> (<BUILD>) under Guideline <N>.
   We <fixed the issue | would like to clarify>:
   1. <screen and control> 2. <step> 3. <expected result>
   <If FIX: root cause and change.>
   Please re-review build <BUILD>.
   ```
4. Put "For Guideline X we changed …" at the top of the review notes.
5. Add a row to your `references/rejection-log.md` and, if it is a new rule, to its
   "Standing rules".

If the binary did not change and only metadata was fixed, no new build is needed;
resubmit with the same build.

## Mode C: 4.3 (spam) analysis

Details: `references/guideline-4.3.md`.

- **4.3(a)** is for duplicate and template apps on an account. The fix is to merge them
  or document the source.
- **4.3(b)** is for apps that are not different enough in a saturated category; enforced
  harder since mid-2026. The fix is real product differentiation, not a long appeal.

Look at:
- Who the app is for and what job it does.
- 3-5 concrete flows competitors do not have.
- The first launch and first 3 screenshots.
- Originality of the icon and key art.
- Overlap with other apps on the account (and shared assets, via `--compare-root`).

## References

- `references/guideline-4.3.md`: 4.3 and 2.1 details and the "do not" list.
- `references/field-tips.md`: field tactics (review notes, Information Needed, Metadata
  Rejected, paywall delay/CTA, rating prompt, pre-permission screen). Read it in Mode A
  and Mode B.
- `references/rejection-log.template.md`: copy to `rejection-log.md` and keep your history.
- Prior art (MIT): `safaiyeh/app-store-review-skill`, `ElxMaj/app-store-review-skill`.
  Idea sources only; the source of truth is always the current guidelines page.
