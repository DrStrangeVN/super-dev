#!/usr/bin/env python3
"""App Store review preflight for iOS apps.

Scans the source tree, the built .app/.ipa and (optionally) the live App Store
Connect metadata, and reports BLOCKER / WARNING / MANUAL findings. Read-only: it
never changes the project or your ASC data.

Design: prefer a missed heuristic over a noisy false accusation. Findings are
signals, not verdicts. Every finding names a guideline and, where possible, the
file that triggered it, so you can judge it yourself.

usage:
  preflight.py --project <dir> [--app-bundle <X.app | X.ipa>]
               [--asc-app <id> --version <1.0>]        # needs the `asc` CLI, optional
               [--shots <dir with <locale>/ subfolders> [--shot-locales en-US,de]]
               [--compare-root <other project dir> ...] # 4.3(a) shared-asset check
               [--format text|json] [--fail-on never|blocker|warning]
"""
import argparse, json, os, plistlib, re, subprocess, sys, tempfile, zipfile, urllib.request, hashlib

__version__ = '1.1.0'  # keep in sync with CHANGELOG.md and SKILL.md

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
F = []  # (level, area, message)
def add(level, area, msg): F.append((level, area, msg))

SKIP_DIRS = {'build', 'DerivedData', '.git', 'Pods', 'node_modules', '.build', 'store', 'scripts', 'fastlane'}

def sources(root, exts=('.swift', '.m', '.mm', '.h')):
    for d, dirs, files in os.walk(root):
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS and not x.endswith('.xcarchive')]
        for f in files:
            if f.endswith(exts): yield os.path.join(d, f)

def read_all(root, exts):
    out = {}
    for p in sources(root, exts):
        try: out[p] = open(p, encoding='utf-8', errors='ignore').read()
        except Exception: pass
    return out

def uses(code, pattern):
    rx = re.compile(pattern)
    return [p for p, t in code.items() if rx.search(t)]

# entitlement -> code that proves it is actually used
ENT_USE = {
    'com.apple.developer.weatherkit': r'WeatherService|import WeatherKit',
    'com.apple.developer.healthkit': r'HKHealthStore',
    'aps-environment': r'registerForRemoteNotifications|UNUserNotificationCenter.*remote|PushNotifications',
    'com.apple.security.application-groups': r'suiteName:|containerURL\(forSecurityApplicationGroupIdentifier',
    'com.apple.developer.icloud-services': r'CKContainer|NSUbiquitous|ubiquityIdentityToken|cloudKitContainer',
    'com.apple.developer.siri': r'INIntent|AppIntent|INPreferences',
    'com.apple.developer.applesignin': r'ASAuthorizationAppleIDProvider|SignInWithAppleButton',
    'com.apple.developer.associated-domains': r'NSUserActivityTypeBrowsingWeb|onOpenURL|universalLink|webpageURL',
    'com.apple.developer.in-app-payments': r'PKPaymentRequest|PayWithApplePay',
    'com.apple.developer.nfc.readersession.formats': r'NFCNDEFReaderSession|NFCTagReaderSession',
    'com.apple.developer.homekit': r'HMHomeManager',
    'com.apple.developer.family-controls': r'FamilyControls|AuthorizationCenter',
    'com.apple.developer.usernotifications.time-sensitive': r'timeSensitive',
}
# API in code -> required Info.plist key (Guideline 5.1.1)
API_KEY = [
    (r'CLLocationManager|requestWhenInUseAuthorization|CLLocationUpdate', ['NSLocationWhenInUseUsageDescription']),
    (r'requestAlwaysAuthorization', ['NSLocationAlwaysAndWhenInUseUsageDescription']),
    (r'AVCaptureDevice|UIImagePickerController.*camera|\.camera\b|DataScannerViewController', ['NSCameraUsageDescription']),
    (r'AVAudioRecorder|SFSpeechRecognizer|installTap|\.record\b|requestRecordPermission', ['NSMicrophoneUsageDescription']),
    (r'SFSpeechRecognizer', ['NSSpeechRecognitionUsageDescription']),
    (r'PHPhotoLibrary\.requestAuthorization|PHAssetCreationRequest|UIImageWriteToSavedPhotosAlbum', ['NSPhotoLibraryAddUsageDescription', 'NSPhotoLibraryUsageDescription']),
    (r'CNContactStore', ['NSContactsUsageDescription']),
    (r'EKEventStore', ['NSCalendarsFullAccessUsageDescription', 'NSCalendarsWriteOnlyAccessUsageDescription', 'NSCalendarsUsageDescription']),
    (r'HKHealthStore', ['NSHealthShareUsageDescription']),
    (r'CMPedometer|CMMotionActivityManager', ['NSMotionUsageDescription']),
    (r'CBCentralManager|CBPeripheralManager', ['NSBluetoothAlwaysUsageDescription']),
    (r'LAContext', ['NSFaceIDUsageDescription']),
    (r'ATTrackingManager', ['NSUserTrackingUsageDescription']),
    (r'NWBrowser|NetServiceBrowser|MCNearbyServiceBrowser|MCNearbyServiceAdvertiser|MCSession', ['NSLocalNetworkUsageDescription']),
]
VAGUE = re.compile(r'^(this app|the app|app|we)?\s*(needs|requires|uses|need)\b.{0,25}$|^\s*(camera|location|microphone|photos?)\s*(access)?\s*\.?$', re.I)

