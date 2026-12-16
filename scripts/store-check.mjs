#!/usr/bin/env node
// language: JavaScript (Node.js ESM), file: scripts/store-check.mjs, target: macOS/Linux CLI
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SKILL_ROOT = path.join(ROOT, "skills/super-dev");
const READINESS_TEMPLATE = path.join(SKILL_ROOT, "companions/store-compliance/app-review-readiness.template.json");
const NOTES_TEMPLATE = path.join(SKILL_ROOT, "companions/store-compliance/review-notes.template.md");
const UPSTREAM_GUARD = path.join(SKILL_ROOT, "engines/app-store-compliance/hooks/app-store-compliance-guard.sh");

const SKIP_DIRS = new Set([
  ".git", "node_modules", "Pods", ".build", "DerivedData", "build", "dist", ".next", ".expo",
  ".dart_tool", ".pub-cache", "target", "__pycache__", ".venv", "venv", "coverage", ".gradle",
  "Carthage", "vendor", "engines", ".turbo", ".cache",
]);

const CODE_EXTS = new Set([
  ".swift", ".m", ".mm", ".h", ".kt", ".kts", ".java", ".dart", ".ts", ".tsx", ".js", ".jsx",
  ".plist", ".xcprivacy", ".pbxproj", ".xml", ".gradle", ".json", ".xcconfig", ".yaml", ".yml", ".strings", ".arb", ".toml",
]);

const TEST_PATH_RE = /(?:^|\/)(?:__tests__|tests?|spec|specs|mocks?|fixtures?|e2e|androidTest|iosTest|[A-Za-z0-9_-]*(?:UI)?Tests?)(?:\/|$)|\.(?:test|spec)\.[^.]+$/i;
const SEVERITY_RANK = { BLOCKER: 4, HIGH: 3, WARNING: 2, INFO: 1 };

function parseArgs(argv) {
  const opts = {
    target: "",
    platform: "all",
    json: false,
    initReadiness: false,
    failOn: "blocker",
    selfTest: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--platform" || a === "-p") opts.platform = (argv[++i] || "all").toLowerCase();
    else if (a === "--fail-on") opts.failOn = (argv[++i] || "blocker").toLowerCase();
    else if (a === "--json") opts.json = true;
    else if (a === "--init-readiness") opts.initReadiness = true;
    else if (a === "--self-test") opts.selfTest = true;
    else if (a === "--help" || a === "-h") opts.help = true;
    else if (!a.startsWith("-") && !opts.target) opts.target = a;
  }
  return opts;
}

function walkFiles(rootDir, maxFiles = 4000) {
  const results = [];
  const stack = [rootDir];
  while (stack.length > 0 && results.length < maxFiles) {
    const dir = stack.pop();
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const ent of entries) {
      if (ent.isSymbolicLink()) continue;
      const full = path.join(dir, ent.name);
      const rel = path.relative(rootDir, full).replace(/\\/g, "/");
      if (ent.isDirectory()) {
        if (!SKIP_DIRS.has(ent.name)) stack.push(full);
      } else if (ent.isFile()) {
        results.push({ full, rel, name: ent.name, ext: path.extname(ent.name).toLowerCase() });
      }
    }
  }
  return results;
}

function readSafe(filePath, maxBytes = 512 * 1024) {
  try {
    const st = fs.statSync(filePath);
    if (st.size > maxBytes) return "";
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return "";
  }
}

function findLine(text, regex) {
  const m = regex.exec(text);
  if (!m) return 1;
  return text.slice(0, m.index).split(/\r?\n/).length;
}

function detectProject(rootDir, files) {
  const rels = files.map((f) => f.rel);
  const names = new Set(files.map((f) => f.name));
  const pkgFile = files.find((f) => f.rel === "package.json");
  let pkg = null;
  if (pkgFile) {
    try { pkg = JSON.parse(readSafe(pkgFile.full)); } catch { pkg = null; }
  }
  const deps = { ...(pkg?.dependencies || {}), ...(pkg?.devDependencies || {}) };
  const hasIos =
    rels.some((r) => r.endsWith(".xcodeproj/project.pbxproj") || r.endsWith("Info.plist") || r.endsWith("Package.swift") || r.endsWith("Podfile")) ||
    Boolean(deps.expo || deps["react-native"] || deps["@capacitor/ios"] || names.has("pubspec.yaml"));
  const hasAndroid =
    rels.some((r) => r.endsWith("AndroidManifest.xml") || r.endsWith("build.gradle") || r.endsWith("build.gradle.kts")) ||
    Boolean(deps.expo || deps["react-native"] || deps["@capacitor/android"] || names.has("pubspec.yaml"));

  const frameworks = [];
  if (deps.expo) frameworks.push("expo");
  if (deps["react-native"]) frameworks.push("react-native");
  if (names.has("pubspec.yaml")) frameworks.push("flutter");
  if (deps["@capacitor/core"] || names.has("capacitor.config.ts") || names.has("capacitor.config.json")) frameworks.push("capacitor");
  if (rels.some((r) => r.endsWith("tauri.conf.json"))) frameworks.push("tauri");
  if (rels.some((r) => r.endsWith(".swift"))) frameworks.push("swift");
  if (rels.some((r) => r.endsWith(".kt") || r.endsWith(".java"))) frameworks.push("kotlin-java");

  return { hasIos, hasAndroid, frameworks, pkg, deps };
}

