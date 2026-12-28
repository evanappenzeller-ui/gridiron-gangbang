"""Browser fixtures for the personalized team page. No live news, score, or account requests."""
import json
from pathlib import Path

from playwright.sync_api import expect


EVAN, MASON, SHARED = 'a' * 20, 'b' * 20, 'c' * 20
URL = 'https://www.espn.com/nfl/story/_/id/'
NAMES = {'evan': 'Justin Jefferson', 'mason': 'Bo Nix'}

# Browser-only aliases keep review screenshots free of member names and personalized team names.
DEMO = {
    'ben': ('Blake', 'Stallions'), 'corbin': ('Casey', 'Moonshots'), 'dresden': ('Avery', 'Outlaws'),
    'mitch': ('Quinn', 'Blazers'), 'evan': ('Alex', 'Night Hawks'), 'jackson': ('Morgan', 'Cyclones'),
    'jacob': ('Drew', 'Desert Rush'), 'jaymin': ('Kai', 'Thunder'), 'jayton': ('Reese', 'Red Zone'),
    'john': ('Rory', 'Iron City'), 'mason': ('Taylor', 'Warriors'), 'sayer': ('Robin', 'Renegades')
}


def capture_layout(page, out, name, view, widths=(1440, 390)):
    """Capture the active screen after navigation and responsive layout have settled."""
    screen = page.locator('#stage > .tab-layer:not([hidden]):not(.is-tab-card) > '
                          f'.screen.v-{view}:not([data-under]):not(.is-animating)')
    expect(screen).to_be_visible()
    for width in widths:
        page.set_viewport_size({'width': width, 'height': 900})
        screen.evaluate("""async el => {
            el.scrollTop = 0;
            await document.fonts.ready;
            await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        }""")
        if width in (390, 1440):
            wallpaper = screen.evaluate(r"""async el => {
                const style = getComputedStyle(el);
                const urls = [...style.backgroundImage.matchAll(/url\("([^"]+)"\)/g)];
                const url = urls.map(m => m[1]).find(src => src.includes('/wall-'));
                const image = new Image();
                if (url) {
                    image.src = url;
                    await image.decode().catch(() => {});
                }
                return {
                    attachments: style.backgroundAttachment.split(/,\s*/),
                    url, loaded: image.naturalWidth > 0 && image.naturalHeight > 0
                };
            }""")
            # 'scroll' anchors the wallpaper to the screen's border, not its scrolling content.
            assert set(wallpaper['attachments']) == {'scroll'} and wallpaper.get('url') and wallpaper['loaded'], (
                f'{name} wallpaper at {width}px: {wallpaper}')
            if width == 390 and screen.locator('.lt').count():
                header = screen.locator('.lt').evaluate("""el => ({
                    height: el.getBoundingClientRect().height,
                    title: parseFloat(getComputedStyle(el.querySelector('.lt-title')).fontSize)
                })""")
                assert header['height'] <= 125 and header['title'] <= 34, f'{name} mobile header: {header}'
        # Playwright removes this presentation-only stylesheet immediately after capture.
        aliases = ''.join(f'.av[data-avk="{key}"] .av-mono {{font-size:0!important}}'
                          f'.av[data-avk="{key}"] .av-mono::after {{content:"{names[0][:2].upper()}";font-size:calc(var(--sz,32px)*.41)}}'
                          for key, names in DEMO.items())
        page.screenshot(path=str(out / f'{name}-{width}.png'), animations='disabled', style=aliases)
        overflow = screen.evaluate("""el => {
            const rect = el.getBoundingClientRect();
            const extra = node => node.scrollWidth - node.clientWidth;
            return {
                viewport: Math.max(-rect.left, rect.right - innerWidth),
                document: extra(document.documentElement), screen: extra(el),
                content: Math.max(0, ...[...el.querySelectorAll('.fh-overview, .fh-games')].map(extra))
            };
        }""")
        assert max(overflow.values()) <= 2, f'{name} overflow at {width}px: {overflow}'
        if width == 390 and name in ('home-evan', 'league', 'parlay') and screen.evaluate("el=>el.scrollHeight-el.clientHeight>180"):
            try:
                screen.evaluate("el => el.scrollTo({top: el.clientHeight * .7, behavior: 'instant'})")
                expect(screen.locator('.lt')).not_to_be_in_viewport()
                page.screenshot(path=str(out / f'scrolled-{name}-{width}.png'), animations='disabled', style=aliases)
            finally:
                screen.evaluate("el => el.scrollTo({top: 0, behavior: 'instant'})")