PLACEHOLDER = re.compile(r'(?i:lorem ipsum|coming soon|placeholder text|test test|asdf|sample text|dummy text)|\bTODO\b|\bFIXME\b')

# Apple's own saturated examples + categories that keep drawing 4.3(b) rejections
SATURATED = {
    'party / drinking game': r'drinking game|party game|would you rather|truth or dare|never have i ever|questions? game|couple game',
    'horoscope / fortune': r'horoscope|astrology|tarot|zodiac',
    'flashlight / simple utility': r'flashlight|torch|qr (code )?(scanner|reader)|calculator',
    'dating': r'dating|hook ?up',
    'Kama Sutra / positions': r'kama ?sutra|sex position',
    'wallpaper / icon pack': r'wallpaper|icon pack|widget pack',
    'step / water tracker': r'step counter|pedometer|water (tracker|reminder)',
    'AI chat / image': r'ai chat|chatbot|ai (art|image) generator|face swap',
}
EXPLICIT = re.compile(r'\b(sex|sexy|sexual|nsfw|porn|nude|naked|dirty|horny|kinky|xxx|18\+|erotic|fetish|naughty)\b', re.I)
PRICE = re.compile(r'\b(free|gratis|gratuit|kostenlos|discount|sale|%\s?\d+ off|\$\d)', re.I)
HYPE = re.compile(r'#\s?1\b|\bbest\b|\bnumber one\b|top[- ]rated', re.I)
OTHER_PLATFORMS = re.compile(r'\b(android|google play|play store|windows phone|huawei)\b', re.I)
BRANDS = re.compile(r'\b(tiktok|instagram|whatsapp|snapchat|facebook|youtube|netflix|spotify|chatgpt|openai|tinder|bumble|iphone|ipad|apple|siri|airpods)\b', re.I)


def find_info_plists(root):
    out = []
    for d, dirs, files in os.walk(root):
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS and not x.endswith(('.xcarchive', '.xcodeproj'))]
        for f in files:
            if f == 'Info.plist': out.append(os.path.join(d, f))
    return out


def project_settings(root):
    """INFOPLIST_KEY_* and other settings from project.yml / pbxproj text."""
    txt = ''
    for d, dirs, files in os.walk(root):
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS and not x.endswith('.xcarchive')]
        for f in files:
            if f in ('project.yml', 'project.pbxproj'):
                txt += open(os.path.join(d, f), errors='ignore').read() + '\n'
    return txt


