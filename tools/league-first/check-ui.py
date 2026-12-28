"""Browser regression checks using local fixtures. All external requests are blocked; no production writes."""
import functools, http.server, json, threading, shutil
from datetime import datetime, timezone
from pathlib import Path
from playwright.sync_api import sync_playwright
from team_browser import DEMO, capture_layout, check_team, setup_team
ROOT=Path(__file__).resolve().parents[2]
OUT=Path('/tmp/hub-checks');OUT.mkdir(exist_ok=True)
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{server.server_port}'
GAMES={
 '17-0':'[data-sv-play]',
 'drill':'[data-dr-field]',
 'kick':'[data-kk-cv]',
 'return':'[data-rm-go]',
 'blitz':'[data-bb-play]',
 'dynasty':'[data-dy-start].is-ready',
 'keep':'[data-rl-house]',
}

def check_games(page,profile):
 menu=page.locator('.v-more .fh-games')
 assert set(menu.locator('[data-game]').evaluate_all('(els)=>els.map(e=>e.dataset.game)'))=={'daily',*GAMES}
 for game in GAMES:
  item=menu.locator(f'[data-game="{game}"]')
  if profile=='none' and game in ('dynasty','keep'):
   assert item.get_attribute('data-you') is not None,game
  else:
   assert item.get_attribute('href')=='#/puzzles/'+game,game
 if profile!='evan': return
 capture_layout(page,OUT,'more','more',(1440,320,390))
 # Use existing save keys to bypass the optional introductory story in this isolated context.
 page.evaluate("localStorage.setItem('gg-keepfall-lore-seen','3')")
 for game,ready in GAMES.items():
  print('Opening',game,flush=True)
  try:
   menu.locator(f'[data-game="{game}"]').click()
   page.wait_for_url('**/#/puzzles/'+game+'*',timeout=12000)
   screen=page.locator(f'.screen[data-path^="/puzzles/{game}"]:not(.is-animating)')
   screen.locator(ready).first.wait_for(state='visible',timeout=15000)
   assert not screen.locator('[data-screen-retry]').count(),game
   page.screenshot(path=str(OUT/f'game-{game}.png'))
   if game in ('dynasty','keep'):
    selector='[data-dy-start] [data-dy-exit]' if game=='dynasty' else '[data-rl-exit]'
    screen.locator(selector).click()
    page.locator('.sh-action [data-as="0"]').click()
   else:
    screen.locator('[data-bb-back]' if game=='blitz' else '[data-nav-back]').click()
   page.wait_for_url('**/#/more',timeout=10000)
   page.locator('.v-more:not([data-under]):not(.is-animating) .fh-games').wait_for()
   assert page.locator('#tabbar [data-tab="more"][aria-current="page"]').is_visible(),game
  except Exception:
   page.screenshot(path=str(OUT/f'failed-{game}.png'))
   print(game,page.url,page.locator('body').inner_text()[:600],flush=True)
   raise

