"""Extra preflight checks: screenshot OCR, age rating, IAP/subscription readiness,
release-build hygiene, remote config, permission-string localization and
cross-platform permission packages. Imported by preflight.py; every check is read-only."""
import glob, json, os, re, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
PRICE_IMG = re.compile(r'\b(free|gratis|gratuit|kostenlos|gratuito|бесплатно|無料|免费|무료)\b|\d+\s?% off|\bsale\b|[\$€£₺]\s?\d', re.I)
CLAIM_IMG = re.compile(r'#\s?1 (app|game)|no\.? ?1\b|number one|best (app|game)|award|top rated|\d(\.\d)?\s?★|million (users|downloads)', re.I)
BRAND_IMG = re.compile(r'\b(tiktok|instagram|whatsapp|snapchat|android|google play|netflix|chatgpt)\b', re.I)
EXPLICIT_IMG = re.compile(r'\b(sex|sexy|nsfw|porn|nude|naked|18\+|xxx|horny)\b', re.I)


def ocr_shots(add, shots_dir, locales=('en-US',)):
    ocr = os.path.join(HERE, 'ocr')
    if not os.path.exists(ocr):
        subprocess.run(['swiftc', '-O', os.path.join(HERE, 'ocr.swift'), '-o', ocr], capture_output=True)
    files = []
    for loc in locales:
        files += sorted(glob.glob(os.path.join(shots_dir, loc, '*.png')) + glob.glob(os.path.join(shots_dir, loc, '*.jpg')))
    if not files:
        add('MANUAL', '2.3 screenshots', f'No {",".join(locales)} images found under {shots_dir}; OCR skipped.'); return
    def run(fs):
        res = {}
        for line in subprocess.run([ocr, *fs], capture_output=True, text=True, timeout=1800).stdout.splitlines():
            if '\t' in line:
                pth, txt = line.split('\t', 1); res[pth] = txt
        return res
    texts = run(files)
    for f in files:  # Vision sometimes returns nothing under load: retry one by one
        if len(texts.get(f, '').strip()) < 3: texts.update(run([f]))
    for path, text in texts.items():
        name = '/'.join(path.split('/')[-2:])
        for rx, lvl, area in ((PRICE_IMG, 'WARNING', '2.3.7 / 2.3.14 price in image'), (CLAIM_IMG, 'WARNING', '2.3.14 unverifiable claim'),
                              (BRAND_IMG, 'BLOCKER', '2.3.10 / 5.2 brand in image'), (EXPLICIT_IMG, 'BLOCKER', '1.1 / 2.3.8 explicit in image')):
            m = rx.search(text)
            if m: add(lvl, area, f'{name}: "{m.group(0)}" (OCR: {text[:90]})')
        if len(text.strip()) < 3:
            add('WARNING', '2.3.3 screenshot', f'{name}: almost no text/UI was read; check that it shows a real app screen.')


def asc_json(args):
    r = subprocess.run(['asc', *args, '--output', 'json'], capture_output=True, text=True)
    try: return json.loads(r.stdout)
    except Exception: return {}


def age_rating(add, app_id):
    a = asc_json(['age-rating', 'view', '--app', app_id]).get('data', {}).get('attributes', {})
    if not a: add('MANUAL', 'age rating', 'Could not read the age-rating questionnaire.'); return
    missing = [k for k in ('datingAndRelationships', 'sharedLocation', 'socialMedia', 'messagingAndChat', 'userGeneratedContent', 'advertising')
               if a.get(k) is None]
    if missing:
        add('BLOCKER', 'age rating', f'Unanswered newer questions: {", ".join(missing)}. Required for recent submissions.')
    if a.get('matureOrSuggestiveThemes') == 'FREQUENT_OR_INTENSE' or a.get('sexualContentOrNudity') not in (None, 'NONE'):
        add('MANUAL', '2.3.8 metadata', 'Mature content is flagged: store text and images must still be 4+ appropriate (2.3.8).')
    return a


