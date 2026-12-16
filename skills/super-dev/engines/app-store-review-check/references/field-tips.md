# Field tips

Sources: developer blogs, Apple Developer Forums and vendor write-ups. This is **not**
Apple's own text — use it as a "risk signal", not a rule. For the exact rule, read the
current guidelines page. Evidence labels: OFFICIAL / DOCUMENTED CASE / OBSERVED PATTERN /
INFERENCE.

## App Review notes
- The notes field is where you talk directly to the reviewer. Write step by step rather
  than a one-line template; it reduces round-trips.
- For behavior that depends on location, hardware, Health data or an A/B test, attach a
  video recorded on a real device (App Review Information -> Attachment).
- List new features one by one (2.3.1a). Anything hidden is a risk under 2.5.19.
- Spell out the path to the purchase screen. Many apps fall into a 2.1 loop over "we
  could not find the IAP".

## "Information Needed" (2.1)
Common on new accounts and first apps; usually a business-model question. Answer each
question separately, in one reply:
1. Who uses the app?
2. What can users buy inside the app, and where?
3. Can they access content they bought elsewhere?
4. What is available without buying?

Answer on the same build, attach a screen recording if needed, then tap Resubmit.

## Metadata Rejected
Means the binary did not change. Fix the text in App Store Connect, reply in the same
thread, and resubmit with the same build. No new build is needed.

## Paywall (3.1.2 / 5.6)
- **Close or "continue free" button:** safest if visible in the first frame. Community
  reports put 1-2 seconds within tolerance; **3 seconds or more carries rejection risk**.
  Hiding it or making it tiny is treated as 5.6.
- **CTA text:** prefer "Subscribe for $X/week" or "Unlock for $X" over a vague "Continue".
  A button that just says "Continue" while a trial is active has shown up in 5.6
  rejections.
- **Trial toggle:** free-trial on/off toggles have been getting rejected. If you need a
  trial, offer it as a separate plan.
- **Price prominence:** the amount that will be billed must be the most prominent price;
  do not show a weekly equivalent larger than the annual charge.
- **Price before purchase:** the billed amount, the trial length, and the amount charged
  after the trial must be visible *before* the user starts the purchase flow (before they
  tap Subscribe). Revealing the price only on a final confirmation sheet, or hiding it
  until the last screen, is a 3.1.2 risk and reads as a dark pattern. A custom paywall that
  begins a purchase without showing a price anywhere is the clearest case; Apple's own
  `SubscriptionStoreView` / `StoreView` render the price for you.
- **Exit offer and back-to-back paywalls:** a grey area; there are 5.6 and 3.1.2 rejection
  examples. Do not open a second offer the instant the paywall closes.
- **Links:** EULA and Privacy must be both on the paywall and in the description. There
  are rejections for having them only inside the app.
- **IAP review screenshot:** without one, the IAP cannot be submitted.

## Rating prompt (5.6.1 / 5.6.3)
- Use only the system API (`AppStore.requestReview` / `SKStoreReviewController`); do not
  build your own star popup.
- **Do not ask during onboarding or first launch.** There are 5.6.3 rejections for this.
  Pick a happy moment: goal reached, game finished.
- Asking "Do you like the app?" and routing only happy users to a rating is review gating
  and is forbidden.
- A "Rate us" button can open the App Store page with `?action=write-review`.

## Pre-permission explainer screen (5.1.1(iv))
- An explainer screen is fine, but it must have a single button ("Continue" or "Next")
  and must always reach the system permission dialog.
- Do not label the button "Allow", and do not add a "Not now" that skips the system
  dialog. That counts as steering the user; there are rejections on location permission.
- If permission is denied, do not nag repeatedly; the app keeps working.

## 4.3
- The difference must be functional and in the core, not just visual. The reviewer has
  to see it.
- An update to a live app can also draw 4.3(b). In an appeal, put the approval history
  first, reply in the Resolution Center first, then ask for a senior review, and escalate
  to the App Review Board if needed.
- Appeal turnaround ranges from 1 day to 7 weeks; there is no guarantee.
- Resemblance to an app from a terminated account can also trigger 4.3(a): do not use
  purchased code or templates.

## Upcoming requirements (April 2027)
- **iPhone Duo screenshots (OFFICIAL, Apple Developer News id=kkphp5qo).** Starting April
  2027, every app or game submitted to App Store Connect must include iPhone Duo
  screenshots — even an app you have not changed for the Duo. The Duo set is *in addition*
  to your normal required iPhone screenshots, not a replacement; submitting them also adds
  an "optimized for iPhone Duo" badge to your product page. Uploads opened in October 2026.
  Apple named only the month, not a day — verify on the Upcoming Requirements page.