function checkReadinessFile(rootDir) {
  const readinessPath = path.join(rootDir, ".app-review-readiness.json");
  const out = {
    exists: false,
    path: readinessPath,
    checkedOn: null,
    stale: false,
    enforce: false,
    counts: { pass: 0, fail: 0, na: 0, todo: 0 },
    issues: [],
  };
  if (!fs.existsSync(readinessPath)) return out;
  out.exists = true;
  let data;
  try {
    data = JSON.parse(fs.readFileSync(readinessPath, "utf8"));
  } catch (err) {
    out.issues.push({
      id: "READINESS-INVALID-JSON",
      platform: "shared",
      severity: "BLOCKER",
      guideline: "Manual Readiness Gate",
      file: ".app-review-readiness.json",
      line: 1,
      detail: `Cannot parse .app-review-readiness.json: ${err.message}`,
      fix: "Fix JSON syntax or regenerate via super-dev-store-check --init-readiness.",
    });
    return out;
  }

  out.enforce = Boolean(data.enforce);
  out.checkedOn = typeof data.checked_on === "string" ? data.checked_on : null;
  if (!out.checkedOn || !/^\d{4}-\d{2}-\d{2}$/.test(out.checkedOn)) {
    out.issues.push({
      id: "READINESS-DATE-MISSING",
      platform: "shared",
      severity: "WARNING",
      guideline: "Manual Readiness Gate",
      file: ".app-review-readiness.json",
      line: 1,
      detail: "checked_on is missing or not YYYY-MM-DD.",
      fix: "Set checked_on to today's date after testing the current release build.",
    });
  } else {
    const ageDays = Math.floor((Date.now() - Date.parse(out.checkedOn + "T00:00:00Z")) / 86400000);
    if (ageDays > 30 || ageDays < -1) {
      out.stale = true;
      out.issues.push({
        id: "READINESS-STALE",
        platform: "shared",
        severity: "WARNING",
        guideline: "Manual Readiness Gate",
        file: ".app-review-readiness.json",
        line: 1,
        detail: `checked_on (${out.checkedOn}) is ${ageDays > 30 ? `${ageDays} days old (>30d)` : "in the future"}.`,
        fix: "Re-verify manual checks on the current release build and update checked_on.",
      });
    }
  }

  const checks = data.checks && typeof data.checks === "object" ? data.checks : {};
  const notes = data.notes && typeof data.notes === "object" ? data.notes : {};
  const neverNa = new Set(["privacy_declarations_match_runtime", "privacy_policy_live_200"]);

  for (const [k, rawVal] of Object.entries(checks)) {
    const val = String(rawVal || "").toLowerCase().trim();
    if (val === "pass") out.counts.pass += 1;
    else if (val === "fail") {
      out.counts.fail += 1;
      out.issues.push({
        id: "READINESS-CHECK-FAIL",
        platform: "shared",
        severity: "BLOCKER",
        guideline: "Manual Readiness Gate",
        file: ".app-review-readiness.json",
        line: 1,
        detail: `Manual check "${k}" is marked FAIL.`,
        fix: notes[k] || `Resolve "${k}" on a physical device and update to "pass".`,
      });
    } else if (val === "n/a") {
      out.counts.na += 1;
      if (neverNa.has(k)) {
        out.issues.push({
          id: "READINESS-NA-FORBIDDEN",
          platform: "shared",
          severity: "BLOCKER",
          guideline: "Apple 5.1.1 / Play Data Safety",
          file: ".app-review-readiness.json",
          line: 1,
          detail: `"${k}" cannot be marked n/a — every submitted app requires it.`,
          fix: `Verify "${k}" and set to "pass".`,
        });
      } else if (!notes[k] || String(notes[k]).trim().length < 5) {
        out.issues.push({
          id: "READINESS-NA-NO-REASON",
          platform: "shared",
          severity: "WARNING",
          guideline: "Manual Readiness Gate",
          file: ".app-review-readiness.json",
          line: 1,
          detail: `"${k}" is marked n/a without a reason under notes.`,
          fix: `Add a one-line justification in notes["${k}"].`,
        });
      }
    } else {
      out.counts.todo += 1;
      if (out.enforce) {
        out.issues.push({
          id: "READINESS-TODO-ENFORCED",
          platform: "shared",
          severity: "BLOCKER",
          guideline: "Manual Readiness Gate (enforce=true)",
          file: ".app-review-readiness.json",
          line: 1,
          detail: `Manual check "${k}" is still "${val || "empty"}" while enforce=true.`,
          fix: `Verify "${k}" and mark "pass" (or "n/a" with reason).`,
        });
      }
    }
  }
  return out;
}