def week_fixture():
    """Keep the fixed test clock, schedule, and Yahoo snapshots in the same week after syncs."""
    league = json.loads((Path(__file__).resolve().parents[2] / 'data/league.json').read_text())
    league['seasons'] = [s for s in league['seasons'] if s['year'] <= 2026]
    season = next(s for s in league['seasons'] if s['year'] == 2026)
    season.update(inProgress=True, currentWeek=16, yahoo={'league':'101','teams':{'evan':'2','mason':'4'}})
    season['matchups'] = [m for m in season['matchups'] if m['week'] < 16]
    season['schedule'] = [m for m in season.get('schedule', []) if m['week'] == 16]
    if not season['schedule']:
        ids = list(season['teams'])
        season['schedule'] = [dict(week=16, a=a, b=b) for a, b in zip(ids[::2], ids[1::2])]
    rosters = season.setdefault('rosters', {})
    proj = season.setdefault('proj', {})
    rosters['week'] = proj['week'] = 16
    teams = rosters.setdefault('teams', {})
    # Preserve full Yahoo lineups on the current snapshot; keep both test members
    # identifiable even when trades, slot changes or archiving replace those rows.
    for manager, players in {
        'evan': [('Justin Jefferson', 'WR', 'MIN', 'WR'), ('Pat Bryant', 'WR', 'DEN', 'WR'),
                 ('Jordan Addison', 'WR', 'MIN', 'BN')],
        'mason': [('Bo Nix', 'QB', 'DEN', 'QB')],
    }.items():
        rows = teams.setdefault(manager, [])
        if not all(list(p) in rows for p in players) or any(
                row[0] in NAMES.values() and row[0] != NAMES[manager] for row in rows):
            teams[manager] = players
        for field in ('status', 'byes', 'eligible'):
            for player in players:
                rosters.get(field, {}).get(manager, {}).pop(player[0], None)
        points = proj.setdefault('teams', {}).setdefault(manager, {})
        for player in players:
            points.setdefault(player[0], 15)
    for manager in league['managers']:
        name, team = DEMO[manager['id']]
        manager.update(name=name, team=team)
        for year in league['seasons']:
            if manager['id'] in year['teams']:
                year['teams'][manager['id']] = team
    return league


def setup_team(context):
    """Register after the browser suite's network block, before the first navigation."""
    league = week_fixture()
    context.route('**/data/league.json*', lambda route: route.fulfill(json=league))

    def item(key, title, players):
        return dict(id=key, title=title, players=players, source='ESPN',
                    at='2026-12-27T11:00:00Z', url=URL + key)

    news = {'checkedAt': '2026-12-27T11:45:00Z', 'items': [
        item(EVAN, 'Justin Jefferson: practice update', [NAMES['evan']]),
        item(MASON, 'Bo Nix: practice update', [NAMES['mason']]),
        item(SHARED, 'Weekend preview: Justin Jefferson and Bo Nix', list(NAMES.values())),
    ]}
    context.route('**/data/player-news.json*', lambda route: route.fulfill(json=news))
    # Every rostered team has a confirmed, future kickoff on the fixed test clock.
    pairs = ['MIN DET', 'DEN KC', 'NO TB', 'CAR JAX', 'CLE PIT', 'SEA LAR',
             'NE NYJ', 'LV LAC', 'WSH PHI', 'HOU IND', 'SF ARI']
    events = []
    for i, pair in enumerate(pairs):
        teams = [{'homeAway': side, 'team': {'abbreviation': abbr}}
                 for side, abbr in zip(('home', 'away'), pair.split())]
        events.append({'id': str(410000001 + i), 'date': '2026-12-27T18:00:00Z',
                       'competitions': [{'competitors': teams, 'status': {'type': {'state': 'pre'}}}]})
    scores = {'season': {'year': 2026, 'type': 2}, 'week': {'number': 16}, 'events': events}
    context.route('**/football/nfl/scoreboard*', lambda route: route.fulfill(
        json=scores, headers={'Access-Control-Allow-Origin': '*'}))