def purchases(add, app_id):
    iaps = asc_json(['iap', 'list', '--app', app_id]).get('data', [])
    subs = asc_json(['subscriptions', 'list', '--app', app_id]).get('data', [])
    for x in iaps + subs:
        at = x.get('attributes', {}); pid, st = at.get('productId'), at.get('state')
        if st in ('MISSING_METADATA', 'DEVELOPER_ACTION_NEEDED', 'REJECTED'):
            add('BLOCKER', '2.1(b) IAP', f'{pid}: state {st}.')
        elif st == 'READY_TO_SUBMIT':
            add('MANUAL', '2.1(b) IAP', f'{pid}: READY_TO_SUBMIT. On a first version, attach it to the submission.')
    for x in iaps:
        shots = asc_json(['iap', 'review-screenshots', 'list', '--iap-id', x['id']]).get('data')
        if shots == []:
            add('BLOCKER', '2.1(b) IAP', f'{x["attributes"].get("productId")}: no review screenshot.')
    return iaps, subs


def release_hygiene(add, code, root):
    for p, t in code.items():
        rel = os.path.relpath(p, root)
        # launch arguments / debug switches outside #if DEBUG
        stripped = re.sub(r'#if DEBUG.*?#endif', '', t, flags=re.S)
        m = re.search(r'ProcessInfo\.processInfo\.arguments|UserDefaults\.standard\.bool\(forKey: "-?(debug|demo|unlock|premium|showPaywall)', stripped, re.I)
        if m: add('WARNING', '2.5.19 debug switch', f'{rel}: {m.group(0)[:60]} outside #if DEBUG; may count as hidden behavior in Release.')
        if re.search(r'RemoteConfig|remoteConfig\.|configValue\(forKey|Statsig|LaunchDarkly|Optimizely|GrowthBook|featureFlag|ab_?test|experiment', stripped, re.I):
            add('WARNING', '2.5.19 / 2.3.1 / 2.5.2 remote config', f'{rel}: remote config / feature flag / remote experiment. This is a recurring rejection source: (a) turning on a feature, paywall or UI the reviewer did not see is bait-and-switch (2.3.1 / 3.1.2); (b) a flag that gates hidden code is a dormant feature (2.5.19); (c) if the flag can change behavior by fetching logic, that edges toward 2.5.2 (no downloaded executable code). Ship the reviewed state as the default, do not flip anything right after approval, and describe in the notes exactly what each flag controls.')
        if re.search(r'(isPremium|isPro|unlocked|hasPremium)\s*=\s*true', stripped) and not re.search(r'customerInfo|entitlement|Transaction', t):
            add('WARNING', '3.1.1 unlock', f'{rel}: premium is set true by hand; unlocking should only happen through a purchase.')


def permission_localization(add, root, code):
    skip = {'build', 'DerivedData', '.git', 'Pods', 'node_modules', '.build', 'store', 'scripts'}
    lproj, xc, cat = set(), [], []
    for d, dirs, files in os.walk(root):
        dirs[:] = [x for x in dirs if x not in skip and not x.endswith(('.xcarchive', '.xcodeproj'))]
        if d.endswith('.lproj') and 'InfoPlist.strings' in files: lproj.add(d)
        for f in files:
            if f == 'InfoPlist.xcstrings': xc.append(os.path.join(d, f))
            if f == 'Localizable.xcstrings': cat.append(os.path.join(d, f))
    langs = 0
    if cat:
        try:
            s = json.load(open(cat[0]))['strings']
            langs = max((len(v.get('localizations', {})) for v in s.values()), default=0)
        except Exception: pass
    asks = any(re.search(r'requestAuthorization|requestWhenInUse|requestAccess|requestTrackingAuthorization', t) for t in code.values())
    if asks and langs >= 3 and not xc and not lproj:
        add('WARNING', '5.1.1 permission language', f'The app has ~{langs} languages but permission strings (InfoPlist.strings / InfoPlist.xcstrings) are not localized.')


