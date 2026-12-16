# Guideline 4.3 (Spam) and 2.1 — details

> Evidence labels used below: **OFFICIAL** = Apple's own text; **DOCUMENTED CASE** =
> a reproduced rejection reported by developers; **OBSERVED PATTERN** = recurring
> community observation; **INFERENCE** = reasoning, not confirmed. Treat anything
> that is not OFFICIAL as a risk signal, not a rule.

## 4.3: what is known

- **OFFICIAL:** 4.3(a) covers multiple bundle IDs of the same app and template
  variants. 4.3(b) (June 2026 wording): do not submit an app that is
  indistinguishable from something already common; in saturated categories, apps
  that are not updated or do not attract users may be removed.
- **DOCUMENTED CASE (rejection text):** similar binary, metadata and concept;
  similar apps across multiple accounts; problematic purchased template code.
- **INFERENCE:** very fast 4.3 rejections suggest an automated first pass. Apple's
  classifier is not public; do not present claims about hashing or embeddings as
  fact.
- **OFFICIAL (saturated-category examples Apple has named):** drinking and party
  games, horoscopes, flashlights, dating, Kama Sutra, fart sounds. If your app is
  in one of these, the difference must be obvious on the first screen.

## Difference fingerprint (fill this in for every new app)

| Dimension | Question |
|---|---|
| Audience & job | Is the one-liner "does Y for X person" clear? |
| Flows | Which 3-5 concrete flows do competitors not have? |
| First launch | Is the difference visible in the first 30 seconds? |
| Store page | Do the first 3 images and subtitle show the difference, or a generic promise? |
| Visuals | Are the icon and key art original (not template or stock)? |
| Portfolio | Does another app on your account do this same job? |
| Source | If a template or generator service was used, is its license and your transformation documented? |

## Do not

- Obfuscate code to get past the similarity check.
- Move an unchanged app to another account.
- Resubmit an unchanged build over and over.
- Change only the color or name and call it "different".

## 4.3 response package

Built only from evidence that actually exists:

1. One-sentence purpose and target audience.
2. A concrete flow-by-flow comparison table vs. competitors (features, not adjectives).
3. First-launch and product-page screenshots, or a 30-60 second video.
4. What changed in the new build.
5. A single, clear request: re-review or clarification.

Say "written from scratch" only if your git history actually shows it.

## 2.1: the reviewer's environment

- **OFFICIAL:** more than 40% of unresolved issues are 2.1.
- Even an iPhone-only app can open on iPad in compatibility mode.
- Sandbox IAP products may not load; the paywall must not be blank — show a "Retry".
- It must work on IPv6 and on a slow connection.
- The app must keep working when every permission is denied.
- If there is a login, provide a working demo account; if there is no login, set the
  demo-account field to **false**.
- Your backend must stay up during review.
- Debug flags must be off in the Release build; files like CLAUDE.md, .env or .p8
  must not ship inside the bundle.