def check_source(root, bundle_info):
    code = read_all(root, ('.swift', '.m', '.mm'))
    settings = project_settings(root)
    plist_txt = settings + ''.join(open(p, errors='ignore').read() for p in find_info_plists(root))
    if bundle_info: plist_txt += json.dumps(bundle_info, default=str)

    # permissions: API used -> key present and specific
    for pat, keys in API_KEY:
        hit = uses(code, pat)
        if not hit: continue
        if not any(k in plist_txt for k in keys):
            add('BLOCKER', '5.1.1 permission', f'{keys[0]} is missing but {os.path.basename(hit[0])} calls the matching API.')
    for m in re.finditer(r'(NS\w+UsageDescription)["\s:=]+"?([^"\n]{0,200})', plist_txt):
        key, val = m.group(1), m.group(2).strip().strip('";')
        if val and (len(val) < 25 or VAGUE.search(val)):
            add('WARNING', '5.1.1 permission', f'{key} is too vague: "{val}". Say what it is for and how it helps the user.')

    # device family
    fam = re.findall(r'TARGETED_DEVICE_FAMILY[:\s=]+"?([\d,]+)', settings)
    if bundle_info and 'UIDeviceFamily' in bundle_info: fam = [','.join(map(str, bundle_info['UIDeviceFamily']))]
    if any('2' in f for f in fam):
        add('MANUAL', '2.4.1 iPad', 'The app supports iPad: test on iPad and upload iPad screenshots.')
    else:
        add('MANUAL', '2.1 iPad', 'Even an iPhone-only app can be opened on iPad in compatibility mode; open it once on an iPad simulator.')

    # placeholders in user-facing strings
    strings_files = [p for p in sources(root, ('.xcstrings', '.strings'))]
    for p in strings_files:
        t = open(p, errors='ignore').read()
        for m in PLACEHOLDER.finditer(t):
            add('WARNING', '2.1 placeholder', f'{os.path.relpath(p, root)}: "{m.group(0)}" may reach a visible string.')
            break
    for p, t in code.items():
        for m in re.finditer(r'Text\("([^"]*(?:coming soon|lorem|placeholder|TODO)[^"]*)"', t, re.I):
            add('BLOCKER', '2.1 placeholder', f'{os.path.relpath(p, root)}: on-screen text reads "{m.group(1)}".')

    # purchases
    iap = uses(code, r'import RevenueCat|Purchases\.shared|Product\.products|SKPaymentQueue|\.purchase\(|SubscriptionStoreView|StoreView\(')
    if iap:
        allc = '\n'.join(code.values())
        alls = allc + ''.join(open(p, errors='ignore').read() for p in strings_files)
        if not re.search(r'restorePurchases|AppStore\.sync|restoreCompletedTransactions', allc):
            add('BLOCKER', '3.1.1 restore', 'Purchases are present but no Restore Purchases call was found.')
        if not re.search(r'terms|eula', alls, re.I):
            add('BLOCKER', '3.1.2 subscription', 'No Terms of Use (EULA) link found near the paywall.')
        if not re.search(r'privacy', alls, re.I):
            add('BLOCKER', '3.1.2 subscription', 'No Privacy Policy link found near the paywall.')
        for p, t in code.items():
            m = re.search(r'Text\("[^"]*(?<!\\\()[\$€£₺]\s?\d+[.,]\d{2}[^"]*"\)', t)
            if m: add('WARNING', '3.1.2 price', f'{os.path.relpath(p, root)}: hard-coded price {m.group(0)}; prices should come from StoreKit.')
        # price must be visible before the purchase flow (3.1.2): a custom paywall that
        # starts a purchase but shows no price anywhere edges toward a hidden-price
        # rejection. Apple's own SubscriptionStoreView / StoreView / ProductView render
        # the price themselves, so skip files that use them.
        PRICE_SHOWN = re.compile(r'displayPrice|localizedPriceString|priceFormatStyle|introductoryPrice|subscriptionPeriod|\.price\b|priceLocale|[\$€£₺]\s?\d', re.I)
        APPLE_STORE_VIEW = re.compile(r'SubscriptionStoreView|StoreView\(|ProductView\(')
        STARTS_PURCHASE = re.compile(r'\.purchase\(|Purchases\.shared\.purchase|SKPaymentQueue|purchaseProduct|AppStore\.purchase|product\.purchase')
        for p, t in code.items():
            if not re.search(r'paywall|subscri|purchase|upgrade|premium|\bpro\b|unlock', p, re.I): continue
            if APPLE_STORE_VIEW.search(t): continue
            if STARTS_PURCHASE.search(t) and not PRICE_SHOWN.search(t):
                add('WARNING', '3.1.2 hidden price', f'{os.path.relpath(p, root)}: this paywall starts a purchase but shows no price. The billed amount, the trial length and the amount charged after the trial must be visible before the user enters the purchase flow (before they tap Subscribe), not only on a final confirmation screen.')
        for p, t in code.items():
            if re.search(r'Toggle\(', t) and re.search(r'trial', t, re.I) and re.search(r'paywall|purchase|subscri', p + t, re.I):
                add('BLOCKER', '3.1.2 trial toggle', f'{os.path.relpath(p, root)}: looks like a free-trial on/off toggle on the paywall; Apple has been rejecting these.')
        add('MANUAL', '3.1.2 price prominence', 'Is the amount that will be billed the most prominent price? Do not show the weekly equivalent larger than the actual annual charge.')
        add('MANUAL', '3.1.2 price before purchase', 'Walk the purchase path: is the price, the trial length, and the amount charged after the trial shown BEFORE the user taps Subscribe? A price revealed only on the final confirmation sheet, or hidden until the last screen, is a 3.1.2 risk.')
        if not re.search(r'retry|try again|offerings.*nil|products.*isEmpty|loadError', allc, re.I):
            add('WARNING', '2.1 paywall', 'If products fail to load (sandbox), the paywall has no visible retry state.')
        add('MANUAL', '3.1 IAP', 'Are the IAPs/subscriptions "Ready to Submit" and attached to this version? Is the Paid Apps agreement active?')

    # accounts / login
    if uses(code, r'createUser|signUp\(|Auth\.auth\(\)|FirebaseAuth|register\(email'):
        if not uses(code, r'deleteAccount|delete\(\)\s*//\s*account|Delete Account'):
            add('BLOCKER', '5.1.1(v) account', 'Account sign-up exists but no in-app account deletion was found.')
    if uses(code, r'GIDSignIn|GoogleSignIn|FBSDKLoginKit|LoginManager\(\)'):
        if not uses(code, r'ASAuthorizationAppleIDProvider|SignInWithAppleButton'):
            add('BLOCKER', '4.8 login', 'A third-party login exists but Sign in with Apple does not.')

    # tracking
    if uses(code, r'advertisingIdentifier|ASIdentifierManager') and not uses(code, r'ATTrackingManager'):
        add('BLOCKER', '5.1.2 ATT', 'IDFA is read but App Tracking Transparency permission is never requested.')

    # privacy manifest
    if not any(f.endswith('PrivacyInfo.xcprivacy') for f in (os.path.join(d, x) for d, _, xs in os.walk(root) for x in xs)):
        if uses(code, r'UserDefaults|\.creationDate|modificationDate|systemUptime|volumeAvailableCapacity'):
            add('WARNING', 'Privacy manifest', 'No PrivacyInfo.xcprivacy, but a required-reason API (UserDefaults / file dates) is used. Apple warns with ITMS-91053; add a manifest (UserDefaults: reason CA92.1).')

    # IPv4 literal / cleartext http
    for p, t in code.items():
        m = re.search(r'https?://(\d{1,3}\.){3}\d{1,3}|http://(?!localhost)[a-z]', t)
        if m: add('WARNING', '2.5.5 network', f'{os.path.relpath(p, root)}: {m.group(0)} (IPv4 literal or cleartext http). Review runs on IPv6-only networks.')

    # rating prompt in onboarding / custom gating (5.6.1, 5.6.3)
    for p, t in code.items():
        if re.search(r'requestReview|SKStoreReviewController', t) and re.search(r'onboard|welcome|intro', p, re.I):
            add('BLOCKER', '5.6.3 rating prompt', f'{os.path.relpath(p, root)}: a review prompt inside onboarding. Move it to a happy moment (goal reached, level done).')
        m = re.search(r'Text\("[^"]*(enjoying|do you (like|love))[^"]*"\)', t, re.I)
        if m: add('WARNING', '5.6.1 review gating', f'{os.path.relpath(p, root)}: "{m.group(0)[:60]}" may be a pre-question; routing only happy users to a rating is forbidden.')
    # paywall close / skip delay (5.6, 3.1.2)
    for p, t in code.items():
        if not re.search(r'paywall', p, re.I): continue
        for m in re.finditer(r'(?:skipDelay|closeDelay|dismissDelay)\s*(?::\s*\w+)?\s*=\s*(\d+(?:\.\d+)?)|sleep\(for: \.seconds\((\d+(?:\.\d+)?)\)\)|asyncAfter\(deadline: \.now\(\) \+ (\d+(?:\.\d+)?)', t):
            v = float(next(x for x in m.groups() if x))
            if v >= 3: add('WARNING', '5.6 close delay', f'{os.path.relpath(p, root)}: close / continue-free is delayed {v:g}s. 3s or more is a rejection risk; use 1-2s or none.')
        if re.search(r'Text\("Continue"\)|String\(localized: "Continue"\)', t) and re.search(r'purchase\(', t):
            add('WARNING', '5.6 CTA', f'{os.path.relpath(p, root)}: the purchase button may read "Continue"; "Subscribe for $X" / "Unlock for $X" is safer.')
    # pre-permission screen wording (5.1.1(iv))
    for p, t in code.items():
        if re.search(r'requestAuthorization|requestWhenInUse|requestTrackingAuthorization|requestAccess', t):
            m = re.search(r'(Text|CTAButton|Button)\((title: )?"(Allow|Connect|Enable|Turn on)[^"]*"', t, re.I)
            if m: add('BLOCKER', '5.1.1(iv) pre-permission', f'{os.path.relpath(p, root)}: pre-permission button {m.group(0)}; it should read "Continue"/"Next" (a documented rejection cause).')
            m = re.search(r'Button\("(not now|skip|later|maybe later)"', t, re.I)
            if m: add('BLOCKER', '5.1.1(iv) pre-permission', f'{os.path.relpath(p, root)}: {m.group(0)}; the system prompt must always follow the pre-screen, with no skip (documented rejection cause).')

    # Apple Watch icon must read as a circle: no near-black background (Guideline 4, documented case)
    try:
        from PIL import Image
        for d, _, fs in os.walk(root):
            if ('Watch' in d or 'watch' in d) and d.endswith('AppIcon.appiconset') and '/build' not in d:
                for fn in fs:
                    if fn.endswith('.png'):
                        px = Image.open(os.path.join(d, fn)).convert('RGB').getpixel((4, 4))
                        if sum(px) / 3 < 60:
                            add('BLOCKER', '4 Watch icon', f'{os.path.relpath(os.path.join(d, fn), root)}: background is very dark {px}; the circular Watch icon will not read. Use a lighter color.')
    except ImportError:
        pass

    # SDKs the automated first pass misreads: tell the reviewer in the notes
    sdk_hits = []
    for name, pat in [('attribution/analytics', r'AppsFlyer|Adjust\.|Branch\.|Singular|FirebaseAnalytics|Mixpanel|Amplitude|TelemetryDeck|PostHog'),
                      ('anonymous sign-in', r'signInAnonymously'), ('ads', r'GADMobileAds|AppLovin|IronSource|UnityAds')]:
        if uses(code, pat): sdk_hits.append(name)
    if sdk_hits:
        add('WARNING', 'Automated first pass', f'SDK signal: {", ".join(sdk_hits)}. Add to App Review notes: "No ads / No login. X is used only for Y"; the automated scan raises false alarms on these.')

    # dormant feature flags (2.5.19)
    for p, t in code.items():
        for m in re.finditer(r'static let (\w+)\s*=\s*false', t):
            if re.search(r'feature|enabled|weather|beta|pro', m.group(1) + p, re.I):
                add('BLOCKER', '2.5.19 dormant feature', f'{os.path.relpath(p, root)}: disabled feature flag {m.group(1)}. 2.5.19 bans dormant features: remove the code, screens and entitlement from the build, or turn the feature on and describe it in the review notes.')
    return code