# cross-platform (React Native / Expo / Flutter): a permission package installed
# but no matching iOS usage string. Warning only -- installed does not prove invocation.
CP_PACKAGES = {
    'NSCameraUsageDescription': r'react-native-vision-camera|expo-camera|react-native-camera|image_picker|camera:',
    'NSMicrophoneUsageDescription': r'expo-av|react-native-audio|@react-native-voice|record_mp3|flutter_sound',
    'NSPhotoLibraryUsageDescription': r'expo-media-library|react-native-image-picker|expo-image-picker|image_picker',
    'NSLocationWhenInUseUsageDescription': r'expo-location|react-native-geolocation|@react-native-community/geolocation|geolocator',
    'NSContactsUsageDescription': r'expo-contacts|react-native-contacts|flutter_contacts',
    'NSUserTrackingUsageDescription': r'expo-tracking-transparency|react-native-tracking-transparency|app_tracking_transparency',
    'NSBluetoothAlwaysUsageDescription': r'react-native-ble-plx|flutter_blue|expo-bluetooth',
    'NSFaceIDUsageDescription': r'expo-local-authentication|react-native-biometrics|local_auth',
}


def cross_platform_permissions(add, root):
    manifests = ''
    for name in ('package.json', 'pubspec.yaml', 'app.json', 'app.config.js', 'app.config.ts'):
        for d, dirs, files in os.walk(root):
            dirs[:] = [x for x in dirs if x not in ('node_modules', '.git', 'build', 'DerivedData', 'Pods', '.dart_tool')]
            if name in files:
                try: manifests += open(os.path.join(d, name), errors='ignore').read() + '\n'
                except Exception: pass
    if not manifests: return  # native project; nothing to do
    plist_txt = ''
    for d, dirs, files in os.walk(root):
        dirs[:] = [x for x in dirs if x not in ('node_modules', '.git', 'build', 'DerivedData', 'Pods', '.dart_tool')]
        for f in files:
            if f == 'Info.plist' or f in ('app.json', 'app.config.js', 'app.config.ts'):
                try: plist_txt += open(os.path.join(d, f), errors='ignore').read() + '\n'
                except Exception: pass
    for key, pat in CP_PACKAGES.items():
        if re.search(pat, manifests, re.I) and key not in plist_txt:
            add('WARNING', '5.1.1 permission (cross-platform)',
                f'A package needing {key} is installed, but the key was not found in Info.plist / app config. Add it (installed does not prove the API is called).')


def upcoming_requirements(add):
    """Known dated App Store requirements the scanner cannot verify from code.
    Confirm the exact wording on Apple's Upcoming Requirements / Developer News pages;
    dates are the month Apple named, not an exact day."""
    add('MANUAL', '2.3.3 iPhone Duo screenshots',
        'From April 2027, every app/game submitted to App Store Connect must include iPhone '
        'Duo screenshots (Apple Developer News, id=kkphp5qo). The Duo set is in addition to '
        'your normal iPhone screenshots, not a replacement. Uploads have been open since '
        'Oct 2026. If you are submitting near or after that date, add the Duo set.')
    add('MANUAL', '2.x iOS 27 SDK',
        'From April 2027, iOS/iPadOS uploads must be built with the iOS 27 SDK (Xcode 27) or '
        'later. Build with the latest SDK, keep a launch screen, and adopt the scene-based '
        'life cycle. Verify the current floor on Apple\'s Upcoming Requirements page.')


def portfolio(add, app_id, name):
    apps = asc_json(['apps', 'list', '--limit', '200']).get('data', [])
    words = set(re.findall(r'[a-z]{4,}', (name or '').lower())) - {'game', 'games', 'with', 'your', 'free', 'tracker', 'app'}
    for x in apps:
        if x['id'] == app_id: continue
        other = (x['attributes'].get('name') or '').lower()
        common = words & set(re.findall(r'[a-z]{4,}', other))
        if len(common) >= 2:
            add('WARNING', '4.3(a) portfolio', f'"{x["attributes"].get("name")}" on your account shares words: {", ".join(sorted(common))}. If they do the same job, merge them.')
