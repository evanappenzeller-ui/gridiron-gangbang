// Deterministic expedition rules and real-browser raid route with a stubbed 3D renderer.
// Run: node tools/realm/check-expedition.cjs (Playwright Chromium required for browser).
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.resolve(__dirname, '../..');
const mime = {'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml'};
async function rules() {
  const [F, X, B] = await Promise.all([import('../../js/core/realm.js'), import('../../js/core/realm-expedition.js'), import('../../js/core/realm-battle.js')]);
  const state = F.fresh(60000), before = structuredClone(state);
  const rows = X.expeditionRows(state);
  assert.equal(rows.length, 5);
  assert.deepEqual(rows.map(r => r.unlocked), [true, false, false, false, false]);
  assert.match(X.expeditionTarget(state, 'expedition-raven-watch').why, /previous stage/);
  assert.equal(X.recordExpedition(state, 'expedition-raven-watch', {stars:3,pct:100}), false);
  assert.deepEqual(X.cleanExpedition({'ash-road':{stars:-1,pct:99}, unknown:{stars:3,pct:100}}), {});
  assert.deepEqual(X.mergeExpedition({'ash-road':{stars:1,pct:75}},{'ash-road':{stars:2,pct:60}}), {'ash-road':{stars:2,pct:60}});
  for (const row of rows) {
    const key = row.route.split('/').at(-1), T = X.expeditionTarget(state, key);
    assert.equal(T.why, undefined);
    assert.deepEqual(T.base, X.expeditionTarget(state, key).base, 'garrison layout is deterministic');
    const battle = B.makeBattle(T.base,T.loot,T.army,{heroes:T.heroes,defenders:{}});
    assert.equal(battle.deploy('footman',21,21),null,'cannot deploy on the castle');
    for (const type of ['hero_knight','knight','footman','archer','thief']) while (battle.left[type]) assert.ok(battle.deploy(type,20,12));
    battle.run(F.RAID_S + .1);
    const result = battle.result();
    assert.equal(result.stars,3,'stage has a viable win: ' + row.name);
    assert.deepEqual(result.got,{gold:0,grain:0});
    assert.equal(X.recordExpedition(state,key,result),true);
    assert.equal(X.recordExpedition(state,key,{stars:1,pct:80}),false,'challenge retries cannot erase a best result');
  }
  const {expedition,...unchanged} = state;
  assert.equal(Object.keys(expedition).length,5);
  assert.deepEqual(unchanged,before,'records only expedition progress');
  console.log('PASS: five garrisons, progressive unlocks, replayable stars, additive save and merge rules');
}
async function browser() {
  const {chromium} = require('playwright');
  const server = http.createServer((req,res)=>{
    const file=path.resolve(root, '.' + new URL(req.url,'http://127.0.0.1').pathname.replace(/^\/$/,'/index.html'));
    if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
    fs.readFile(file,(err,body)=>{
      if(err) return res.writeHead(404).end();
      if(file.endsWith('index.html')) body=Buffer.from(body.toString().replace(/(<script id="firebase-config"[^>]*>)[\s\S]*?(<\/script>)/,'$1{}$2'));
      res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}).end(body);
    });
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+server.address().port;
  let browser;
  try {
    browser=await chromium.launch({headless:true, ...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {})});
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
    await context.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort());
    await context.route('**/js/views/realm-3d.js',r=>r.fulfill({contentType:'text/javascript',body:`
      export const load=async()=>true, ready=()=>false;
      export function create(host, opts) {
        const canvas=document.createElement('canvas'); canvas.width=390; canvas.height=844; host.append(canvas);
        canvas.addEventListener('click',()=>opts.onTap({tile:{x:20,y:12}}));
        const n=()=>{};
        return {canvas,zoom:60,setLot:n,frame:n,frameVillage:n,select:n,setGhost:n,setTheme:n,showGrid:n,
          setCamera:n,camera:()=>({}),overlayScale:()=>1,look:n,showReach:n,showZone:n,raidStart:n,raidFrame:n,
          setAnim:n,want:n,dispose:()=>canvas.remove(),project:()=>({x:100,y:100}),tileAt:()=>({x:20,y:12})};
      }`}));
    await context.addInitScript(()=>{
      localStorage.setItem('gg-me','evan'); localStorage.setItem('gg-welcome','1');
      localStorage.setItem('gg-release-3.0:evan','1'); localStorage.setItem('gg-release-3.0:mason','1');
      localStorage.setItem('gg-keepfall-lore-seen','3'); sessionStorage.setItem('gg-skip-title','1');
    });
    const page=await context.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url+'/#/puzzles');
    await page.waitForFunction(()=>window.__ggBooted);
    const untouched = await page.evaluate(async()=>{
      const [F,daily,app]=await Promise.all([import('/js/core/realm.js'),import('/js/core/daily.js'),import('/js/app.js')]);
      const now=Date.now(), s=F.fresh(now); s.rs=F.TEST_RESET; s.ar={footman:7}; s.r={gold:55,grain:66}; s.xo={gold:0,grain:0}; s.bt={'bot:1':F.dayKey(now)};
      Object.assign(daily.LB,{ready:true,synced:true,off:false,uid:'campaign-local',put:async()=>{}});
      F._set(s); F.touch(); app.nav('/realm/raid/expedition-ash-road');
      return {ar:s.ar,r:s.r,bt:s.bt,rd:s.rd,tp:s.tp};
    });
    await page.waitForFunction(()=>document.querySelector('.rlr')?.__rl?.B);
    assert.match(await page.locator('[data-rlr-who]').innerText(),/Expedition · loaned troops/);
    await page.evaluate(()=>document.querySelector('.rlr canvas').click());
    await page.evaluate(()=>{
      const battle=document.querySelector('.rlr').__rl.B;
      if (battle.drops.length!==1) throw Error('real canvas click did not deploy');
      for(const type of ['footman','archer']) while(battle.left[type]) battle.deploy(type,20,12);
      battle.run(180.1);
    });
    await page.locator('[data-rlr-quit]').click();
    assert.match(await page.locator('[data-rlr-end]').innerText(),/Stage cleared/);
    assert.match(await page.locator('[data-rlr-end]').innerText(),/No troops or resources spent/);
    const result = await page.evaluate(async()=>{
      const [F,X]=await Promise.all([import('/js/core/realm.js'),import('/js/core/realm-expedition.js')]);
      const s=F.mine();
      return {ar:s.ar,r:s.r,bt:s.bt,rd:s.rd,tp:s.tp,stars:X.expeditionRows(s)[0].stars,next:X.expeditionRows(s)[1].unlocked};
    });
    assert.deepEqual(result,{...untouched,stars:3,next:true});
    await page.evaluate(async()=>{
      (await import('/js/core/data.js')).setMe('mason');
      (await import('/js/app.js')).nav('/realm/raid/expedition-ash-road');
    });
    await page.getByText('That attack is unavailable.',{exact:true}).waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS: real phone-size raid route, stage clear, save isolation and profile gate');
  } finally { if(browser) await browser.close(); server.close(); }
}
(async()=>{await rules(); if(!process.argv.includes('--rules-only')) await browser();})().catch(e=>{console.error(e);process.exitCode=1;});
