// Rivals permissions (everyone's since Nov 10 2026), its tile on Home's dashboard and direct routes; no browser or live writes.
// Run: node --experimental-vm-modules tools/dynasty/check-preview.cjs
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
(async () => {
  const league = JSON.parse(read('data/league.json'));
  const dataSource = read('js/core/data.js');
  const USERS = vm.runInNewContext(dataSource.match(/export const USERS = ([\s\S]*?);/)[1]);
  let member = null, user = null, guest = null;
  const errors = [];
  const ctx = vm.createContext({console:{error:e => errors.push(String(e))}, URLSearchParams, URL, setTimeout, clearTimeout});
  const noop = () => '';
  const data = {OWNER:'evan', ids:league.managers.map(m => m.id), me:() => member, user:() => user, guest:() => member ? null : guest, isOwner:() => member === 'evan', USERS,
    esc:s => String(s ?? ''), nf:String, name:id => id, subscribe:() => noop};
  const ui = {lsGet:() => null, icon:noop, button:({label}) => '<button>' + label + '</button>', ordinal:String};
  const daily = {status:'loading', LB:{raw:[]}};
  const named = names => Object.fromEntries(names.split(' ').map(n => [n,noop]));
  const stub = (values, id) => new vm.SyntheticModule(Object.keys(values), function() {
    for (const [k,v] of Object.entries(values)) this.setExport(k,v);
  }, {context:ctx, identifier:id});
  const stubs = {
    'data.js':stub(data,'data'), 'ui.js':stub(ui,'ui'), 'daily.js':stub(daily,'daily'),
    'board.js':stub(named('ringHTML stepParts maxPts gradeGold itemCount shortSub'),'board'),
    'realm-pay.js':stub({aleFor:noop},'pay')
  };
  const featureSource = read('js/core/features.js'), gameSource = read('js/views/games.js');
  const F = new vm.SourceTextModule(featureSource,{context:ctx,identifier:'features'});
  const link = spec => spec.endsWith('/features.js') ? F : stubs[spec.split('/').pop()];
  await F.link(link); await F.evaluate();
  const games = new vm.SourceTextModule(gameSource,{context:ctx,identifier:'games'});
  await games.link(link); await games.evaluate();
  const appSource = read('js/app.js');
  const routing = appSource.slice(appSource.indexOf('export const APP_VERSION'), appSource.indexOf('// ============================================================================ State'));
  const routes = new vm.SourceTextModule("import {available, dynastyOpen} from './core/features.js';\n" + routing,{context:ctx,identifier:'routes'});
  await routes.link(link); await routes.evaluate();
  // Home's dashboard arranges the games' tiles (views/dash-model.js, pure: it imports nothing)
  const model = new vm.SourceTextModule(read('js/views/dash-model.js'),{context:ctx,identifier:'dash-model'});
  await model.link(() => { throw new Error('dash-model.js imports nothing'); }); await model.evaluate();
  const f=F.namespace, g=games.namespace, r=routes.namespace, M=model.namespace;
  // (the tiles as Home has them at `now`; opened: Rivals was opened before, so only a just-released game wears NEW)
  const tilesAt = (now, opened = true) => M.arrange({games:g.gamesFor(), states:{}, sigs:{}, live:null, rec:{pins:[], last:opened ? {dynasty:1} : {}, n:{}, k:{}, tip:0}, facts:{},
    newDay:false, now:+now, left:5 * 36e5, episodes:[], accent:g.ACCENT}).rows.filter(row => row.id !== 'pins').flatMap(row => row.cells).filter(c => c.kind === 'game');
  const cases = [
    ...data.ids.map(id => ({member:id,user:null,play:true})),
    ...USERS.map(u => ({member:null,user:u,guestName:u.name,play:true})),
    {member:null,user:null,guestName:'Pat',play:true},
    {member:null,user:null,play:false},
    {member:null,user:null,guestName:'   ',play:false},
    {member:'unknown',user:null,play:false},
    {member:'Ryan Younggreen',user:null,play:false},
    {member:null,user:{id:'guest',name:'Ryan Younggreen'},play:false}
  ];
  for (const c of cases) {
    member=c.member; user=c.user; guest=c.guestName || null; c.visible=c.play;
    const label=member || user?.id || (guest ? 'guest ' + JSON.stringify(guest) : 'visitor');
    assert.equal(f.dynastyOpen(),c.play,label + ' permission');
    assert.equal(f.rivalsUpdated(),c.play,label + ' shared Rivals updates');
    assert.equal(g.gameOpen('dynasty'),c.play,label + ' play gate');
    assert.equal(g.gamesFor().some(x => x.id === 'dynasty'),c.visible,label + ' visible case');
    const key=member ? 'm_' + member : user ? 'u_' + user.id : guest?.trim() ? 'g_guest' : '';
    assert.equal(f.dynastyKey(key),c.play,label + ' save/opponent key');
    assert.equal(g.gamesFor()[0].id,'puzzles',label + ' Daily Puzzles is first');
    if (c.visible) assert.equal(g.gamesFor()[1].id,'dynasty',label + ' Rivals follows it');
    // its tile on Home: there for everyone who plays, never for anyone else; NEW (and "(new)" spoken) only while it's
    // just released (to Dec 1 2026) or this profile has never opened it
    const nov=tilesAt(new Date(2026,10,30)).filter(t => t.id === 'dynasty'), dec=tilesAt(new Date(2026,11,2)).filter(t => t.id === 'dynasty');
    const never=tilesAt(new Date(2026,11,2),false).filter(t => t.id === 'dynasty');
    assert.equal(nov.length,c.visible ? 1 : 0,label + ' one Rivals tile');
    assert.equal(dec.length,c.visible ? 1 : 0,label + ' one Rivals tile in December');
    if (c.visible) {
      assert.equal(nov[0].mark,'NEW',label + ' NEW in November');
      assert.match(nov[0].label,/^Gridiron Rivals \(new\)\./,label + ' its label says new');
      assert.equal(dec[0].mark,'',label + ' no NEW from December once opened');
      assert.match(dec[0].label,/^Gridiron Rivals\./,label + ' its label is plain');
      assert.equal(never[0].mark,'NEW',label + ' NEW until first opened');
      assert.deepEqual(JSON.parse(JSON.stringify(dec[0].to)),{kind:'hub',id:'dynasty'},label + ' its tile opens its page');
      assert.equal(dec[0].art,'img/games/tiles/dynasty-v1.webp',label + ' its own tile');
      assert.equal(JSON.stringify(dec).includes('COMING SOON'),false,label + ' no Coming Soon');
    }
    assert.equal(r.parseRoute('/puzzles/dynasty').view === 'dynasty',c.play,label + ' direct hub URL');
    assert.equal(r.parseRoute('/puzzles/dynasty/battle/b1234abcd').view === 'dynasty-battle',c.play,label + ' direct battle URL');
    for (const game of ['puzzles','17-0','drill','kick','return','keep']) assert.equal(g.gameOpen(game),true,label + ' unchanged ' + game);
    assert.equal(f.packsUnlimited(key),false,label + ' no unlimited packs');
    assert.equal(f.coinsUnlimited(key),key === 'm_jayton',label + ' coin privilege');
  }
  assert.equal(cases.filter(c => c.play).length,data.ids.length + USERS.length + 1,'Every member, app user and named guest plays');
  assert.equal(g.isFresh(g.GAMES.find(x => x.id === 'dynasty'),new Date(2026,10,30)),true,'NEW through November');
  assert.equal(g.isFresh(g.GAMES.find(x => x.id === 'dynasty'),new Date(2026,11,1)),false,'NEW retires on December 1');
  assert.deepEqual(errors,[],'Rendering has no caught errors');
  // Review the async handoff and profile invalidation at their call sites (views/dashboard.js).
  const dashSource = read('js/views/dashboard.js');
  assert.match(dashSource,/function go\(id, \{from = '', to = null\} = \{\}\) \{\s*\n\s*if \(st\.dead \|\| !gameOpen\(id\) \|\| ctx\.visible === false\) return false;/,'go() checks the game is open');
  assert.match(dashSource,/if \(st\.dead \|\| gen !== st\.gen \|\| ctx\.visible === false \|\| !gameOpen\(id\)\) return;/,'an async open rechecks who the phone is');
  assert.match(dashSource,/if \(st\.dead \|\| gen !== st\.gen \|\| ctx\.visible === false \|\| !gameOpen\(id\) \|\| hubOpen\(\)\) return;/,'a game page opening late rechecks too');
  assert.match(dashSource,/if \(type !== 'me' \|\| st\.dead\) return;[\s\S]{0,200}?st\.gen\+\+;[\s\S]{0,200}?st\.hub\.close\(\)[\s\S]{0,200}?refresh\('me'\);/,'a profile change closes the page and redraws');
  for (const file of ['js/core/checks-dynasty.js','sw.js']) new vm.SourceTextModule(read(file),{context:ctx});
  console.log('PASS: ' + cases.length + ' profile cases; every member, app user and named guest plays, Daily Puzzles first, Rivals next, its tile on Home (NEW only while new or unopened), direct hub/battle routes, save/opponent keys and unchanged privileges.');
  console.log('PASS: the dashboard\'s open guards and profile-change handling; modified JavaScript parses.');
})().catch(e => { console.error(e); process.exitCode=1; });
