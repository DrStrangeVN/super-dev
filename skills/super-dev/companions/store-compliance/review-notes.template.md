# App Review Notes & Google Play App Access Templates

> **Hard Limits & Anti-Rejection Guardrails:**
> - **Apple App Store Connect Review Notes:** tối đa **4,000 ký tự** (vượt quá API trả về HTTP 409).
> - **Google Play Console App Access Instructions:** tiếng Anh, tối đa **500 ký tự**.
> - **TUYỆT ĐỐI KHÔNG VIẾT** các cụm từ kích hoạt từ chối Guideline 4.2: `"small"`, `"niche"`, `"few dozen"`, `"invite-only"`, `"not mass-market"`, `"private group"`, `"closed community"`, `"for a specific community"`.
> - Luôn mô tả rõ phần tính năng công khai hoạt động **không cần tài khoản** (nếu có) và chỉ ra chính xác đường bấm tới mọi màn hình trả phí / behind-login.

---

## 1. Apple App Store — Notes for Review (<= 4,000 chars)

```text
APP OVERVIEW & CORE VALUE
[App Name] is a [category] application open to all users globally. Users can [core value proposition in 1-2 plain sentences] directly on-device [and sync optionally via cloud]. [If guest/no-account flow exists: Core browsing/preview features work immediately without creating an account.]

DEMO ACCOUNT (NO 2FA / LIVE PRODUCTION BACKEND)
- Email / Username: review@yourdomain.com
- Password: [active strong password]
- 2FA / OTP: Disabled for this review account.
- Backend status: Connected to live production environment with fresh pre-seeded sample data.

STEP-BY-STEP WALKTHROUGH
1. Launch app -> [first screen behavior].
2. Sign in using the demo account above (or tap "Continue as Guest" to explore public features).
3. Core feature: Tap [Tab/Button A] -> [action] -> [expected visible outcome].
4. In-App Purchase & Restore: Tap [Settings / Upgrade] -> view localized pricing, billing cycle, Terms & Privacy links -> test purchase via Sandbox -> tap "Restore Purchases".
5. Account Deletion: Tap [Settings] -> [Account] -> [Delete Account] -> re-authenticate -> confirm permanent immediate deletion (all user records & sessions revoked immediately; no email/web redirect required).
6. [If UGC exists]: Tap the visible "⋯" button on any post/message/comment to Report or Block (two-way block; automated server-side filtering active; moderation SLA < 24h via support@yourdomain.com).
7. [If AI features exist]: Before any user data leaves the device to [AI Provider Name], an explicit consent modal discloses the provider and exact data types shared.

WATCH / IPAD / SECONDARY TARGETS (IF APPLICABLE)
- [Specify exact sign-in or companion flow on iPad / Apple Watch / macOS so reviewer does not get stuck.]

THIRD-PARTY SERVICES & SDKS
- Auth / Database: [e.g., Supabase / Firebase Auth]
- Payments: Apple StoreKit 2 [via RevenueCat / direct]
- AI Processing (if any): [e.g., OpenAI API / Gemini API — user consent requested prior to transmission; zero training on user data]
- Analytics / Crash Reporting: [e.g., Sentry / TelemetryDeck — matches App Privacy declarations]

SCREEN RECORDING (REAL DEVICE)
Full unedited walkthrough recorded on a physical [iPhone / iPad model] running [iOS version]:
https://[public-direct-link-to-walkthrough-video]

REGULATORY / REGIONAL NOTES (IF APPLICABLE)
- [Note any storefront restrictions, Vietnam Decree 147 age rating compliance, or licenses if regulated.]
```

---

## 2. Google Play Console — App Access Instructions (English, <= 500 chars)

```text
All features can be tested with the live demo account (2FA disabled):
Email: review@yourdomain.com
Password: [password]

Steps:
1. Open app and tap "Sign In with Email".
2. Enter the credentials above (no OTP/2FA prompt).
3. Core workflow: [Tab A -> Action B].
4. Subscriptions: [Settings -> Upgrade] (Google Play Billing).
5. In-app account deletion: [Settings -> Account -> Delete Account]. Public web deletion URL is live at https://yourdomain.com/delete-account.
```

---

## 3. Resolution Center / Appeal Response Template (When Rejected)

```text
Hello App Review Team,

Thank you for the detailed feedback regarding Guideline [X.Y.Z] on build [version (build)].

ROOT CAUSE IDENTIFIED
- [State the exact technical or metadata root cause plainly in 1-2 sentences — never guess or deflect.]

CHANGES MADE IN BUILD [new version (new build)]
1. [Exact code/UI/metadata fix #1 + screen location]
2. [Exact code/UI/metadata fix #2 + verification result on physical device]

VERIFICATION & EVIDENCE
- Verified on physical [device model] running [OS version] with clean install.
- Attached / linked screen recording demonstrating the fixed flow end-to-end: [link]
- Demo account remains active (no 2FA): review@yourdomain.com

Please let us know if any additional clarification is needed.
```