with sync_playwright() as p:
 browser=p.chromium.launch(headless=True, executable_path=shutil.which('google-chrome'))
 for profile in ['evan','mason','none']:
  context=browser.new_context(viewport={'width':1440,'height':1000},service_workers='block',timezone_id='America/Phoenix')
  context.route('**/*',lambda r:r.continue_() if r.request.url.startswith(URL+'/') and '/audio/' not in r.request.url else r.abort())
  setup_team(context)
  fixtures = {
   '2025-w17': {'evan':dict(by='evan',bet='Archive-only leg: Eagles win',nick='Alex',me='evan',at=1)},
   '2026-w16': {who:dict(by=who,bet=bet,nick=DEMO[who][0],me=who,at=1)
                for who, bet in [('corbin','Justin Jefferson 5+ receptions'), ('ben','Vikings win'), ('jackson','Bo Nix 200+ passing yards')]}
  }
  context.add_init_script("localStorage.setItem('gg-welcome','1');localStorage.setItem('gg-me',"+json.dumps(profile)+");localStorage.setItem('gg-dev-lay',"+json.dumps(json.dumps(fixtures))+");")
  page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.clock.set_fixed_time(datetime(2026,12,27,12,tzinfo=timezone.utc))
  page.goto(URL,wait_until='networkidle');page.wait_for_selector('.fh-overview')
  assert page.locator('#tabbar button.tab').count()==5
  assert all(page.locator('#tabbar .tab-lb').nth(i).is_visible() for i in range(5))
  page.wait_for_selector('.sb-feature')
  assert page.locator('[data-match]').count()>=1
  assert page.locator('[data-match][aria-pressed=true]').count()==1
  if profile!='none':
   page.wait_for_selector('[data-team-home] .mt-unread')
   page.locator('#tabbar [data-tab="team"] .tab-dot').wait_for(state='visible',timeout=5000)
  capture_layout(page,OUT,f'home-{profile}','overview',(1440,320,390))
  if profile=='evan':
   other=page.locator('.sb-game').nth(1)
   selected=other.get_attribute('data-match')
   other.click()
   page.wait_for_function("id => document.querySelector('.sb-game[aria-pressed=true]').dataset.match===id",arg=selected)
   page.locator('.sb-feature a[href^="#/live?match="]').click()
   page.wait_for_selector('.sh-ll')
   assert page.locator('.sh-ll .ll-lu-w').is_visible()
   page.keyboard.press('Escape')
   page.locator('.v-live [data-nav-back]').click()
   page.wait_for_selector('.v-overview:not([data-under]) .sb-feature')
   page.locator('.sb-game').first.click()
  check_team(page,profile,OUT)
  if profile=='evan': page.locator('#tabbar [data-tab="team"] .tab-dot').wait_for(state='hidden',timeout=5000)
  page.locator('.sb-head [href="#/live"]').click();page.wait_for_url('**/#/live')
  page.wait_for_selector('.v-live [data-ll-g]')
  if profile!='none':
   assert page.locator('.v-live .sc-mine [data-ll-g]').count()==1
   assert DEMO[profile][0] in page.locator('.v-live .sc-mine [data-ll-g]').first.get_attribute('aria-label')
  else: assert page.locator('.v-live .sc-mine').count()==0
  if profile=='evan':
   capture_layout(page,OUT,'scores','live',(1440,320,390))
   assert page.locator('[data-lg-mode]').evaluate_all("""tabs => tabs.every(t=>t.innerText.trim()===t.getAttribute('aria-label')&&getComputedStyle(t,'::after').content==='none')""")
  page.locator('#tabbar [data-tab="league"]').click();page.wait_for_url('**/#/league/standings');page.wait_for_selector('.v-league .hl-body')
  page.wait_for_selector('.v-league .ex-now tbody tr')
  assert page.locator('.v-league .ex-now tbody tr').count()==len(DEMO)
  selected=page.locator('.v-league .ex-now tr.is-me')
  if profile=='none': assert not selected.count()
  else: assert DEMO[profile][0] in selected.inner_text()
  if profile=='evan':
   capture_layout(page,OUT,'league','league',(1440,320,390))
   for tab in ('rivalries','finder','rewind'):
    page.locator(f'.ex-tabs [data-value="{tab}"]').click()
    page.wait_for_selector('.ex-view')
    if tab=='rivalries':
     page.select_option('.ex-a select','evan')
     page.select_option('.ex-b select','corbin')
     page.wait_for_selector('.ex-series')
     page.locator('.ex-story').filter(has_text='0.08').wait_for()
     page.select_option('.ex-scope select','all')
     assert page.locator('a.ex-game').count()>=10
     page.select_option('.ex-scope select','regular')
    elif tab=='finder':
     page.wait_for_selector('.ex-q select')
     assert page.locator('a.ex-game').count()>=7
     page.select_option('.ex-q select','close')
     page.locator('.ex-margin').filter(has_text='0.04').first.wait_for()
    else:
     page.select_option('.ex-y select','2024')
     page.wait_for_url('**/*y=2024*')
     page.select_option('.ex-w select','9')
     page.get_by_text('Week 9 results',exact=True).wait_for()
     assert page.locator('.ex-table tbody tr').count()==12
    capture_layout(page,OUT,tab,'league',(1440,320,390))
   game=page.locator('.ex-view a.ex-game').first
   game.click()
   page.wait_for_selector('.v-overview .sb-feature')
   assert page.locator('.sb-tools [data-week]').input_value()=='9'
   assert page.locator('.sb-tools [data-season]').input_value()=='2024'
   page.locator('.sb-tools a').click()
   page.wait_for_selector('.sb-tools [data-week] option:checked[value="16"]',state='attached')
  page.evaluate("location.hash='/league/seasons?y=2025'")
  page.wait_for_selector('.v-league .ls-full[href="#/standings/2025"]')
  assert "didn't load" not in page.locator('body').inner_text()
  page.screenshot(path=str(OUT/f'archive-{profile}.png'))
  page.locator('#tabbar [data-tab="lay"]').click();page.wait_for_url('**/#/lay');page.wait_for_selector('[data-lay-year]')
  page.wait_for_selector('.v-lay .ly-entry')
  if profile=='evan':
   capture_layout(page,OUT,'parlay','lay',(1440,320,390))
   page.locator('[data-ly-filter="open"]').click()
   assert page.locator('.v-lay [data-ly-leg]').count()==3
   page.locator('.v-lay [data-ly-leg] summary').first.click()
   page.wait_for_selector('.v-lay [data-ly-leg][open]')
   page.locator('[data-ly-filter="hit"]').click()
   assert not page.locator('.v-lay [data-ly-leg]').count()
   page.locator('[data-ly-filter="all"]').click()
   page.locator('[data-ly-panel="stats"]').click()
   page.wait_for_selector('.ly-board')
   capture_layout(page,OUT,'stats','lay',(1440,390))
   page.locator('[data-ly-panel="week"]').click()
   page.locator('.ly-in').fill('Draft for Evan')
   for manager in ('mason', 'none', 'evan'):
    page.evaluate("async id => (await import('/js/core/data.js')).setMe(id)", manager)
    if manager=='none':
     page.locator('.ly-entry [data-you]').get_by_text('Pick who you are',exact=True).wait_for()
    else:
     page.locator('.ly-who').get_by_text(DEMO[manager][0],exact=True).wait_for(timeout=5000)
     assert page.locator('.ly-in').input_value()=='', 'Parlay draft leaked across members'
   print('PASS: parlay draft isolation and guest profile prompt',flush=True)
  page.select_option('[data-lay-year]','2025')
  archived=page.locator('.v-lay [data-ly-slip="2025-17"]')
  archived.locator('summary').click()
  archived.get_by_text('Archive-only leg: Eagles win').wait_for()
  assert 'Archive-only leg: Eagles win' in page.locator('body').inner_text(),'Archived Firebase-only/stand-in leg missing'
  assert not page.locator('.ly-in').is_visible(),'Archive must not show entry form'
  page.screenshot(path=str(OUT/f'parlay-{profile}.png'))
  page.select_option('[data-lay-year]','2026')
  page.wait_for_selector('.v-lay .ly-entry')
  if profile!='none':
   for team in ('Eagles','Chiefs'):
    if team=='Chiefs': page.locator('[data-ly-edit]').first.click()
    page.locator('.ly-in').fill(team+' win')
    page.locator('[data-ly-submit]').click()
    page.wait_for_function("""([p,team])=>JSON.parse(localStorage.getItem('gg-dev-lay'))
        ['2026-w16']?.[p]?.bet?.includes(team)""",arg=[profile,team],timeout=6000)
  else:
   assert not page.locator('.ly-in').is_visible(),'Guest must select a profile'
  page.locator('#tabbar [data-tab="more"]').click();page.wait_for_url('**/#/more');page.wait_for_selector('.v-more')
  if profile=='evan': page.locator('#toasts').get_by_text('Your leg is in.',exact=True).wait_for(state='hidden',timeout=6500)
  check_games(page,profile)
  page.locator('.v-more a[href="#/puzzles/daily"]').click()
  page.wait_for_selector('.screen:not(.is-animating) [data-trivia-play]')
  page.screenshot(path=str(OUT/f'trivia-{profile}.png'))
  page.locator('[data-trivia-play]').click();page.wait_for_timeout(700)
  assert "didn't load" not in page.locator('body').inner_text()
  page.wait_for_url('**/#/puzzles/play/*',timeout=10000)
  assert not errors,errors
  print('PASS navigation, My team, archives, parlay history, trivia, games, responsive DOM:',profile,flush=True)
  context.close()
 context=browser.new_context(viewport={'width':390,'height':844},service_workers='block',reduced_motion='reduce')
 context.route('**/*',lambda r:r.continue_() if r.request.url.startswith(URL+'/') and '/audio/' not in r.request.url else r.abort())
 setup_team(context)
 page=context.new_page()
 page.clock.set_fixed_time(datetime(2026,12,27,12,tzinfo=timezone.utc))
 page.goto(URL,wait_until='networkidle')
 page.locator('[data-wl="evan"]').click(timeout=10000)
 page.screenshot(path=str(OUT/'choose-team.png'))
 page.locator('[data-wl-go]').click()
 page.locator('[data-team-home] .mt-unread').wait_for(timeout=10000)
 assert page.locator('[data-team-home]').get_attribute('href')=='#/my-team'
 print('PASS: first visit and profile selection with reduced motion',flush=True)
 context.close()
 browser.close()
server.shutdown()
