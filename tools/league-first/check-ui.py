"""Browser regression checks using local fixtures. All external requests are blocked; no production writes."""
import functools, http.server, json, os, threading
from datetime import datetime, timezone
from pathlib import Path
from playwright.sync_api import sync_playwright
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
 for width in [1440,320,390]:
  page.set_viewport_size({'width':width,'height':900})
  menu.scroll_into_view_if_needed()
  assert menu.evaluate('(el)=>el.scrollWidth<=el.clientWidth+2'),f'Games overflow at {width}'
  page.screenshot(path=str(OUT/f'more-{width}.png'))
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
 browser=p.chromium.launch(headless=True)
 for profile in ['evan','mason','none']:
  context=browser.new_context(viewport={'width':1440,'height':1000},service_workers='block',timezone_id='America/Phoenix')
  context.route('**/*',lambda r:r.continue_() if r.request.url.startswith(URL+'/') and '/audio/' not in r.request.url else r.abort())
  context.add_init_script("localStorage.setItem('gg-welcome','1');localStorage.setItem('gg-me',"+json.dumps(profile)+");localStorage.setItem('gg-dev-lay',JSON.stringify({'2025-w17':{evan:{by:'evan',bet:'Archive-only leg: Eagles win',nick:'Evan',me:'evan',at:1}}}));")
  page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.clock.set_fixed_time(datetime(2026,12,27,12,tzinfo=timezone.utc))
  page.goto(URL,wait_until='networkidle');page.wait_for_selector('.fh-overview')
  assert page.locator('#tabbar button.tab').count()==5
  assert all(page.locator('#tabbar .tab-lb').nth(i).is_visible() for i in range(5))
  page.screenshot(path=str(OUT/f'initial-{profile}.png'))
  assert 'league overview' in page.locator('body').inner_text().lower()
  assert page.locator('.fh-table tbody tr').count()==12
  for width in [1440,390,320]:
   page.set_viewport_size({'width':width,'height':900})
   page.screenshot(path=str(OUT/f'home-{profile}-{width}.png'))
   assert page.locator('.fh-overview').evaluate('(e)=>e.scrollWidth<=e.clientWidth+2'),'Home overflow'
  page.set_viewport_size({'width':390,'height':900})
  page.locator('#tabbar [data-tab="league"]').click();page.wait_for_url('**/#/league/standings');page.wait_for_selector('.v-league .hl-body')
  page.evaluate("location.hash='/league/seasons?y=2025'");page.wait_for_timeout(500)
  assert "didn't load" not in page.locator('body').inner_text()
  page.screenshot(path=str(OUT/f'archive-{profile}.png'))
  page.locator('#tabbar [data-tab="lay"]').click();page.wait_for_url('**/#/lay');page.wait_for_selector('[data-lay-year]')
  page.select_option('[data-lay-year]','2025');page.wait_for_timeout(1800)
  page.screenshot(path=str(OUT/f'parlay-debug-{profile}.png'))
  assert 'Archive-only leg: Eagles win' in page.locator('body').inner_text(),'Archived Firebase-only/stand-in leg missing'
  assert not page.locator('.ly-in').is_visible(),'Archive must not show entry form'
  page.screenshot(path=str(OUT/f'parlay-{profile}.png'))
  # Supply an upcoming Yahoo-shaped schedule to exercise local-only parlay writes.
  page.evaluate("""async () => { const d=await import('/js/core/data.js'); const s=d.DATA.seasons.find(s=>s.inProgress); s.schedule=[{week:16,a:'evan',b:'mason'}]; }""")
  page.select_option('[data-lay-year]','2026');page.wait_for_timeout(500)
  if profile!='none':
   page.locator('.ly-in').fill('Eagles win')
   page.locator('[data-ly-submit]').click();page.wait_for_timeout(500)
   assert page.evaluate("(p)=>Object.values(JSON.parse(localStorage.getItem('gg-dev-lay'))).some(w=>w[p]?.bet?.includes('Eagles'))",profile),'Parlay save failed'
   page.locator('[data-ly-edit]').first.click();page.locator('.ly-in').fill('Chiefs win')
   page.locator('[data-ly-submit]').click();page.wait_for_timeout(300)
   assert page.evaluate("(p)=>Object.values(JSON.parse(localStorage.getItem('gg-dev-lay'))).some(w=>w[p]?.bet?.includes('Chiefs'))",profile),'Parlay edit failed'
  else:
   assert not page.locator('.ly-in').is_visible(),'Guest must select a profile'
  page.locator('#tabbar [data-tab="more"]').click();page.wait_for_url('**/#/more');page.wait_for_selector('.v-more')
  check_games(page,profile)
  page.locator('.v-more a[href="#/puzzles/daily"]').click()
  page.wait_for_selector('.screen:not(.is-animating) [data-trivia-play]')
  page.screenshot(path=str(OUT/f'trivia-{profile}.png'))
  page.locator('[data-trivia-play]').click();page.wait_for_timeout(700)
  assert "didn't load" not in page.locator('body').inner_text()
  page.wait_for_url('**/#/puzzles/play/*',timeout=10000)
  assert not errors,errors
  print('PASS navigation, archives, parlay history, trivia, games, responsive DOM:',profile,flush=True)
  context.close()
 browser.close()
server.shutdown()