def check_team(page, profile, out):
    link = page.locator('[data-team-home]')
    expect(link).to_be_visible()
    if profile == 'none':
        assert link.get_attribute('data-you') is not None
        expect(link.locator('.mt-unread')).to_be_hidden()
        return

    # Exercise the actual Yahoo roster UI with a controlled, eligible bench upgrade.
    if profile == 'evan':
        projections = page.evaluate("""async () => {
            const {DATA} = await import('/js/core/data.js');
            const points = DATA.seasons.find(s => s.inProgress).proj.teams.evan;
            const saved = {...points};
            Object.assign(points, {'Jordan Addison': 28, 'Pat Bryant': 3});
            return saved;
        }""")
    expect(link).to_have_attribute('href', '#/my-team')
    expect(link.locator('.mt-unread')).to_have_text('2')
    link.click()
    screen = page.locator('.v-my-team:not(.is-animating)')
    expect(screen).to_be_visible()
    news = screen.locator('.mt-news')

    def check_member(manager, unread):
        mine, other = (EVAN, 'mason') if manager == 'evan' else (MASON, 'evan')
        team_id = '2' if manager=='evan' else '4'
        expect(screen.locator('.mt-yahoo')).to_have_attribute('href',f'https://football.fantasysports.yahoo.com/f1/101/{team_id}/team')
        roster = screen.locator('.mt-roster')
        expect(roster.locator(f'[data-player="{NAMES[manager]}"]').first).to_be_visible()
        expect(roster.locator(f'[data-player="{NAMES[other]}"]')).to_have_count(0)
        expect(news.locator('a[data-news-id]')).to_have_count(2)
        for key in (mine, SHARED):
            expect(news.locator(f'a[data-news-id="{key}"]')).to_have_attribute('href', URL + key)
        if unread:
            expect(news.locator('.mt-unread')).to_have_text('2')
        else:
            expect(news.locator('.mt-unread')).to_be_hidden()

    check_member(profile, True)
    if profile == 'evan':
        suggestion = screen.locator('.mt-advice [data-start="Jordan Addison"]')
        expect(suggestion).to_be_visible()
        capture_layout(page, out, 'my-team', 'my-team')
        screen.locator('[data-mt-player="Pat Bryant"]').first.click()
        expect(screen.locator('.mt-detail [data-option="Jordan Addison"]').first).to_be_visible()
        capture_layout(page, out, 'compare', 'my-team', (390,))
        news.scroll_into_view_if_needed()
        page.screenshot(path=str(out / 'my-team-news.png'))
        screen.locator('[data-read-all]').click()
        check_member('evan', False)
        for manager in ('mason', 'evan'):
            page.evaluate("async id => (await import('/js/core/data.js')).setMe(id)", manager)
            check_member(manager, manager == 'mason')
            if manager == 'mason':
                expect(suggestion).to_have_count(0)
        page.evaluate("""async saved => {
            const {DATA} = await import('/js/core/data.js');
            DATA.seasons.find(s => s.inProgress).proj.teams.evan = saved;
        }""", projections)
    page.locator('#tabbar [data-tab="puzzles"]').click()
    expect(page.locator('.v-overview:not([data-under]):not(.is-animating) [data-team-home]')).to_be_visible()
    if profile == 'evan':
        expect(link.locator('.mt-unread')).to_be_hidden()
    print('PASS: roster, player news, unread count, personalized advice:', profile, flush=True)
