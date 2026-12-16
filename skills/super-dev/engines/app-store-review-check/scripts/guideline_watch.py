#!/usr/bin/env python3
"""Has Apple changed the App Review Guidelines since you last read them?
Compares the page's 'Last Updated' date with references/known_version.txt and lists recent Developer News
titles about App Review / requirements. usage: guideline_watch.py [--ack]  (--ack stores the current date as known)"""
import os, re, sys, urllib.request

REF = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'references', 'known_version.txt')

def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (Macintosh) guideline-watch'})
    return urllib.request.urlopen(req, timeout=30).read().decode('utf-8', 'ignore')

page = get('https://developer.apple.com/app-store/review/guidelines/')
m = re.search(r'Last Updated:?\s*</?[^>]*>?\s*([A-Z][a-z]+ \d{1,2}, \d{4})', page) or re.search(r'Last Updated:?\s*([A-Z][a-z]+ \d{1,2}, \d{4})', re.sub('<[^>]+>', ' ', page))
current = m.group(1) if m else 'unknown'
known = open(REF).read().strip() if os.path.exists(REF) else ''
print(f'Guidelines last updated: {current}  (known: {known or "none"})')
if current != known:
    print('>>> CHANGED: read the new sections, update references/field-tips.md if needed, then run with --ack')
try:
    news = re.sub('<[^>]+>', '\n', get('https://developer.apple.com/news/'))
    titles = [t.strip() for t in news.split('\n') if re.search(r'App Review|Guideline|requirement|age rating|SDK|App Store Connect', t) and 15 < len(t.strip()) < 140]
    seen = []
    for t in titles:
        if t not in seen: seen.append(t)
    print('\nRecent Developer News titles:'); [print(' -', t) for t in seen[:12]]
except Exception as e:
    print('news fetch failed:', e)
if '--ack' in sys.argv and current != 'unknown':
    open(REF, 'w').write(current); print('stored', current)
