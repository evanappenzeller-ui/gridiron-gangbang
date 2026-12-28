"""Exercise the news importer offline, without touching league data."""
import json
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'yahoo'))
import player_news as news

now = datetime(2026, 12, 27, 17, tzinfo=timezone.utc)
teams = {'a': [['T.J. Hockenson', 'TE', 'MIN', 'BN'], ['James Cook III', 'RB', 'BUF', 'RB']],
         'b': [["Ja'Marr Chase", 'WR', 'CIN', 'IR'], ['Jets', 'DEF', 'NYJ', 'DEF']]}
league = {'seasons': [{'year': 2026, 'inProgress': True, 'rosters': {'teams': teams}}]}
rss = b"""<rss><channel>
<item><title>TJ Hockenson: Moves up</title><link>https://www.rotowire.com/news/1</link>
<pubDate>Sun, 27 Dec 2026 10:00:00 -0500</pubDate></item>
<item><title>James Cook: Bad URL</title><link>https://www.rotowire.com@fake.test/</link>
<pubDate>Sun, 27 Dec 2026 11:00:00 -0500</pubDate></item>
<item><title>James Cook: Old item</title><link>https://www.rotowire.com/news/2</link>
<pubDate>Sat, 19 Dec 2026 11:00:00 -0500</pubDate></item>
</channel></rss>"""


def espn(*titles):
    return json.dumps({'articles': [
        {'headline': title, 'published': news.iso(now), 'links': {'web': {'href': f'https://www.espn.com/{i}'}},
         'categories': [{'type': 'athlete', 'description': 'James Cook'}] if i == 0 else []}
        for i, title in enumerate(titles)]})


with tempfile.TemporaryDirectory() as t:
    folder = Path(t)
    (folder / 'league.json').write_text(json.dumps(league))
    out = folder / 'player-news.json'
    feeds = {news.FEEDS['RotoWire']: rss, news.FEEDS['ESPN']: espn(
        'Bills RB returns', 'Ja’Marr Chase’s status', 'Jets defense holds', 'Jets win',
        'Cook returns', 'James Cooke', 'Jets defense holds', 'James Cook: bad URL').replace(
            'https://www.espn.com/7', 'javascript:alert(1)')}
    news.refresh(folder, feeds.__getitem__, now, check=True)
    assert not out.exists(), 'Read-only smoke check must not publish its sample'
    news.refresh(folder, feeds.__getitem__, now)
    data = json.loads(out.read_text())
    assert data['checkedAt'] == news.iso(now)
    assert [i['players'] for i in data['items']] == [
        ['James Cook III'], ["Ja'Marr Chase"], ['Jets'], ['T.J. Hockenson']]
    assert data['items'][-1]['at'] == '2026-12-27T15:00:00Z'
    old = out.read_bytes()
    news.refresh(folder, lambda url: b'invalid', now + timedelta(hours=1))
    assert out.read_bytes() == old
    del feeds[news.FEEDS['RotoWire']]
    news.refresh(folder, feeds.__getitem__, now + timedelta(days=1))
    assert len(json.loads(out.read_text())['items']) == 4, 'Other source survives a single-feed outage'
    now += timedelta(days=8)
    feeds[news.FEEDS['ESPN']] = espn('New week')
    news.refresh(folder, feeds.__getitem__, now)
    assert [i['title'] for i in json.loads(out.read_text())['items']] == ['New week']
print('PASS: roster matching, timezones, deduplication, expiry, unsafe URLs and feed outages')