def open_bundle(path):
    if path.endswith('.ipa'):
        tmp = tempfile.mkdtemp()
        zipfile.ZipFile(path).extractall(tmp)
        apps = [os.path.join(tmp, 'Payload', x) for x in os.listdir(os.path.join(tmp, 'Payload')) if x.endswith('.app')]
        return apps[0]
    return path


def check_bundle(app, code):
    info = plistlib.load(open(os.path.join(app, 'Info.plist'), 'rb'))
    ent_raw = subprocess.run(['codesign', '-d', '--entitlements', ':-', app], capture_output=True).stdout
    ents = {}
    try: ents = plistlib.loads(ent_raw) if ent_raw else {}
    except Exception: pass
    for e, pat in ENT_USE.items():
        if e in ents and not uses(code, pat):
            add('BLOCKER', '2.5.x / 5.2.5 capability', f'The build declares {e} but no use of it was found in the code. Remove the entitlement.')
    exe = os.path.join(app, info.get('CFBundleExecutable', ''))
    libs = subprocess.run(['otool', '-L', exe], capture_output=True, text=True).stdout
    for fw, pat in [('WeatherKit', r'WeatherService'), ('HealthKit', r'HKHealthStore'), ('AppTrackingTransparency', r'ATTrackingManager'),
                    ('AdSupport', r'advertisingIdentifier'), ('CoreLocation', r'CLLocationManager|CLLocationUpdate')]:
        if f'/{fw}.framework' in libs and not uses(code, pat):
            add('WARNING', '2.5 framework', f'{fw} is linked into the build but no use of it was found.')
    # assistant / dev files shipped inside the bundle
    for d, _, files in os.walk(app):
        for f in files:
            if f in ('CLAUDE.md', 'AGENTS.md', 'README.md', '.env') or f.endswith(('.p8', '.pem')):
                add('BLOCKER' if f.endswith(('.p8', '.pem', '.env')) else 'WARNING', '2.5 bundle', f'Dev/assistant file inside the build: {os.path.relpath(os.path.join(d, f), app)}')
    if 'NSAllowsArbitraryLoads' in json.dumps(info.get('NSAppTransportSecurity', {})):
        add('WARNING', '2.5.1 ATS', 'NSAllowsArbitraryLoads is on; turn it off unless you have a justification.')
    if not any(k in info for k in ('UILaunchScreen', 'UILaunchStoryboardName', 'UILaunchScreens', 'UILaunchStoryboards')):
        add('BLOCKER', 'launch screen', 'No launch screen definition.')
    return info


