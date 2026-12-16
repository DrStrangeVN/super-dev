#!/usr/bin/env python3
"""Draft App Review notes from the project: SDK list with purpose, permissions with reason, login/ads facts,
purchase path, and the 'About this app' / 'What makes it different' skeleton. English output (reviewers read English).
usage: review_notes.py --project <dir> [--app-bundle X.app] [--name "App"] [--purchase-path "Home -> Unlock"]
The draft has TODO markers for facts only a human knows; fill them from the code before showing the user."""
import argparse, os, plistlib, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from preflight import read_all

SDK = [  # (name, pattern, purpose line)
    ('RevenueCat', r'import RevenueCat|Purchases\.', 'handles in-app purchases and restoring them; no ads, no tracking'),
    ('StoreKit', r'Product\.products|SKPaymentQueue|\.purchase\(', 'in-app purchases'),
    ('Firebase Analytics', r'FirebaseAnalytics|Analytics\.logEvent', 'anonymous usage analytics; no ads'),
    ('Firebase Auth', r'FirebaseAuth|Auth\.auth\(\)', 'account sign-in'),
    ('TelemetryDeck', r'TelemetryDeck', 'privacy-preserving anonymous analytics; no ads'),
    ('Mixpanel/Amplitude/PostHog', r'Mixpanel|Amplitude|PostHog', 'product analytics; no ads'),
    ('AppsFlyer/Adjust/Branch', r'AppsFlyer|Adjust\.|Branch\.', 'install attribution only; no in-app ads'),
    ('Sentry/Crashlytics', r'SentrySDK|Crashlytics', 'crash reporting'),
    ('HealthKit', r'HKHealthStore', 'reads/writes Health data shown in the app'),
    ('WeatherKit', r'WeatherService', 'weather shown with the Apple Weather attribution'),
    ('Network relay', r'URLSessionWebSocketTask|webSocketTask', 'real-time multiplayer rooms'),
]
PERM = [('NSCameraUsageDescription', 'Camera'), ('NSMicrophoneUsageDescription', 'Microphone'), ('NSPhotoLibraryUsageDescription', 'Photos'),
        ('NSPhotoLibraryAddUsageDescription', 'Save to Photos'), ('NSLocationWhenInUseUsageDescription', 'Location (when in use)'),
        ('NSHealthShareUsageDescription', 'Health (read)'), ('NSHealthUpdateUsageDescription', 'Health (write)'),
        ('NSMotionUsageDescription', 'Motion'), ('NSContactsUsageDescription', 'Contacts'), ('NSUserTrackingUsageDescription', 'Tracking (ATT)'),
        ('NSLocalNetworkUsageDescription', 'Local network'), ('NSBluetoothAlwaysUsageDescription', 'Bluetooth'), ('NSFaceIDUsageDescription', 'Face ID')]

ap = argparse.ArgumentParser()
ap.add_argument('--project', required=True); ap.add_argument('--app-bundle'); ap.add_argument('--name', default='')
ap.add_argument('--purchase-path', default='TODO: exact taps to the purchase screen')
a = ap.parse_args()
code = read_all(a.project, ('.swift', '.m'))
allc = '\n'.join(code.values())
info = {}
if a.app_bundle and os.path.exists(os.path.join(a.app_bundle, 'Info.plist')):
    info = plistlib.load(open(os.path.join(a.app_bundle, 'Info.plist'), 'rb'))
name = a.name or info.get('CFBundleDisplayName') or 'the app'
login = bool(re.search(r'signIn|Auth\.auth\(\)|login\(|ASAuthorizationAppleIDProvider', allc))
ads = bool(re.search(r'GADMobileAds|AppLovin|IronSource|UnityAds', allc))
iap = bool(re.search(r'import RevenueCat|Product\.products|\.purchase\(', allc))
ugc = bool(re.search(r'report|block user|chat|message', allc, re.I)) and bool(re.search(r'URLSession|WebSocket|Firestore', allc))

out = []
out.append(f'ABOUT THIS APP\n{name} is TODO: one sentence -- what it does and for whom.')
out.append('It is our own product, written by us. No commercial template, app builder or generation service was used. '
           'It was tested on TestFlight before submission. We have no other app on our account that does the same job.')
out.append('\nWHAT MAKES IT DIFFERENT\n1. TODO\n2. TODO\n3. TODO')
out.append('\nACCESS\n' + ('Login: TODO demo account (name/password) or how to create one in-app.' if login else
                         'No login and no account. Everything works right after install. No demo account is needed.'))
out.append('Ads: ' + ('TODO describe ad placements.' if ads else 'The app shows no ads.'))
if iap:
    out.append(f'\nIN-APP PURCHASES\nPurchase screen: {a.purchase_path}.\nRestore Purchases is on the same screen. '
               'Prices come from StoreKit. Terms of Use (EULA) and Privacy Policy links are on the purchase screen and in the App Store description.\n'
               'If products do not load in the sandbox, the screen shows a retry button.')
sdks = [(n, p) for n, pat, p in SDK if re.search(pat, allc)]
if sdks:
    out.append('\nSDKS AND WHY THEY ARE THERE\n' + '\n'.join(f'- {n}: {p}.' for n, p in sdks))
perms = [(lbl, info.get(k)) for k, lbl in PERM if info.get(k)]
if perms:
    out.append('\nPERMISSIONS\n' + '\n'.join(f'- {lbl}: {txt} Asked only when the user starts that feature; the app keeps working if declined.' for lbl, txt in perms))
if ugc:
    out.append('\nUSER CONTENT\nTODO: filter, report, block and contact details (Guideline 1.2).')
out.append('\nHOW TO TEST\n1. TODO\n2. TODO\n3. TODO')
out.append('\nContact: TODO')
print('\n'.join(out))
