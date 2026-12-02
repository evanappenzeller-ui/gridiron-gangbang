// Home's console dashboard (js/views/dashboard.js, dash-hub.js, dash-model.js, core/home-record.js; Dec 2 2026), in a real
// browser, Firebase off, nothing off-site. It runs the scripts in tools/home/dash/ and tools/home/hub/:
//   dash/fresh    a fresh day for a member, Evan, a guest, an app user and an unselected phone at 390 x 844 and 320 x 568,
//                 and a member at 375 x 667, 430 x 932, a turned phone and a desktop window: no hero, Daily Puzzles the first tile, the
//                 rows and who is in them, each profile's own record key, the dock inside the frame, pictures loaded
//   dash/geom     the first row under the date, tiles and dock against the design's tables at eight widths (to a pixel)
//   dash/flow     Daily Puzzles' page's Play into the puzzles and back; a daily game finished moves to the end of Daily games; a tile opens its page; places
//   dash/pins     hold to pin (touch), Undo, a wobble scrolls instead, the menu on a pinned tile, drag to reorder, right-click,
//                 the keyboard (roving focus, arrows, the menu), storage that refuses, pins per profile
//   dash/policy   nothing moves under a finger; quiet for 8 s, or on coming back, it glides into place; Test play
//   dash/signals  a live challenge and battle, a raid (never from LB.all, no save made), a free pack, an upgrade, being
//                 passed, a new press conference, an episode's link
//   dash/skins    Prime, Retro, Day, Old School, Futuristic
//   dash/edge     loading and error, a new day, reduced motion, refused storage, a profile switch
//   hub/check, hub/check2   the game page: every game's body, Today and Season from LB.raw only, Ale tags, 17-0's team
//                 sheets, Play, Pin and Move, focus, a profile switch, 320 x 568, a desktop window and a turned phone
// Usage: node tools/home/check-dashboard.cjs [--shots=<dir>] [--only=fresh,pins]
const {spawn} = require('node:child_process'), path = require('node:path');
const shots = (process.argv.find(a => a.startsWith('--shots=')) || '').slice(8);
const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const ALL = [['dash', 'fresh'], ['dash', 'geom'], ['dash', 'flow'], ['dash', 'pins'], ['dash', 'signals'], ['dash', 'skins'], ['dash', 'edge'], ['hub', 'check'], ['hub', 'check2'],
  ['dash', 'policy']]; // (policy last and alone: it times 8 quiet seconds, which a busy machine stretches)
const jobs = ALL.filter(([, n]) => !only.length || only.includes(n));
const run = ([dir, name]) => new Promise(res => {
  const t0 = Date.now(), env = {...process.env};
  if (shots) env.DASH_SHOTS = path.resolve(shots);
  const c = spawn(process.execPath, [path.join(__dirname, dir, name + '.cjs')], {env});
  let out = '';
  c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; });
  const timer = setTimeout(() => c.kill('SIGKILL'), 8 * 60000);
  c.on('close', code => {
    clearTimeout(timer);
    const lines = out.split('\n'), ok = lines.filter(l => /^ok\b/.test(l)).length, fails = lines.filter(l => /^FAIL\b/.test(l));
    const bad = code !== 0 || fails.length > 0 || ok === 0;
    console.log(`${bad ? 'FAIL' : 'ok  '} ${dir}/${name}: ${ok} passed${fails.length ? `, ${fails.length} failed` : ''}${code ? ` (exit ${code})` : ''} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    if (bad) console.log(out.split('\n').filter(l => !/^ok\b/.test(l)).slice(0, 40).map(l => '    ' + l).join('\n'));
    res(!bad);
  });
});
(async () => {
  const results = [], lanes = 3, queue = jobs.filter(([, n]) => n !== 'policy');
  await Promise.all(Array.from({length: lanes}, async () => { while (queue.length) results.push(await run(queue.shift())); }));
  for (const j of jobs.filter(([, n]) => n === 'policy')) results.push(await run(j));
  const bad = results.filter(r => !r).length;
  console.log(bad ? `Home dashboard: ${bad} of ${results.length} scripts FAILED` : `Home dashboard: all ${results.length} scripts passed`);
  process.exit(bad ? 1 : 0);
})();
