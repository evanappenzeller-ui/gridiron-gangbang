"""Optional player headlines for the current Yahoo rosters. Run after Yahoo sync."""
import hashlib
import json
import re
import sys
import unicodedata
import urllib.request
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html import unescape
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET

DATA = Path(__file__).resolve().parents[2] / 'data'
FEEDS = {
    'RotoWire': 'https://www.rotowire.com/rss/news.php?sport=NFL',
    'ESPN': 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/news?limit=50',
}
DOMAINS = {'RotoWire': 'rotowire.com', 'ESPN': 'espn.com'}


def fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'FantasyHub/1.0 (league player news)'})
    with urllib.request.urlopen(req, timeout=10) as response:
        return response.read(5_000_000)


def stories(source, raw):
    if source == 'RotoWire':
        for item in ET.fromstring(raw).iter('item'):
            yield (item.findtext('title'), item.findtext('link'),
                   item.findtext('pubDate') or item.findtext('{*}date'), [])
    else:
        for a in json.loads(raw)['articles']:
            tags = [c.get('description') or (c.get('athlete') or {}).get('description')
                    for c in a.get('categories') or [] if c.get('type') == 'athlete']
            yield a['headline'], a.get('links', {}).get('web', {}).get('href'), a.get('published'), tags


def norm(text):
    text = unicodedata.normalize('NFKD', text.lower())
    text = ''.join(c for c in text if not unicodedata.combining(c))
    text = re.sub(r"[’']s\b|[’'.`]", '', text)
    text = re.sub(r'\b(jr|sr|ii|iii|iv|v)\b', '', text)
    return ' '.join(re.findall('[a-z0-9]+', text))


def roster(league):
    live = [s for s in league['seasons'] if s.get('inProgress')]
    season = max(live or league['seasons'], key=lambda s: s['year'])
    return {name: pos for team in season['rosters']['teams'].values() for name, pos, *_ in team if name}


def matches(players, title, tags):
    words = ' ' + norm(title) + ' '
    names = {norm(t) for t in tags if t}
    found = []
    for name, pos in players.items():
        key = norm(name)
        if pos == 'DEF':
            if re.search(rf' {re.escape(key)} (?:defense|d st|dst|special teams) ', words):
                found.append(name)
        elif ' ' in key and (key in names or f' {key} ' in words):
            found.append(name)
    return sorted(found)


def iso(dt):
    return dt.astimezone(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')


def headline(source, title, url, stamp, tags, players, now):
    if not title or not url or not stamp or source not in DOMAINS:
        return None
    title = ' '.join(unescape(title).split())
    url = url.strip()
    if not title or len(title) > 300 or re.search(r'[\s\\\x00-\x1f]', url):
        return None
    parsed = urlsplit(url)
    domain = DOMAINS[source]
    if parsed.scheme != 'https' or parsed.netloc.lower() not in (domain, 'www.' + domain):
        return None
    try:
        dt = datetime.fromisoformat(stamp.strip().replace('Z', '+00:00'))
    except ValueError:
        dt = parsedate_to_datetime(stamp)
    if not dt.tzinfo or not now - timedelta(days=7) <= dt <= now + timedelta(minutes=5):
        return None
    matched = matches(players, title, tags)
    if not matched:
        return None
    ident = hashlib.sha256((source + ':' + url).encode()).hexdigest()[:20]
    return dict(id=ident, title=title, url=url, at=iso(dt), source=source, players=matched)


def refresh(folder=DATA, fetcher=fetch, now=None, *, check=False):
    now = now or datetime.now(timezone.utc)
    players = roster(json.loads((folder / 'league.json').read_text()))
    path = folder / 'player-news.json'
    items = []
    for source, url in FEEDS.items():
        seen, matched = 0, 0
        try:
            for row in stories(source, fetcher(url)):
                seen += 1
                try:
                    item = headline(source, *row, players, now)
                except (TypeError, ValueError, AttributeError, OverflowError):
                    continue
                if item:
                    items.append(item)
                    matched += 1
        except Exception as exc:
            print(f'Player news: {source} unavailable ({type(exc).__name__})')
        print(f'{source}: {seen} stories, {matched} roster matches this week')
    if check:
        return  # Read-only feed probe, no local or upstream writes.
    if not items:
        print('No roster headlines received; keeping previous player news.')
        return
    if path.exists():
        for old in json.loads(path.read_text())['items']:
            item = headline(old['source'], old['title'], old['url'], old['at'], old['players'], players, now)
            if item:
                items.append(item)
    seen, unique = set(), []
    for item in sorted(items, key=lambda x: x['at'], reverse=True):
        keys = {item['id'], norm(item['title'])}
        if not keys & seen:
            unique.append(item)
            seen.update(keys)
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(dict(items=unique, checkedAt=iso(now)), ensure_ascii=False, indent=2) + '\n')
    tmp.replace(path)
    print(f'Player news: {len(unique)} headlines for {len(players)} rostered players.')


if __name__ == '__main__':
    try:
        refresh(check='--check' in sys.argv[1:])
    except Exception as exc:
        print(f'Player news unavailable ({type(exc).__name__}); keeping previous file.')