export function scanAppProject(targetDir, opts = {}) {
  const rootDir = path.resolve(targetDir || process.cwd());
  if (!fs.existsSync(rootDir)) throw new Error(`Path not found: ${rootDir}`);
  const platformOpt = (opts.platform || "all").toLowerCase();

  const files = walkFiles(rootDir);
  const project = detectProject(rootDir, files);
  const runIos = (platformOpt === "all" || platformOpt === "ios") && (project.hasIos || platformOpt === "ios");
  const runAndroid = (platformOpt === "all" || platformOpt === "android") && (project.hasAndroid || platformOpt === "android");

  const findings = [];
  const add = (item) => findings.push(item);

  // Load non-test source files for cross-file signal scanning
  const prodCode = [];
  for (const f of files) {
    if (!CODE_EXTS.has(f.ext)) continue;
    if (TEST_PATH_RE.test(f.rel)) continue;
    const content = readSafe(f.full);
    if (!content) continue;
    prodCode.push({ ...f, content });
  }

  // Flag committed signing material inside repo root/tree
  for (const f of files) {
    if (/\.(keystore|jks|p12|mobileprovision)$/i.test(f.name)) {
      add({
        id: "SHARED-SIGNING-FILE-IN-REPO",
        platform: "shared",
        severity: "BLOCKER",
        guideline: "Release Security / Signing Hygiene",
        file: f.rel,
        line: 1,
        detail: `Signing credential file (${f.name}) found inside project directory.`,
        fix: "Move keystores, .p12, and provisioning profiles outside the repo and ignore them in .gitignore / .easignore.",
      });
    }
  }

  // --- SHARED SIGNALS ---
  let hasAccountCreate = false;
  let hasAccountDelete = false;
  let hasThirdPartyAi = false;
  let hasAiConsent = false;
  let hasExtPayment = false;
  let hasStorefrontGate = false;
  let hasThinWebView = false;
  let extPaymentRef = null;
  let aiCallRef = null;
  let accountCreateRef = null;
  let webViewRef = null;

  const localhostRe = /\bhttps?:\/\/(?:localhost|127\.0\.0\.1|10\.0\.2\.2)(?::\d+)?\b/i;
  const testKeyRe = /\b(?:pk_test_|sk_test_|rk_test_|whsec_test_)[A-Za-z0-9_]{8,}\b/;
  const placeholderRe = /\b(?:lorem ipsum|coming soon|todo:\s*replace|placeholder text)\b/i;
  const hardCancelRe = /\b(?:call|email|write|mail)\s+(?:us\s+)?to\s+cancel\b|\bcancel\s+(?:by\s+phone|by\s+mail|in\s+person)\b/i;
  const extPayRe = /\b(?:checkout\.stripe\.com|buy\.stripe\.com|paypal\.com\/checkout|paddle\.com|lemonsqueezy\.com|gumroad\.com)\b/i;
  const aiHostRe = /\b(?:api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis\.com|openrouter\.ai|api\.replicate\.com)\b/i;
  const aiConsentRe = /\b(?:ai_consent|aiConsent|thirdPartyAiConsent|aiDisclosure|consentToAi|dataSharingConsent)\b/i;
  const acctCreateRe = /\b(?:createUserWithEmailAndPassword|signUp|auth\.signUp|createUser|registerUser)\s*\(/;
  const acctDeleteRe = /\b(?:deleteAccount|deleteUser|delete_account|delete-account|removeAccount)\b/i;

  for (const f of prodCode) {
    const isSource = [".swift", ".m", ".mm", ".kt", ".java", ".dart", ".ts", ".tsx", ".js", ".jsx"].includes(f.ext);
    const isStrings = [".strings", ".arb", ".json", ".xml"].includes(f.ext) && !f.name.endsWith("lock.json");

    if (isSource && localhostRe.test(f.content)) {
      const line = findLine(f.content, localhostRe);
      if (!/__DEV__|#if\s+DEBUG|BuildConfig\.DEBUG|kDebugMode/i.test(f.content)) {
        add({
          id: "SHARED-LOCALHOST-URL",
          platform: "shared",
          severity: "HIGH",
          guideline: "Apple 2.1 / Play App Completeness",
          file: f.rel,
          line,
          detail: "Hardcoded localhost/127.0.0.1/10.0.2.2 URL without debug-only guard.",
          fix: "Inject production HTTPS endpoints via Release build configs / env vars.",
        });
      }
    }

    if (isSource && testKeyRe.test(f.content)) {
      add({
        id: "SHARED-TEST-API-KEY",
        platform: "shared",
        severity: "BLOCKER",
        guideline: "Apple 2.1 / Play Release Security",
        file: f.rel,
        line: findLine(f.content, testKeyRe),
        detail: "Test payment/API key prefix (pk_test_/sk_test_/rk_test_) found in production code.",
        fix: "Remove hardcoded test keys and load live credentials via runtime config.",
      });
    }

    if ((isSource || isStrings) && placeholderRe.test(f.content)) {
      add({
        id: "SHARED-PLACEHOLDER-COPY",
        platform: "shared",
        severity: "WARNING",
        guideline: "Apple 2.1 / Play Store Metadata Quality",
        file: f.rel,
        line: findLine(f.content, placeholderRe),
        detail: "Placeholder text ('Lorem ipsum' / 'Coming soon') detected in production files.",
        fix: "Remove placeholder copy and incomplete features before submission.",
      });
    }

    if ((isSource || isStrings) && hardCancelRe.test(f.content)) {
      add({
        id: "SHARED-HARD-CANCEL-COPY",
        platform: "shared",
        severity: "HIGH",
        guideline: "FTC ROSCA / EU Directive 2023/2673 / Apple 3.1.2",
        file: f.rel,
        line: findLine(f.content, hardCancelRe),
        detail: "Subscription copy instructs users to call/email/write to cancel.",
        fix: "Provide self-serve cancellation / EU 14-day withdrawal action directly in-app or account page.",
      });
    }

    if (isSource && extPayRe.test(f.content)) {
      hasExtPayment = true;
      if (!extPaymentRef) extPaymentRef = { file: f.rel, line: findLine(f.content, extPayRe) };
    }
    if (isSource && /\b(?:Storefront\.current|SKPaymentQueue|storefront|countryCode)\b/.test(f.content)) {
      hasStorefrontGate = true;
    }
    if (isSource && aiHostRe.test(f.content)) {
      hasThirdPartyAi = true;
      if (!aiCallRef) aiCallRef = { file: f.rel, line: findLine(f.content, aiHostRe) };
    }
    if ((isSource || isStrings) && aiConsentRe.test(f.content)) hasAiConsent = true;
    if (isSource && acctCreateRe.test(f.content)) {
      hasAccountCreate = true;
      if (!accountCreateRef) accountCreateRef = { file: f.rel, line: findLine(f.content, acctCreateRe) };
    }
    if (isSource && acctDeleteRe.test(f.content)) hasAccountDelete = true;
    if (isSource && /\b(?:WKWebView|WebView\(|InAppWebView)\b/.test(f.content)) {
      hasThinWebView = true;
      if (!webViewRef) webViewRef = { file: f.rel, line: findLine(f.content, /\b(?:WKWebView|WebView\(|InAppWebView)\b/) };
    }
  }

  if (hasAccountCreate && !hasAccountDelete) {
    add({
      id: "SHARED-ACCOUNT-DELETION-MISSING",
      platform: "shared",
      severity: "BLOCKER",
      guideline: "Apple 5.1.1(v) / Google Play Account Deletion Policy",
      file: accountCreateRef.file,
      line: accountCreateRef.line,
      detail: "Account creation flow detected with no in-app account deletion handler found.",
      fix: "Add immediate permanent in-app account deletion (plus a live HTTP 200 web deletion URL for Google Play).",
    });
  }

  if (hasExtPayment && !hasStorefrontGate) {
    add({
      id: "SHARED-EXTERNAL-PAYMENT-UNGATED",
      platform: "shared",
      severity: "BLOCKER",
      guideline: "Apple 3.1.1 / Google Play Payments Policy",
      file: extPaymentRef.file,
      line: extPaymentRef.line,
      detail: "External checkout URL (Stripe/PayPal/Paddle/Gumroad) detected without storefront country gating.",
      fix: "Route digital goods via StoreKit / Google Play Billing, or gate external purchase links strictly to eligible storefronts with required entitlements.",
    });
  }

  if (hasThirdPartyAi && !hasAiConsent) {
    add({
      id: "SHARED-THIRD-PARTY-AI-CONSENT",
      platform: "shared",
      severity: "HIGH",
      guideline: "Apple 5.1.2(i) (Nov 2025) / EU AI Act Art. 50 (Aug 2026)",
      file: aiCallRef.file,
      line: aiCallRef.line,
      detail: "Direct third-party AI API call detected without an obvious consent/disclosure symbol.",
      fix: "Show an explicit consent modal naming the AI provider and exact data types before transmitting personal data, and add EU AI interaction disclosure.",
    });
  }

  if (hasThinWebView && prodCode.filter((f) => [".swift", ".kt", ".dart", ".tsx"].includes(f.ext)).length <= 4) {
    add({
      id: "SHARED-THIN-WEBVIEW-RISK",
      platform: "shared",
      severity: "WARNING",
      guideline: "Apple 4.2 Minimum Functionality",
      file: webViewRef.file,
      line: webViewRef.line,
      detail: "Small project primarily using WebView — high Guideline 4.2 thin-wrapper rejection risk.",
      fix: "Add genuine native navigation, offline support, widgets, or native device capabilities.",
    });
  }

  // Expo standalone .env trap
  if (project.frameworks.includes("expo")) {
    const gitignore = readSafe(path.join(rootDir, ".gitignore"));
    const easJson = readSafe(path.join(rootDir, "eas.json"));
    if (/^\.env$/m.test(gitignore) && easJson && !/"env"\s*:/.test(easJson)) {
      add({
        id: "SHARED-EXPO-ENV-MISSING-EAS",
        platform: "shared",
        severity: "WARNING",
        guideline: "Standalone Build Stability (Apple 2.1 / Play Crash)",
        file: "eas.json",
        line: 1,
        detail: ".env is gitignored and eas.json has no env block — standalone builds may crash on launch with empty env vars.",
        fix: "Configure production environment variables in eas.json or EAS Secrets and verify on a real device.",
      });
    }
  }

  // --- iOS / APPLE APP STORE CHECKS ---
  if (runIos) {
    const infoPlists = prodCode.filter((f) => f.name === "Info.plist");
    const appJson = prodCode.find((f) => f.rel === "app.json");
    const privacyManifests = prodCode.filter((f) => f.name === "PrivacyInfo.xcprivacy");
    const pbxprojs = prodCode.filter((f) => f.name === "project.pbxproj");
    const iosMergedConfig = [...infoPlists, ...(appJson ? [appJson] : [])].map((f) => f.content).join("\n");

    // 1. ATS NSAllowsArbitraryLoads
    for (const pl of infoPlists) {
      if (/<key>NSAllowsArbitraryLoads<\/key>\s*<true\s*\/>/i.test(pl.content)) {
        add({
          id: "IOS-ATS-ARBITRARY-LOADS",
          platform: "ios",
          severity: "HIGH",
          guideline: "Apple App Transport Security (ATS)",
          file: pl.rel,
          line: findLine(pl.content, /NSAllowsArbitraryLoads/),
          detail: "NSAllowsArbitraryLoads is globally enabled in Info.plist.",
          fix: "Remove NSAllowsArbitraryLoads (or set <false/>) and use HTTPS, scoping any unavoidable HTTP host under NSExceptionDomains.",
        });
      }
      if (!/ITSAppUsesNonExemptEncryption/.test(pl.content) && !(appJson && /usesNonExemptEncryption/.test(appJson.content))) {
        add({
          id: "IOS-EXPORT-COMPLIANCE-MISSING",
          platform: "ios",
          severity: "WARNING",
          guideline: "Apple Export Compliance",
          file: pl.rel,
          line: 1,
          detail: "ITSAppUsesNonExemptEncryption key missing from Info.plist.",
          fix: "Add <key>ITSAppUsesNonExemptEncryption</key><false/> if using only standard OS HTTPS/TLS.",
        });
      }
      // Vague usage descriptions (<18 chars)
      const descRe = /<key>(NS[A-Za-z]+UsageDescription)<\/key>\s*<string>([^<]*)<\/string>/g;
      let dm;
      while ((dm = descRe.exec(pl.content)) !== null) {
        const val = dm[2].trim();
        if (val.length < 18 || /^(?:needed|required|access|camera|photos|location|todo|test)\.?$/i.test(val)) {
          add({
            id: "IOS-PLIST-VAGUE-PURPOSE",
            platform: "ios",
            severity: "HIGH",
            guideline: "Apple 5.1.1(ii) / ITMS-90683",
            file: pl.rel,
            line: pl.content.slice(0, dm.index).split(/\r?\n/).length,
            detail: `${dm[1]} has a vague or too-short description ("${val}").`,
            fix: "Describe the exact user-facing feature requiring this permission (e.g., 'Used to scan receipts and attach photos to expenses').",
          });
        }
      }
    }

    // 2. Permission API usage vs Info.plist keys
    const permRules = [
      { key: "NSCameraUsageDescription", name: "Camera", api: /\b(?:AVCaptureDevice|UIImagePickerController\.SourceType\.camera|expo-camera|react-native-vision-camera|image_picker)\b/ },
      { key: "NSMicrophoneUsageDescription", name: "Microphone", api: /\b(?:AVAudioRecorder|AVAudioSession|requestRecordPermission|SFSpeechRecognizer)\b/ },
      { key: "NSPhotoLibraryUsageDescription", name: "Photo Library", api: /\b(?:PHPhotoLibrary|expo-media-library)\b/ },
      { key: "NSLocationWhenInUseUsageDescription", name: "Location", api: /\b(?:CLLocationManager|requestWhenInUseAuthorization|expo-location|geolocator)\b/ },
      { key: "NSUserTrackingUsageDescription", name: "App Tracking Transparency", api: /\b(?:ATTrackingManager|requestTrackingAuthorization|expo-tracking-transparency)\b/ },
      { key: "NSFaceIDUsageDescription", name: "Face ID", api: /\b(?:LAContext|biometryType|expo-local-authentication|local_auth)\b/ },
    ];
    for (const rule of permRules) {
      const hit = prodCode.find((f) => [".swift", ".m", ".mm", ".ts", ".tsx", ".js", ".dart"].includes(f.ext) && rule.api.test(f.content));
      if (hit && infoPlists.length > 0 && !iosMergedConfig.includes(rule.key)) {
        add({
          id: `IOS-MISSING-${rule.key}`,
          platform: "ios",
          severity: "BLOCKER",
          guideline: "Apple 5.1.1(ii) / ITMS-90683",
          file: hit.rel,
          line: findLine(hit.content, rule.api),
          detail: `${rule.name} API used in code, but ${rule.key} is missing from Info.plist / app.json.`,
          fix: `Add a specific ${rule.key} entry to Info.plist (bare workflow: edit Info.plist directly, not only app.json).`,
        });
      }
    }

    // 3. Required Reason APIs vs PrivacyInfo.xcprivacy (ITMS-91053)
    const reqReasonRules = [
      { cat: "NSPrivacyAccessedAPICategoryUserDefaults", code: "CA92.1", re: /\b(?:UserDefaults|NSUserDefaults|@AppStorage)\b/ },
      { cat: "NSPrivacyAccessedAPICategoryFileTimestamp", code: "C617.1", re: /\b(?:contentModificationDateKey|creationDateKey|fileModificationDate|attributesOfItem\(atPath)\b/ },
      { cat: "NSPrivacyAccessedAPICategorySystemBootTime", code: "35F9.1", re: /\b(?:systemUptime|mach_absolute_time|ProcessInfo\.processInfo\.systemUptime)\b/ },
      { cat: "NSPrivacyAccessedAPICategoryDiskSpace", code: "E174.1", re: /\b(?:volumeAvailableCapacityKey|volumeAvailableCapacityForImportantUsageKey|systemFreeSize)\b/ },
    ];
    const usedCats = [];
    for (const rr of reqReasonRules) {
      const hit = prodCode.find((f) => [".swift", ".m", ".mm"].includes(f.ext) && rr.re.test(f.content));
      if (hit) usedCats.push({ ...rr, hit });
    }
    if (usedCats.length > 0) {
      if (privacyManifests.length === 0) {
        add({
          id: "IOS-PRIVACY-MANIFEST-MISSING",
          platform: "ios",
          severity: "BLOCKER",
          guideline: "Apple ITMS-91053 (Privacy Manifest)",
          file: usedCats[0].hit.rel,
          line: findLine(usedCats[0].hit.content, usedCats[0].re),
          detail: `Required Reason APIs detected (${usedCats.map((c) => c.cat).join(", ")}) with no PrivacyInfo.xcprivacy file.`,
          fix: "Create PrivacyInfo.xcprivacy declaring each NSPrivacyAccessedAPICategory* + approved reason code and include it in Copy Bundle Resources.",
        });
      } else {
        const pmContent = privacyManifests.map((m) => m.content).join("\n");
        for (const uc of usedCats) {
          if (!pmContent.includes(uc.cat)) {
            add({
              id: "IOS-PRIVACY-MANIFEST-INCOMPLETE",
              platform: "ios",
              severity: "BLOCKER",
              guideline: "Apple ITMS-91053 (Privacy Manifest)",
              file: privacyManifests[0].rel,
              line: 1,
              detail: `PrivacyInfo.xcprivacy is missing ${uc.cat} (used in ${uc.hit.rel}).`,
              fix: `Add ${uc.cat} with an approved reason code (e.g., ${uc.code}) to PrivacyInfo.xcprivacy.`,
            });
          }
        }
      }
    }

    // 4. IAP Restore Purchases (Guideline 3.1.1)
    const iapHit = prodCode.find((f) =>
      [".swift", ".m", ".ts", ".tsx", ".js", ".dart"].includes(f.ext) &&
      /\b(?:import\s+StoreKit|SKPaymentQueue|Product\.products\(|Purchases\.shared|Adapty\.makePurchase|react-native-iap|in_app_purchase)\b/.test(f.content)
    );
    const hasRestore = prodCode.some((f) => /\b(?:AppStore\.sync|restoreCompletedTransactions|restorePurchases|restoreTransactions)\b/.test(f.content));
    if (iapHit && !hasRestore) {
      add({
        id: "IOS-IAP-RESTORE-MISSING",
        platform: "ios",
        severity: "BLOCKER",
        guideline: "Apple 3.1.1 In-App Purchase",
        file: iapHit.rel,
        line: findLine(iapHit.content, /\b(?:StoreKit|SKPaymentQueue|Product\.products|Purchases\.shared|Adapty|react-native-iap|in_app_purchase)\b/),
        detail: "In-App Purchase / StoreKit SDK detected with no Restore Purchases action found.",
        fix: "Add a visible 'Restore Purchases' button wired to AppStore.sync() (StoreKit 2) or restorePurchases().",
      });
    }

    // 5. Third-party social login without Sign in with Apple (Guideline 4.8)
    const socialHit = prodCode.find((f) =>
      [".swift", ".m", ".ts", ".tsx", ".js", ".dart"].includes(f.ext) &&
      /\b(?:GIDSignIn|GoogleSignIn|FBSDKLoginKit|google_sign_in|expo-auth-session\/providers\/google|@react-native-google-signin)\b/.test(f.content)
    );
    const hasSiwa = prodCode.some((f) =>
      /\b(?:ASAuthorizationAppleIDProvider|SignInWithAppleButton|expo-apple-authentication|sign_in_with_apple|appleAuth)\b/.test(f.content)
    );
    if (socialHit && !hasSiwa) {
      add({
        id: "IOS-SIWA-MISSING",
        platform: "ios",
        severity: "BLOCKER",
        guideline: "Apple 4.8 Login Services",
        file: socialHit.rel,
        line: findLine(socialHit.content, /\b(?:GIDSignIn|GoogleSignIn|FBSDKLoginKit|google_sign_in|@react-native-google-signin)\b/),
        detail: "Third-party social sign-in detected without Sign in with Apple.",
        fix: "Implement Sign in with Apple with equivalent visual prominence alongside third-party login buttons.",
      });
    }

    // 6. Pre-prompt 'Allow' button anti-pattern (5.1.1(iv)), ImageCreator deprecation, cross-platform mention
    for (const f of prodCode) {
      if ([".swift", ".tsx", ".jsx", ".dart"].includes(f.ext)) {
        if (/request(?:WhenInUse|Always|Access|Authorization|Permissions)/i.test(f.content) && /["']Allow(?:\s+(?:Access|Permissions?|Location|Camera|Photos|Notifications))?["']/i.test(f.content)) {
          add({
            id: "IOS-PREPROMPT-ALLOW-COPY",
            platform: "ios",
            severity: "WARNING",
            guideline: "Apple 5.1.1(iv) / HIG Privacy",
            file: f.rel,
            line: findLine(f.content, /["']Allow/i),
            detail: "Pre-permission screen appears to use 'Allow' button copy next to a system permission request.",
            fix: "Change the pre-prompt button label to 'Continue' or 'Next' with no competing Cancel/Close affordance.",
          });
        }
        if (/\bImageCreator\b/.test(f.content)) {
          add({
            id: "IOS-DEPRECATED-IMAGECREATOR",
            platform: "ios",
            severity: "HIGH",
            guideline: "Apple iOS 27 SDK Discontinuation",
            file: f.rel,
            line: findLine(f.content, /\bImageCreator\b/),
            detail: "ImageCreator is discontinued in iOS/iPadOS/macOS 27+.",
            fix: "Migrate to ImagePlaygroundViewController / imagePlaygroundSheet or another image generation service.",
          });
        }
      }
      if ([".swift", ".strings"].includes(f.ext) && /\b(?:Google Play|Play Store)\b/i.test(f.content)) {
        add({
          id: "IOS-CROSS-PLATFORM-MENTION",
          platform: "ios",
          severity: "WARNING",
          guideline: "Apple 2.3.10 Accurate Metadata",
          file: f.rel,
          line: findLine(f.content, /\b(?:Google Play|Play Store)\b/i),
          detail: "Reference to Google Play / Play Store found inside iOS source or strings.",
          fix: "Remove competitor platform names from iOS UI strings, screenshots, and metadata.",
        });
      }
    }

    // 7. Deployment target < iOS 13
    for (const pbx of pbxprojs) {
      const m = /IPHONEOS_DEPLOYMENT_TARGET\s*=\s*([0-9]+(?:\.[0-9]+)?)/.exec(pbx.content);
      if (m && parseFloat(m[1]) < 13.0) {
        add({
          id: "IOS-MIN-DEPLOYMENT-TARGET",
          platform: "ios",
          severity: "BLOCKER",
          guideline: "Apple App Store Connect Minimum Deployment Target",
          file: pbx.rel,
          line: findLine(pbx.content, /IPHONEOS_DEPLOYMENT_TARGET/),
          detail: `IPHONEOS_DEPLOYMENT_TARGET is ${m[1]} (App Store Connect requires iOS 13.0+).`,
          fix: "Raise IPHONEOS_DEPLOYMENT_TARGET to at least 15.0+ (or 16.0+/17.0+ for modern SwiftUI).",
        });
      }
    }
  }

  // --- ANDROID / GOOGLE PLAY STORE CHECKS ---
  if (runAndroid) {
    const manifests = prodCode.filter((f) => f.name === "AndroidManifest.xml");
    const gradles = prodCode.filter((f) => f.name === "build.gradle" || f.name === "build.gradle.kts" || f.name === "libs.versions.toml");

    const sensitivePerms = [
      "ACCESS_BACKGROUND_LOCATION", "READ_SMS", "RECEIVE_SMS", "SEND_SMS", "READ_CALL_LOG",
      "QUERY_ALL_PACKAGES", "MANAGE_EXTERNAL_STORAGE", "REQUEST_INSTALL_PACKAGES",
      "BIND_ACCESSIBILITY_SERVICE", "READ_MEDIA_IMAGES", "READ_MEDIA_VIDEO", "FOREGROUND_SERVICE_LOCATION",
    ];

    for (const mf of manifests) {
      if (/android:debuggable\s*=\s*"true"/i.test(mf.content)) {
        add({
          id: "AND-MANIFEST-DEBUGGABLE",
          platform: "android",
          severity: "BLOCKER",
          guideline: "Google Play Release Preparation",
          file: mf.rel,
          line: findLine(mf.content, /android:debuggable/),
          detail: 'android:debuggable="true" is hardcoded in AndroidManifest.xml (Play Console rejects upload).',
          fix: "Remove android:debuggable from AndroidManifest.xml and let Gradle buildTypes control it.",
        });
      }
      if (/android:usesCleartextTraffic\s*=\s*"true"/i.test(mf.content)) {
        add({
          id: "AND-MANIFEST-CLEARTEXT",
          platform: "android",
          severity: "HIGH",
          guideline: "Google Play Network Security",
          file: mf.rel,
          line: findLine(mf.content, /android:usesCleartextTraffic/),
          detail: 'android:usesCleartextTraffic="true" permits unencrypted HTTP globally.',
          fix: 'Set android:usesCleartextTraffic="false" and use HTTPS (or scope debug-only exceptions in network_security_config.xml).',
        });
      }
      if (/android:allowBackup\s*=\s*"true"/i.test(mf.content) && !/android:(?:fullBackupContent|dataExtractionRules)/i.test(mf.content)) {
        add({
          id: "AND-MANIFEST-ALLOW-BACKUP",
          platform: "android",
          severity: "WARNING",
          guideline: "Android Mobile Security / Data Protection",
          file: mf.rel,
          line: findLine(mf.content, /android:allowBackup/),
          detail: 'android:allowBackup="true" enabled without explicit dataExtractionRules / fullBackupContent exclusions.',
          fix: 'Set android:allowBackup="false" or configure android:dataExtractionRules to exclude tokens and sensitive DBs.',
        });
      }

      // Missing android:exported on components with <intent-filter>
      const compRe = /<(activity|activity-alias|service|receiver)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
      let cm;
      while ((cm = compRe.exec(mf.content)) !== null) {
        if (/<intent-filter\b/i.test(cm[3]) && !/\bandroid:exported\s*=/i.test(cm[2])) {
          add({
            id: "AND-MANIFEST-EXPORTED-MISSING",
            platform: "android",
            severity: "BLOCKER",
            guideline: "Android 12+ / Play Upload Gate",
            file: mf.rel,
            line: mf.content.slice(0, cm.index).split(/\r?\n/).length,
            detail: `<${cm[1]}> contains <intent-filter> without explicit android:exported attribute.`,
            fix: 'Add android:exported="true" for launcher/deep-link entrypoints or android:exported="false" for internal components.',
          });
        }
      }

      // Foreground service permission without foregroundServiceType
      if (/android\.permission\.FOREGROUND_SERVICE/i.test(mf.content) && /<service\b/i.test(mf.content) && !/android:foregroundServiceType\s*=/i.test(mf.content)) {
        add({
          id: "AND-FGS-TYPE-MISSING",
          platform: "android",
          severity: "BLOCKER",
          guideline: "Google Play Foreground Service Policy (Android 14–16+)",
          file: mf.rel,
          line: findLine(mf.content, /FOREGROUND_SERVICE/i),
          detail: "FOREGROUND_SERVICE permission declared without android:foregroundServiceType on <service>.",
          fix: "Declare exact android:foregroundServiceType + matching type permission, and prepare the Play Console demo video.",
        });
      }

      // Sensitive permissions
      for (const perm of sensitivePerms) {
        const pr = new RegExp(`android\\.permission\\.${perm}\\b`);
        if (pr.test(mf.content)) {
          add({
            id: `AND-SENSITIVE-PERM-${perm}`,
            platform: "android",
            severity: perm === "READ_CALL_LOG" || perm === "READ_SMS" || perm === "ACCESS_BACKGROUND_LOCATION" ? "HIGH" : "WARNING",
            guideline: "Google Play Restricted Permissions Policy",
            file: mf.rel,
            line: findLine(mf.content, pr),
            detail: `Restricted permission ${perm} declared in AndroidManifest.xml.`,
            fix: perm.startsWith("READ_MEDIA_")
              ? "Switch to Android Photo Picker (no permission needed) unless core gallery/editor use case is declared."
              : "Remove if unused (use SMS Retriever / <queries> / SAF), or complete the Play Console Declaration Form + demo video.",
          });
        }
      }

      // AD_ID reminder
      if (/com\.google\.android\.gms\.permission\.AD_ID/.test(mf.content)) {
        add({
          id: "AND-AD-ID-PARITY-CHECK",
          platform: "android",
          severity: "WARNING",
          guideline: "Google Play Advertising ID Declaration",
          file: mf.rel,
          line: findLine(mf.content, /AD_ID/),
          detail: "AD_ID permission declared in manifest — Play Console Advertising ID declaration MUST match exactly.",
          fix: "Verify merged AAB manifest matches Play Console -> App Content -> Advertising ID (never leave mismatched).",
        });
      }
    }

    // Gradle checks: targetSdk (API 36 floor since Aug 31, 2026), Billing v8+, R8 minify, versionCode/versionName
    let foundAppGradle = false;
    for (const gr of gradles) {
      const isAppModule = /com\.android\.application|defaultConfig\s*\{/.test(gr.content);
      if (isAppModule) foundAppGradle = true;

      const tSdk = /\btargetSdk(?:Version)?\s*(?:=|\s)\s*(\d{2})\b/.exec(gr.content);
      if (tSdk) {
        const api = parseInt(tSdk[1], 10);
        if (api < 35) {
          add({
            id: "AND-TARGET-SDK-BLOCKED",
            platform: "android",
            severity: "BLOCKER",
            guideline: "Google Play Target API Level Policy (API 36 required since Aug 2026)",
            file: gr.rel,
            line: findLine(gr.content, /\btargetSdk(?:Version)?\b/),
            detail: `targetSdk is ${api} — below Google Play mandatory API 36 (Android 16) publishing floor.`,
            fix: "Raise targetSdk and compileSdk to 36+ (prepare for API 37 in Aug 2027) and test edge-to-edge & 16 KB page alignment.",
          });
        } else if (api < 36) {
          add({
            id: "AND-TARGET-SDK-35-OUTDATED",
            platform: "android",
            severity: "HIGH",
            guideline: "Google Play Target API Level Policy (API 36 required since Aug 2026)",
            file: gr.rel,
            line: findLine(gr.content, /\btargetSdk(?:Version)?\b/),
            detail: `targetSdk is ${api} — new apps and updates require API 36 (Android 16) since 31 Aug 2026 (extension ended 1 Nov 2026).`,
            fix: "Raise targetSdk and compileSdk to 36+ and verify Android 16 behavior on device.",
          });
        }
      }

      const billingM = /com\.android\.billingclient:billing(?:-ktx)?:([0-7])\./.exec(gr.content);
      if (billingM) {
        add({
          id: "AND-PLAY-BILLING-BELOW-V8",
          platform: "android",
          severity: "BLOCKER",
          guideline: "Google Play Billing Library 8+ Gate (Aug 2026)",
          file: gr.rel,
          line: findLine(gr.content, /com\.android\.billingclient:billing/),
          detail: `Play Billing Library v${billingM[1]}.x detected — version 8+ is required to publish new apps/updates.`,
          fix: "Upgrade com.android.billingclient:billing to 8.x+ and wire RTDN PendingRefundReviewNotification.",
        });
      }

      if (isAppModule) {
        if (!/\bversionCode\b/.test(gr.content) || !/\bversionName\b/.test(gr.content)) {
          add({
            id: "AND-GRADLE-VERSION-MISSING",
            platform: "android",
            severity: "HIGH",
            guideline: "Google Play App Versioning",
            file: gr.rel,
            line: 1,
            detail: "Missing versionCode or versionName in app Gradle config.",
            fix: "Define monotonically increasing versionCode and semver versionName in defaultConfig.",
          });
        }
        if (/(?:isMinifyEnabled|minifyEnabled)\s*(?:=|\s)\s*false\b/.test(gr.content)) {
          add({
            id: "AND-R8-MINIFY-DISABLED",
            platform: "android",
            severity: "WARNING",
            guideline: "Google Play Technical Quality (Feb 2027 >10MB DEX R8 Gate)",
            file: gr.rel,
            line: findLine(gr.content, /(?:isMinifyEnabled|minifyEnabled)/),
            detail: "R8 minification is explicitly disabled in Gradle config.",
            fix: "Enable isMinifyEnabled = true & isShrinkResources = true in release buildType and upload mapping.txt.",
          });
        }
      }
    }

    // SafetyNet deprecated + react-native-maps missing Android API key
    const safetyHit = prodCode.find((f) => /\bSafetyNet\.getClient|play-services-safetynet\b/.test(f.content));
    if (safetyHit) {
      add({
        id: "AND-SAFETYNET-DEPRECATED",
        platform: "android",
        severity: "BLOCKER",
        guideline: "Google Play Integrity API Migration",
        file: safetyHit.rel,
        line: findLine(safetyHit.content, /SafetyNet|play-services-safetynet/),
        detail: "Deprecated SafetyNet Attestation API detected.",
        fix: "Migrate to Google Play Integrity API with server-side token verification.",
      });
    }

    if (project.deps["react-native-maps"]) {
      const appJsonTxt = readSafe(path.join(rootDir, "app.json"));
      const manifestTxt = manifests.map((m) => m.content).join("\n");
      if (!/googleMaps/.test(appJsonTxt) && !/com\.google\.android\.geo\.API_KEY/.test(manifestTxt)) {
        add({
          id: "AND-RN-MAPS-KEY-MISSING",
          platform: "android",
          severity: "BLOCKER",
          guideline: "Google Play Crash Prevention (Native Init Crash)",
          file: "package.json",
          line: 1,
          detail: "react-native-maps is installed without Android Google Maps API key configured — causes immediate crash on Android.",
          fix: "Configure android.config.googleMaps.apiKey in app.json or com.google.android.geo.API_KEY in AndroidManifest.xml.",
        });
      }
    }

    void foundAppGradle;
  }

  // --- READINESS FILE CHECK ---
  const readiness = checkReadinessFile(rootDir);
  for (const ri of readiness.issues) add(ri);

  findings.sort((a, b) => (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0));
  const summary = { BLOCKER: 0, HIGH: 0, WARNING: 0, INFO: 0 };
  for (const f of findings) summary[f.severity] = (summary[f.severity] || 0) + 1;

  const detectedAnyPlatform = runIos || runAndroid;
  let verdict = "CLEAR";
  if (!detectedAnyPlatform) verdict = "NOT_CHECKED";
  else if (summary.BLOCKER > 0) verdict = "BLOCKED";
  else if (summary.HIGH > 0) verdict = "NEEDS_FIX";

  return {
    root: rootDir,
    snapshotDate: "2026-12-16",
    detected: {
      ios: project.hasIos,
      android: project.hasAndroid,
      frameworks: project.frameworks,
      scannedFiles: prodCode.length,
    },
    readiness,
    summary,
    verdict,
    findings,
    upstreamGuardAvailable: fs.existsSync(UPSTREAM_GUARD),
  };
}

function initReadiness(targetDir) {
  const rootDir = path.resolve(targetDir || process.cwd());
  if (!fs.existsSync(rootDir)) throw new Error(`Path not found: ${rootDir}`);
  const today = new Date().toISOString().slice(0, 10);
  const destJson = path.join(rootDir, ".app-review-readiness.json");
  const destNotes = path.join(rootDir, "REVIEW-NOTES.md");
  const created = [];

  if (!fs.existsSync(destJson)) {
    const tpl = fs.readFileSync(READINESS_TEMPLATE, "utf8").replace("YYYY-MM-DD", today);
    fs.writeFileSync(destJson, tpl, "utf8");
    created.push(destJson);
  }
  if (!fs.existsSync(destNotes)) {
    fs.copyFileSync(NOTES_TEMPLATE, destNotes);
    created.push(destNotes);
  }
  return { destJson, destNotes, created };
}

function shouldFail(result, failOn) {
  if (failOn === "never") return false;
  if (result.verdict === "NOT_CHECKED") return true;
  if (failOn === "blocker") return result.summary.BLOCKER > 0;
  if (failOn === "high") return result.summary.BLOCKER > 0 || result.summary.HIGH > 0;
  if (failOn === "warning") return result.summary.BLOCKER > 0 || result.summary.HIGH > 0 || result.summary.WARNING > 0;
  return result.summary.BLOCKER > 0;
}

function printHuman(res) {
  console.log(`=== super-dev Store Compliance Check (${res.snapshotDate} rules) ===`);
  console.log(`Target:     ${res.root}`);
  console.log(`Platforms:  iOS=${res.detected.ios ? "yes" : "no"} · Android=${res.detected.android ? "yes" : "no"} · Stack=[${res.detected.frameworks.join(", ") || "none"}] (${res.detected.scannedFiles} files)`);
  console.log(`Verdict:    ${res.verdict} (BLOCKER=${res.summary.BLOCKER} HIGH=${res.summary.HIGH} WARNING=${res.summary.WARNING})`);

  console.log("\n--- Half 1: Automated Code & Config Findings ---");
  if (res.findings.length === 0) {
    console.log("  [OK] 0 automated compliance issues detected.");
  } else {
    for (const f of res.findings) {
      console.log(`  [${f.severity}] (${f.platform}) ${f.id} — ${f.file}:${f.line}`);
      console.log(`      Guideline: ${f.guideline}`);
      console.log(`      Issue:     ${f.detail}`);
      console.log(`      Fix:       ${f.fix}`);
    }
  }

  console.log("\n--- Half 2: Human & Physical-Device Readiness (.app-review-readiness.json) ---");
  if (!res.readiness.exists) {
    console.log("  [OPEN] No .app-review-readiness.json found. Static scan CANNOT prove:");
    console.log("         - Working demo account (no 2FA) on live production backend");
    console.log("         - Privacy Labels / Data Safety matching runtime + every SDK");
    console.log("         - Real-device account deletion, sandbox IAP, screenshots & walkthrough video");
    console.log(`         Run: super-dev-store-check "${res.root}" --init-readiness`);
  } else {
    const c = res.readiness.counts;
    console.log(`  File: ${res.readiness.path} (checked_on=${res.readiness.checkedOn || "missing"}, enforce=${res.readiness.enforce})`);
    console.log(`  Status: pass=${c.pass} · fail=${c.fail} · n/a=${c.na} · todo=${c.todo}`);
  }

  if (res.upstreamGuardAvailable) {
    console.log(`\nDeep guard (77+ upstream rules): bash "${UPSTREAM_GUARD}" "${res.root}"`);
  }
}

function runSelfTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "super-dev-store-check-"));
  try {
    // 1. Bad hybrid iOS + Android fixture
    const bad = path.join(tmp, "bad-app");
    fs.mkdirSync(path.join(bad, "ios/App"), { recursive: true });
    fs.mkdirSync(path.join(bad, "android/app/src/main"), { recursive: true });
    fs.writeFileSync(path.join(bad, "ios/App/Info.plist"),
      `<plist><dict><key>NSAllowsArbitraryLoads</key><true/><key>NSCameraUsageDescription</key><string>Camera</string></dict></plist>`);
    // Build synthetic test key dynamically to avoid triggering static secret scanners on this tool itself
    const fakeTestPrefix = "pk_" + "test_" + "fixture123456";
    fs.writeFileSync(path.join(bad, "ios/App/App.swift"), [
      "import StoreKit",
      "let api = \"http://localhost:3000\"",
      `let stripeKey = "${fakeTestPrefix}"`,
      "let cam = AVCaptureDevice.default(for: .video)",
      "let loc = CLLocationManager()",
      "let ud = UserDefaults.standard",
      "let g = GIDSignIn.sharedInstance",
      "func reg() { signUp() }",
      "let ai = \"https://api.openai.com/v1/chat/completions\"",
    ].join("\n"));
    fs.writeFileSync(path.join(bad, "android/app/src/main/AndroidManifest.xml"), [
      `<manifest><uses-permission android:name="android.permission.READ_CALL_LOG"/>`,
      `<application android:debuggable="true" android:usesCleartextTraffic="true">`,
      `<activity android:name=".MainActivity"><intent-filter><action android:name="android.intent.action.MAIN"/></intent-filter></activity>`,
      `</application></manifest>`,
    ].join("\n"));
    fs.writeFileSync(path.join(bad, "android/app/build.gradle.kts"), [
      `plugins { id("com.android.application") }`,
      `android { defaultConfig { targetSdk = 34 } buildTypes { release { isMinifyEnabled = false } } }`,
      `dependencies { implementation("com.android.billingclient:billing:7.0.0") }`,
    ].join("\n"));

    const rBad = scanAppProject(bad);
    const ids = new Set(rBad.findings.map((f) => f.id));
    const expectedIds = [
      "SHARED-LOCALHOST-URL",
      "SHARED-TEST-API-KEY",
      "SHARED-ACCOUNT-DELETION-MISSING",
      "SHARED-THIRD-PARTY-AI-CONSENT",
      "IOS-ATS-ARBITRARY-LOADS",
      "IOS-PLIST-VAGUE-PURPOSE",
      "IOS-MISSING-NSLocationWhenInUseUsageDescription",
      "IOS-PRIVACY-MANIFEST-MISSING",
      "IOS-IAP-RESTORE-MISSING",
      "IOS-SIWA-MISSING",
      "AND-MANIFEST-DEBUGGABLE",
      "AND-MANIFEST-CLEARTEXT",
      "AND-MANIFEST-EXPORTED-MISSING",
      "AND-TARGET-SDK-BLOCKED",
      "AND-PLAY-BILLING-BELOW-V8",
      "AND-R8-MINIFY-DISABLED",
    ];
    const missing = expectedIds.filter((id) => !ids.has(id));
    if (missing.length > 0) throw new Error(`Bad fixture missed expected rules: ${missing.join(", ")}`);
    if (rBad.verdict !== "BLOCKED") throw new Error(`Expected BLOCKED verdict, got ${rBad.verdict}`);

    // 2. Clean app + readiness fixture
    const clean = path.join(tmp, "clean-app");
    fs.mkdirSync(path.join(clean, "ios/App"), { recursive: true });
    fs.mkdirSync(path.join(clean, "android/app/src/main"), { recursive: true });
    fs.writeFileSync(path.join(clean, "ios/App/Info.plist"),
      `<plist><dict><key>ITSAppUsesNonExemptEncryption</key><false/><key>NSCameraUsageDescription</key><string>Scan paper receipts to log business expenses cleanly.</string></dict></plist>`);
    fs.writeFileSync(path.join(clean, "ios/App/PrivacyInfo.xcprivacy"),
      `<plist><dict><key>NSPrivacyAccessedAPITypes</key><array><dict><key>NSPrivacyAccessedAPIType</key><string>NSPrivacyAccessedAPICategoryUserDefaults</string></dict></array></dict></plist>`);
    fs.writeFileSync(path.join(clean, "ios/App/App.swift"),
      `import StoreKit\nlet ud = UserDefaults.standard\nfunc restore() async { try? await AppStore.sync() }\nfunc del() { deleteAccount() }`);
    fs.writeFileSync(path.join(clean, "android/app/src/main/AndroidManifest.xml"),
      `<manifest><application android:allowBackup="false"><activity android:name=".MainActivity" android:exported="true"><intent-filter><action android:name="android.intent.action.MAIN"/></intent-filter></activity></application></manifest>`);
    fs.writeFileSync(path.join(clean, "android/app/build.gradle.kts"),
      `plugins { id("com.android.application") }\nandroid { defaultConfig { targetSdk = 36; versionCode = 1; versionName = "1.0.0" } buildTypes { release { isMinifyEnabled = true } } }\ndependencies { implementation("com.android.billingclient:billing:8.0.0") }`);
    initReadiness(clean);
    const rPath = path.join(clean, ".app-review-readiness.json");
    const rJson = JSON.parse(fs.readFileSync(rPath, "utf8"));
    for (const k of Object.keys(rJson.checks)) rJson.checks[k] = "pass";
    rJson.enforce = true;
    fs.writeFileSync(rPath, JSON.stringify(rJson, null, 2));

    const rClean = scanAppProject(clean);
    if (rClean.verdict !== "CLEAR" || rClean.findings.length !== 0) {
      throw new Error(`Expected clean app CLEAR with 0 findings, got ${rClean.verdict}: ${JSON.stringify(rClean.findings)}`);
    }

    // 3. Readiness fail blocks submission
    rJson.checks.demo_account_verified_clean_device_no_2fa = "fail";
    fs.writeFileSync(rPath, JSON.stringify(rJson, null, 2));
    const rFailReadiness = scanAppProject(clean);
    if (rFailReadiness.verdict !== "BLOCKED") {
      throw new Error(`Expected readiness fail to trigger BLOCKED, got ${rFailReadiness.verdict}`);
    }

    console.log(`store-check self-test passed: ${expectedIds.length} rejection rules, clean app CLEAR, and readiness gate verified.`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isEntry) {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log("Usage: super-dev-store-check [app-dir] [--platform all|ios|android] [--fail-on blocker|high|warning|never] [--init-readiness] [--json] [--self-test]");
    process.exit(0);
  }
  if (opts.selfTest) { runSelfTest(); process.exit(0); }
  const target = opts.target || process.cwd();
  if (opts.initReadiness) {
    const out = initReadiness(target);
    console.log(out.created.length ? `Created:\n  - ${out.created.join("\n  - ")}` : `Already exists: ${out.destJson} and ${out.destNotes}`);
    process.exit(0);
  }
  const res = scanAppProject(target, { platform: opts.platform });
  if (opts.json) console.log(JSON.stringify(res, null, 2));
  else printHuman(res);
  if (shouldFail(res, opts.failOn)) process.exit(2);
}
