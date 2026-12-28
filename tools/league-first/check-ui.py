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
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True)
 for profile in ['evan','mason','none']:
  context=browser.new_context(viewport={'width':1440,'height':1000},service_workers='block',timezone_id='America/Phoenix')
  context.route('**/*',lambda r:r.continue_() if r.request.url.startswith(URL) else r.abort())
  context.add_init_script("localStorage.setItem('gg-welcome','1');localStorage.setItem('gg-me',"+json.dumps(profile)+");localStorage.setItem('gg-dev-lay',JSON.stringify({'2025-w17':{evan:{by:'evan',bet:'Archive-only leg: Eagles win',nick:'Evan',me:'evan',at:1}}}));")
  page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.clock.set_fixed_time(datetime(2026,12,26,12,tzinfo=timezone.utc))
  page.goto(URL,wait_until='networkidle');page.wait_for_selector('.fh-overview')
  assert page.locator('#tabbar button.tab').count()==5
  page.screenshot(path=str(OUT/f'initial-{profile}.png'))
  print('INITIAL:',page.locator('body').inner_text()[:2500], 'ERRORS:', errors,flush=True)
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
  print('PARLAY:',page.locator('body').inner_text()[:3500], 'ERRORS:',errors, 'HASH:',page.evaluate('location.hash'),flush=True)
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
  page.locator('.v-more a[href="#/puzzles/daily"]').click();page.wait_for_selector('[data-trivia-play]')
  page.screenshot(path=str(OUT/f'trivia-{profile}.png'))
  page.locator('[data-trivia-play]').click();page.wait_for_timeout(700)
  assert "didn't load" not in page.locator('body').inner_text()
  for route in ['/puzzles/blitz','/puzzles/keep','/puzzles/dynasty','/puzzles/return','/puzzles/17-0','/puzzles/drill','/puzzles/kick','/realm']:
   page.evaluate('(r)=>location.hash=r',route);page.wait_for_timeout(250)
   assert page.evaluate('location.hash')=='#/puzzles',route
  assert not errors,errors
  print('PASS navigation, archives, parlay history, trivia, retired routes, responsive DOM:',profile,flush=True)
  context.close()
 browser.close()
server.shutdown()