- **iOS 27 SDK (OFFICIAL, announced Sep 9, 2026).** From April 2027, iOS/iPadOS uploads
  must be built with the iOS 27 (and iPadOS 27) SDK or later — i.e. Xcode 27. Older
  toolchains are rejected at upload with no grace period (this is how the iOS 26 SDK rule
  worked from April 28, 2026). Build with the latest SDK, keep a launch screen, and adopt
  the scene-based life cycle. The deployment-target floor is reported differently across
  sources (iOS 13 vs iOS 15) — check Apple's page before relying on a number.

## Remote config / feature flags (2.3.1 / 2.5.2 / 2.5.19 / 3.1.2)
- There are recurring reports that remote config is a rejection trigger across many areas,
  so treat any remote flag as a risk, not a convenience:
  - **Bait-and-switch (2.3.1 / 3.1.2):** turning on a feature, a different paywall, or new
    UI that the reviewer never saw. Ship the reviewed state as the default and do not flip
    anything right after approval.
  - **Dormant feature (2.5.19):** a flag that gates code/screens shipped but hidden. Remove
    the code or turn the feature on and describe it.
  - **Downloaded code (2.5.2):** if a flag changes behavior by fetching logic or scripts,
    that edges toward the ban on executable code. Remote *data* is fine; remote *code* is
    not.
- In the review notes, list each remote flag and exactly what it controls, and state that
  the reviewed build is the default experience.

## General
- The wait can reach 2-3 weeks. Use expedited review only for genuine emergencies.
- A broken support URL is a rejection. Test links logged out, on a phone.
- App Privacy labels and the privacy manifest must match exactly what the binary does.

## Automated review (first pass)
- Apple runs an automated scan first. A rejection can arrive 30-40 minutes after
  submission; false alarms are common.
- **It guesses from the SDKs it sees:**
  - An attribution/analytics SDK -> it assumes "there are ads".
  - Firebase anonymous auth -> it says "there is a login, give a demo account or video".
- **Countermeasure:** say it plainly in the review notes: "No ads. No login or account.
  [SDK name] is used only for [purpose]." Explain why each SDK is there, one by one.
- If rejected, use the **Update Review** button in App Store Connect: you can add the
  information and keep the review going without resubmitting.
- Apple's email: if you resubmit without a meaningful change, you will be rejected again.
  Do not resubmit the same build for no reason.
- Timing (DOCUMENTED CASE): in one developer's sample of 64 decisions the median was ~73
  hours; some waited 2-4 weeks. Plan your launch accordingly.

## First-submission combined 4.3 + 4.2.6 rejection
- Title: "Guidelines 4.3 - Spam and 4.2.6 - App Generation Services". Common on first
  submissions during the wave of AI-generated apps.
- **4.2.6:** an app made with a template or app-generator service and not submitted by the
  content owner. If you ship your own product from your own account, say so in the notes:
  our own code, no ready-made template or app builder.
- Apple's follow-up questions — answer each separately and concretely:
  1. What does the app do?
  2. Who is the target user?
  3. What gap does it fill?
  4. Was it beta tested (TestFlight evidence)?
  5. Is it standalone, or part of a family of apps?
  6. Could it be another app's IAP or feature?
  7. Is there shared code or assets?
  8. Is there a shared SDK or template?
  9. Was it made for a client?
- Putting these answers in the review notes under an "About this app" heading on the first
  submission heads the problem off.
- UGC apps can also be rejected under 1.2: filter, report, block and contact details are
  required.

## Small lessons
- An iPhone-only app was rejected because it ran broken on iPad. Always open it once in
  iPad compatibility mode.
- Most common first-app mistakes: no Terms (EULA) link in the store description, and the
  subscription not added to the submission.
- Showing a big weekly price while billing the annual amount gets called out by users too.
  The billed amount must be the most prominent price.

## Age-rating questionnaire (newer fields)
Some newer declaration fields may have no flag in older tooling and must be written with
the raw App Store Connect API (booleans), e.g. `datingAndRelationships`, `sharedLocation`.
If you use a CLI such as `asc`:
```bash
ID=$(asc age-rating view --app <APP_ID> --output json | python3 -c "import sys,json;print(json.load(sys.stdin)['data']['id'])")
echo '{"data":{"type":"ageRatingDeclarations","id":"'$ID'","attributes":{"datingAndRelationships":false,"sharedLocation":false}}}' > age.json
asc api PATCH /v1/ageRatingDeclarations/$ID --body-file age.json --confirm --allow-unknown-path
```
Do not write the answers without the user's confirmation: "true" raises the rating
(dating = 18+).