def asc_json(args):
    r = subprocess.run(['asc', *args, '--output', 'json'], capture_output=True, text=True)
    try: return json.loads(r.stdout)
    except Exception: return {}


def url_ok(u):
    try:
        req = urllib.request.Request(u, method='GET', headers={'User-Agent': 'Mozilla/5.0 preflight'})
        return urllib.request.urlopen(req, timeout=15).status < 400
    except Exception:
        return False


def check_asc(app_id, version, info, code):
    v = asc_json(['localizations', 'list', '--app', app_id, '--version', version, '--paginate'])
    a = asc_json(['localizations', 'list', '--app', app_id, '--type', 'app-info', '--paginate'])
    vl = {x['attributes']['locale']: x['attributes'] for x in v.get('data', [])}
    al = {x['attributes']['locale']: x['attributes'] for x in a.get('data', [])}
    if not vl: add('MANUAL', 'ASC', 'Could not read store metadata (is the `asc` CLI signed in?).'); return
    display = (info or {}).get('CFBundleDisplayName') or (info or {}).get('CFBundleName') or ''
    checked_urls = set()
    sat_hits = set()
    for loc in sorted(set(vl) | set(al)):
        A, V = al.get(loc, {}), vl.get(loc, {})
        name, sub = A.get('name') or '', A.get('subtitle') or ''
        kw, desc, promo = V.get('keywords') or '', V.get('description') or '', V.get('promotionalText') or ''
        if len(name) > 30: add('BLOCKER', '2.3.7 name', f'[{loc}] name exceeds 30 characters: {name}')
        if len(sub) > 30: add('BLOCKER', '2.3.7 subtitle', f'[{loc}] subtitle exceeds 30 characters: {sub}')
        if len(kw) > 100: add('BLOCKER', '2.3.7 keywords', f'[{loc}] keywords exceed 100 characters.')
        for field, txt in (('name', name), ('subtitle', sub), ('keywords', kw), ('promo', promo)):
            if (m := EXPLICIT.search(txt)): add('BLOCKER', '1.1 / 2.3.8 explicit', f'[{loc}] {field}: "{m.group(0)}"')
            if (m := BRANDS.search(txt)): add('BLOCKER' if field != 'promo' else 'WARNING', '2.3.7 / 5.2 brand', f'[{loc}] {field}: "{m.group(0)}"')
            if field != 'promo' and (m := PRICE.search(txt)): add('WARNING', '2.3.7 price', f'[{loc}] {field}: "{m.group(0)}"')
            if (m := HYPE.search(txt)): add('WARNING', '2.3.7 hype', f'[{loc}] {field}: "{m.group(0)}"')
        if (m := EXPLICIT.search(desc)): add('WARNING', '1.1 explicit', f'[{loc}] description: "{m.group(0)}"')
        if (m := OTHER_PLATFORMS.search(desc + kw)): add('BLOCKER', '2.3.10 platform', f'[{loc}] other platform mentioned: "{m.group(0)}"')
        if (m := BRANDS.search(desc)) and m.group(0).lower() not in ('iphone', 'ipad', 'apple'):
            add('WARNING', '5.2 brand', f'[{loc}] description mentions "{m.group(0)}"')
        for cat, pat in SATURATED.items():
            if re.search(pat, f'{name} {sub} {kw}', re.I): sat_hits.add(cat)
        for u in (A.get('privacyPolicyUrl'), V.get('supportUrl')):
            if u and u not in checked_urls:
                checked_urls.add(u)
                if not url_ok(u): add('BLOCKER', '5.1.1 link', f'Link does not open: {u}')
        if not A.get('privacyPolicyUrl'): add('BLOCKER', '5.1.1 privacy', f'[{loc}] no privacy policy link.')
    en = al.get('en-US', {})
    if display and en.get('name'):
        dn, sn = display.lower(), en['name'].lower()
        if dn not in sn and not set(re.findall(r'\w+', dn)) & set(re.findall(r'\w+', sn)):
            add('WARNING', '2.3.8 name match', f'Device name "{display}" and store name "{en["name"]}" share no word. Localize the display name.')
    # review details
    ver = asc_json(['versions', 'list', '--app', app_id, '--version', version, '--platform', 'IOS'])
    vid = (ver.get('data') or [{}])[0].get('id')
    if vid:
        rd = asc_json(['review', 'details-for-version', '--version-id', vid]).get('data', {}).get('attributes', {})
        notes = rd.get('notes') or ''
        if rd.get('demoAccountRequired') and not rd.get('demoAccountName'):
            add('BLOCKER', '2.1 demo account', 'Demo account is marked "required" but no credentials are set. If there is no login, set it to false.')
        if not re.search(r'about this app|template|app builder', notes, re.I):
            add('WARNING', '4.2.6 / 4.3', 'Review notes lack an "About this app" section (own code, no template/app builder, target user, the gap it fills); add it against first-submission rejections.')
        if len(notes) < 200: add('WARNING', '2.1 review notes', 'Review notes are very short; write to the template (what it does, how to test, permissions, purchase path).')
        if sat_hits and not re.search(r'different|unique|what makes', notes, re.I):
            add('BLOCKER', '4.3(b) saturated category', f'Saturated-category signal ({", ".join(sorted(sat_hits))}). Add a "What makes it different" section to the review notes and make the difference visible on the first screen.')
        b = asc_json(['versions', 'view', '--version-id', vid, '--include-build']).get('data', {}).get('relationships', {}).get('build', {}).get('data')
        if not b: add('BLOCKER', '2.1 build', 'No build is attached to the version.')
    add('MANUAL', 'age rating', 'Is the age-rating questionnaire current? New social-media / Shared Location / Dating and Relationships questions apply to recent submissions.')
    add('MANUAL', '2.3.14 assets', 'Do screenshots and creative assets avoid price / "free" / "#1" / unverifiable claims? Check the images by eye.')
    if sat_hits:
        add('MANUAL', '4.3(b) difference', 'Saturated category: the first 3 screenshots and the first launch must show your distinctive feature (see references/guideline-4.3.md).')


def check_shared_assets(root, compare_roots):
    """4.3(a): the same non-trivial image/asset bytes shared across your own apps."""
    def asset_hashes(r):
        h = {}
        for d, dirs, files in os.walk(r):
            dirs[:] = [x for x in dirs if x not in SKIP_DIRS and not x.endswith('.xcarchive')]
            for f in files:
                if f.lower().endswith(('.png', '.jpg', '.jpeg', '.pdf', '.svg')):
                    p = os.path.join(d, f)
                    try:
                        b = open(p, 'rb').read()
                    except Exception:
                        continue
                    if len(b) < 4096: continue  # skip tiny glyphs/1px assets
                    h.setdefault(hashlib.sha256(b).hexdigest(), []).append(p)
        return h
    mine = asset_hashes(root)
    for other in compare_roots:
        if not os.path.isdir(other): continue
        theirs = asset_hashes(other)
        shared = set(mine) & set(theirs)
        for digest in sorted(shared):
            a = os.path.relpath(mine[digest][0], root)
            b = os.path.relpath(theirs[digest][0], other)
            add('WARNING', '4.3(a) shared asset', f'Byte-identical asset in two of your apps: {a}  ==  {os.path.basename(other)}:{b}. Reviewers flag reused assets as clones.')


def emit(fmt, fail_on):
    order = {'BLOCKER': 0, 'WARNING': 1, 'MANUAL': 2}
    seen = []
    for item in sorted(F, key=lambda x: order.get(x[0], 9)):
        if item not in seen: seen.append(item)
    nb = sum(1 for x in seen if x[0] == 'BLOCKER')
    nw = sum(1 for x in seen if x[0] == 'WARNING')
    nm = sum(1 for x in seen if x[0] == 'MANUAL')
    if fmt == 'json':
        print(json.dumps({
            'version': __version__,
            'summary': {'blocker': nb, 'warning': nw, 'manual': nm},
            'findings': [{'level': l, 'guideline': a, 'message': m} for l, a, m in seen],
        }, indent=2, ensure_ascii=False))
    else:
        for lvl, area, msg in seen:
            print(f'{lvl:8} {area:28} {msg}')
        print(f'\nRESULT: {nb} blocker, {nw} warning, {nm} manual check.  (preflight {__version__})')
    threshold = {'never': 99, 'warning': nb + nw, 'blocker': nb}.get(fail_on, nb)
    sys.exit(1 if threshold else 0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--project', required=True)
    ap.add_argument('--app-bundle')
    ap.add_argument('--asc-app'); ap.add_argument('--version', default='1.0')
    ap.add_argument('--shots', help='screenshot root with <locale>/ subfolders; OCR-scans --shot-locales')
    ap.add_argument('--shot-locales', default='en-US')
    ap.add_argument('--compare-root', action='append', default=[], help='another of your project dirs, for the 4.3(a) shared-asset check (repeatable)')
    ap.add_argument('--format', choices=['text', 'json'], default='text')
    ap.add_argument('--fail-on', choices=['never', 'blocker', 'warning'], default='blocker',
                    help='exit code 1 when a finding at this level or above exists (default: blocker)')
    a = ap.parse_args()
    info = None
    app = open_bundle(a.app_bundle) if a.app_bundle else None
    if app:
        info = plistlib.load(open(os.path.join(app, 'Info.plist'), 'rb'))
    code = check_source(a.project, info)
    if app: check_bundle(app, code)
    else: add('MANUAL', 'build', 'No build given (--app-bundle): entitlement and framework checks were skipped.')
    import extra_checks as X
    X.release_hygiene(add, code, a.project)
    X.permission_localization(add, a.project, code)
    X.cross_platform_permissions(add, a.project)
    X.upcoming_requirements(add)
    if a.compare_root: check_shared_assets(a.project, a.compare_root)
    if a.asc_app:
        check_asc(a.asc_app, a.version, info, code)
        X.age_rating(add, a.asc_app)
        X.purchases(add, a.asc_app)
        X.portfolio(add, a.asc_app, (info or {}).get('CFBundleDisplayName', ''))
    if a.shots: X.ocr_shots(add, a.shots, a.shot_locales.split(','))
    emit(a.format, a.fail_on)


if __name__ == '__main__':
    main()
