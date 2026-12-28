# League-first release (December 27, 2026)

The current user request supersedes the earlier games-first Home and daily trivia instructions. Home is now a league overview, with Scores, League, Parlay and More as the five tabs. Trivia was weekly (a Monday reset) for a day; it is daily again since December 28 (below). Historical daily results remain intact. Retired arcade links redirect Home and their modules/assets are no longer precached. Yahoo sync includes upcoming playoff games, fetches the complete final season before archiving, and retains past seasons. Parlay has a season picker and reads Firebase-only slips even after the season closes. Existing progress is never wiped.

# Gridiron Gangbang: rules for working on this app

## Daily trivia again, and the Two-Minute Drill's sim at the top (December 28, 2026)

Evan: "The trivia needs to be updated daily. For the two minute drill, the screen should stay at the top when showing the sim
so the user doesn't have to scroll". Everyone. This supersedes "Weekly Trivia" in the League-first release.
- **Trivia**: a new day at local midnight, as before December 27 (`core/daily.js` counts days from today, not from the week's
  Monday; `core/trivia-week.js` is gone). `views/weekly-trivia.js` is `views/daily-trivia.js`; the page, More, the results, the
  board's empty words, the countdown and the share line ("… daily, Dec 28: 600 pts") say today again, and Streaks is back on the
  board and the results. No day was lost: Dec 27 and 28 were puzzle days 91 and 92 under both, so streaks carry on.
- **The drill** (`views/drill.js`): a snap or a replay brings the page to its top (`showTop`; it had scrolled about 100 px down
  to the field, hiding the scoreboard) and holds it there while the sim runs. `bigField` sizes the field to what's left under the
  scoreboard, with Tap to skip on screen (on short phones the page still scrolls a little after the play for the next call's
  buttons). `screenRoom` counts the tab bar only when it lies across the page: from 1000 px wide it is a side
  rail, which had been read as a bar at the top and scrolled the sim out of sight. `views/kick.js` and `views/return.js` read
  the rail the same way (their stages are only smaller there) and are unchanged.
Verify `node tools/puzzles/check-daily-reset.cjs` (six dates, midnight with the page open, the streak, the share line) and
`node tools/drill/check-sim-top.cjs` (every frame of a play and a replay on eight screens); both take `--shots=<dir>`.
`check-trivia-v6.cjs` (its 1280 x 800 crossword), `check-rollout.cjs`, `check-challenges.cjs` and some kit checks fail with or
without this change.

## Live scores: scored by the league's own Yahoo settings (December 28, 2026)

Evan, with Yahoo's matchup (119.04-93.04) beside the app's Game center (115.04-94.84): "The data does not match". Everyone.
The app had scored kickers and defenses by Yahoo's old standard; the league's settings differ. Offense was already right.
- **The rules** are Yahoo's settings by stat id: `tools/yahoo/sync.py` `read_scoring` keeps them in `seasons[].scoring`;
  `core/fantasy-live.js` `lineups()` puts them in use (`gameday.useScoring`); `gameday.js` `SCORING` is the same map for a file
  without them. Kickers: 0.1 a yard of each field goal made, 1 an extra point. Defenses: 1 a sack, 3 an interception, 2 a
  fumble recovery, 6 a TD, 8 a kick/punt return TD, 4 a safety, 3 a blocked kick, 1 a 4th-down stop, 0.5 a tackle for loss,
  0.5 a three-and-out, points allowed (0-6 0, 7-13 -1, 14-20 -2, 21-27 -3, 28-34 -4, 35+ -5; not those the other side's
  defense scored) and yards allowed (under 300 0, 300s -2, 400s -3, 500+ -5).
- **Reading ESPN**: 4th-down stops and yards come from the box's team stats; blocked kicks, three-and-outs and fumbles through
  the end zone from the drives (`readDrives`); ESPN has none of them by name. Weeks 8-15 of 2026: all 92 team totals equal
  Yahoo's finals (3 before). A defense can still be half a point off now and then (a TFL or three-and-out Yahoo counts apart).
- **Yahoo's own points** replace the count for a player once his game is over: the sync's `seasons[].points` ({week, at, teams:
  {manager: {player: points}}}, games ESPN has final and 3 h 30 past kickoff; dropped on a new week or a finished season).
- A projected total can differ from Yahoo's app by a little while someone has yet to play: Yahoo's API gives no player's
  projection (Sleeper's stand in).
- The lineup sheet shows a defense's line in full (`.is-def`), points and yards allowed last. Home keeps its scores up while a
  new league file loads.
Verify the kit check "Live league scores…" and `python3 -B tools/yahoo/check-points.py`. `tools/matchup/check-live-browser.cjs`,
`tools/live/check-scores-browser.cjs` (both expect Scores to open on NFL; it opens on League since the League-first release) and
`tools/yahoo/check-sync.py` (its stand-in league is out of date) fail with or without this change. This supersedes "Yahoo's
standard scoring" in the Live league scores section below.

## Press Room: every no-show gets an empty chair (December 8, 2026)

Evan: "Update press room with empty slots for the no shows. I want them to know they failed." Everyone. No-shows no longer
need typing into `data/pressers.json` `noShows` (Corbin's week 7 stays there and wins its week): `core/press.js`
`scanNoShows` (run from `noShows()`) looks up the Matchup of the Week loser (`motwLoser`: the votes, else the seed's `motw`)
of every week of the live season from its first presser's week up to the week before the latest finished one
(`autoNoShowWeeks`; the latest finished week is still the "hasn't faced the media yet" prompt, so a loser has until the
next week's games are over) and keeps each real loss as a no-show (`auto: true`); a tie or a week nobody voted on is no
one's. Looked up again when the weeks move on, the first presser changes or every 10 minutes. A presser posted late for
the week still takes the chair away. The slot reads "Lost … to … · Ducked the media" in red (the Media Room's too); on
the no-show's own phone their slot is marked and a red NO SHOW card sits above the archive (`views/press.js`
`shameHTML`, `.pr-shame` in `css/views/press.css`): "You skipped your Week 12 press conference … an empty chair for the
whole league to see" and Post Week N late (the post sheet on that week). On Dec 8 2026 the archive had no presser for
weeks 9, 11 and 12; who lost them depends on the league's votes, which this check can't read. Verify
`node tools/press/check-no-shows.cjs` (faked losers on every planned week: the slots, none for a week with a presser or
the latest finished week, the count, the card only on the loser's phone at 390 and 320, Post late, the Media Room, the
Press Room kit checks), `tools/press/check-no-questions.cjs`, `tools/media/check-media-room.cjs` and
`tools/matchup/check-tabs.cjs`.

## Blitz Breakout: the jetpack on the ground, and clear air round a ride (December 3, 2026)

Evan: "the player should be wearing a Jetpack even when they are running on the ground. If there is a vehicle pop up it
needs to be clear of any obstacles so the player doesn't crash immediately after picking it up." Everyone.
- **The jetpack**: the new sheets' run and landing rows have no pack, so `sheets_v3.py` puts one on (`packs()`: seven packs
  cut from `teams32.png`'s jetpack row, their flames taken off; `wear_pack`: sized to his height, tilted with his back's
  lean, behind him) and writes `runpack` and `landpack` (the `packed` landing frames; the rest already wear it). Each
  player's `pack` picks one; Holiday Hauler has none (his gift sack is on his back). `clear` boxes blank a label stuck to
  a frame (Holiday's run 1, "RUN (8 FRAMES)" on his hat). New atlases: `runner-v4`, `caped-v2`, `holiday-v2`, `purple-v2`,
  `rodeo-v2`, `eleven-v2` (`blitz-sprites.js` `VER`); the older ones stay on disk. The view already used `runpack`/`landpack`.
- **A ride's crate** (`core/blitz.js` `crate`, `mount`, `RIDE_CLEAR` [150, 720], `RIDE_CALM` 1.8): it goes 150 units past any
  chain still ahead, no chain is laid till 720 past it, nothing is fired at him on his way to it, and getting on takes off
  any football and unfired beam and holds the clock 1.8 s. Only places and clocks move (the rng is drawn as before).
  `s.rideClear` (on; `newRun`'s `opts.rideClear: false` turns it off) lets check-challenges' "rules" still compare seeded
  runs with the older core.
Verify `python3 tools/blitz/sprites/sheets_v3.py --previews=<dir>`, `node tools/blitz/check-challenges.cjs` (now: 60 seeded
runs, 500+ crates, no chain by a crate, nothing fired and no wreck in a ride's first 1.8 s; it fails with the switch off),
`node tools/blitz/check-blitz.cjs` (landing on `landpack`, running on `runpack`) and `tools/blitz/check-fair.cjs`.

## Blitz Breakout: arcade presentation (December 3, 2026)

Evan requested a Jetpack Joyride-inspired visual upgrade. Shared with everyone under the standing rollout instruction.
- Retains the supplied runner, uniforms, vehicle sheets and seven scene panoramas. Adds sprite shadows, jet lighting,
  airborne speed streaks and a dashed temporary-protection shield through `views/blitz-presentation.js`.
- Backgrounds gain scene-specific grading, parallax light pools, dust and numbered foreground floor plates.
- Coins have metallic football faces; vehicle capsules have beveled frames and energy cores. Pickups sparkle and
  expand into rings, debris has highlighted edges, and smoke is lighter so the course remains readable.
- Graphite/amber title, shop and results panels, equipped-player title portrait, shorter instructions, and a compact
  sector/progress indicator. Small-phone title rules and reduced-motion support are retained.
- Visual code only: seeded rules, collision bounds, prices, daily limits and saved progress are unchanged.
- Verify `tools/blitz/check-blitz.cjs` and `tools/blitz/check-challenges.cjs`; the new module is in the service-worker shell.

## Blitz Breakout: the #11 and the 32 NFL team uniforms (December 3, 2026)

Evan sent two more sheets: "Insert these as well". Everyone. Kept as sent: `tools/blitz/src/sprites/team11.png` and `teams32.png`.
- **The blue #11** is a fifth shop player, Blue #11 (2,000; `HEROES` `eleven`). `sheets_v3.py` cuts `img/blitz/sprites/eleven-v1`:
  run, takeoff, fly, glide, land (the jetpack's landing), and the equip row.
  - His idle and stance are the equip row's last frame, with the pack on.
  - He has no hit, so he goes down like the old sheets, his stance turned.
  - His glide strips only the fire and its smoke (`warm`), so his blue legs stay.
- **The 32 NFL teams** are uniforms in the Uniforms tab, under an "NFL teams" heading, 600 coins each.
  - Ids are `nfl<abbr>` (`suit:nflgb`), in the sheet's order (LV, LAC, LA).
  - Each shows its own skin from the sheet (`teams-icon-v1.webp`, a strip of 32 cells 72 px each; `.bb-team-ic`).
  - Wearing one turns the jersey and helmet to the team's colour `c`, shaded as the old colour was
    (`blitz-sprites.js` `recolour`, the sheet's middle tone). Pants and whites stay.
  - A uniform recolours a sheet's own colour: red, or blue on the #11 (`BASE`). The colour uniforms turn his blue too.
- Not cut:
  - The sheet's vehicles: their rider is the #11, and the animation rows are small.
  - The effects, the power-ups, the obstacles, and `teams32.png` (its jetpack portraits and tiny frames).
Verify `python3 tools/blitz/sprites/sheets_v3.py eleven teams --previews=<dir>`, `node tools/blitz/check-blitz.cjs` (now: six
players, 32 teams with their pictures, the #11 in the Packers' green) and `tools/blitz/check-challenges.cjs`.

## Blitz Breakout: the second set of sprites (December 3, 2026)

Evan sent eight sheets: "Update Breakout Blitz using new sprites". Everyone. They're kept as sent in `tools/blitz/src/sprites/`
(`runner3`, `rides3`, `caped`, `holiday`, `purple`, `rodeo`, plus `fx3` and `skins3`, not cut). `tools/blitz/sprites/sheets_v3.py`
cuts them. Each animation is a box on its sheet, and its frames are the biggest pieces in that box. Labels go, and so do ground
shadows. Pixels under alpha 200 are recoloured from the solid ones, so no red or pink fringe is left. The atlases are
`img/blitz/sprites/runner-v3`, `buggy-v2`, `truck-v2`, `eagle-v2`, `jetbike-v1`, `caped-v1`, `holiday-v1`, `purple-v1` and
`rodeo-v1` (`.webp` and `.json`), plus each player's shop picture, `<name>-icon-v1.webp`. `--previews=<dir>` draws each
animation on its anchors.
- **The runner** has run, takeoff, fly, glide, land, hit, idle, celebrate, jump and slide.
  - Fly is the sheet's flight loop: headfirst, jets firing. It replaces Dec 1's hover/glide frames, which were built because
    the old sheet's flight was a running stride.
  - Glide is that loop with its flame and speed lines taken off. It's used when he falls, and under a shop flame, which is drawn
    from the frame's `nz` (where the flame left the pack, and its angle; `views/blitz.js` `nozzleAt`).
  - When he's hit, he plays the sheet's knockback, then holds the frame where he lies (`down` in the JSON).
  - The title shows his idle loop.
  - v1 and v2 stay on disk for old caches.
- **The rides** keep the core's three kinds (`core/blitz.js` `VEHICLES`, `VEH` and the seeded rules are unchanged): the Off-Road
  ATV is the buggy, the Muscle Car is the truck, the Warhawk is the eagle. The Jet Bike flies as the eagle does, on every other
  ride he takes (`run.vehicles % 2 === 0`, the view's choice; `s.rideSheet`).
  - The pickup banners and the hop challenge name the new rides: The ATV, The Muscle Car, The Warhawk, The Jet Bike
    (`VEH_NAME`, `rideSheetOf`; the hop challenge says "the ATV or the Muscle Car").
  - `RIDE_FIT` is ATV 86, car 94, Warhawk and Jet Bike 80 units wide (the new rides are about as tall as they are wide).
  - Not cut, because their frames run into each other on the sheet: the mount and dismount row, the car's burnout, and the Jet
    Bike's boost. The ATV's boost is cut but not played (as before: only the truck plays its boost).
- **Players**: a fourth shop tab (`core/blitz-shop.js` `HEROES`; the shop's `hero`, `hero:<id>` in `own`). The red #7 is free.
  The others are Captain Blitz (2,500, a caped hero), Holiday Hauler (3,000, Santa-hatted #1), Purple Rush (3,500, purple #18)
  and Rodeo Rampage (5,000, cowboy hat and fringe jacket; named generically).
  - A player's sheet loads when he's put on (`views/blitz-sprites.js` `PLAYERS`, `load`). Each sheet is scaled by its own run
    (`scaleOf`).
  - A uniform recolours whoever is on.
  - A tab still on an older build that writes the shop drops `hero` (its `cleanShop` doesn't know it).
Verify `python3 tools/blitz/sprites/sheets_v3.py --previews=<dir>`, `node tools/blitz/check-blitz.cjs` (now: fly and glide, the
eagle on the Warhawk or the Jet Bike, the Players tab: the #7 on, the rest out of reach, one played and his sheet drawn, the #7
again; four tabs centred and holding still) and `node tools/blitz/check-challenges.cjs` (the rules unchanged).

## Home: a finished daily game's tile is today's scoreboard (December 3, 2026)

Evan: "Once a daily game is completed, the user should see the scoreboard in place of its cover. There should be a title
at the top so users know what the scoreboard is referring to." Everyone. A daily game finished today (its cell's `fin`:
Daily Puzzles, 17–0, the Two-Minute Drill, Kick It, Return Man, Blitz Breakout; in Daily games and in Favorites) shows
today's scoreboard over its art (`dash-model.js` `boardOfTile`, the cell's `board`; `dashboard.js` `boardHTML`, `.dh-sb*`
in `css/views/dashboard.css`, dark on every skin, the cover faint behind): at the top the game's name (the title, over a rule in
the game's colour) and "Today’s scoreboard", the mark (TEST, BETA) and the dot or pinned star beside the title; then
up to `BOARD_ROWS` (5) rows, rank (medal colours for 1-3), name, score, yours lit; lower than 5th, the first four and you.
The rows are the game's state's `rows` (each core's from `daily.LB.raw`, the board as this phone may see it; never
`LB.all`). With none: "Loading…" (the board or the game's core not in yet), "Scoreboard offline" or "No scores yet", and
the result's chip (7 MADE) at the foot. A tile too short for every row (a 108 px tile on a 320 px phone, a title on two
lines) drops the lowest rows that aren't yours (`fitBoards`, one pass a frame, only when a board is drawn or changed or
Home is shown or resized). The PASSED signal shows as its gold dot by the title (its chip would cover the rows). The
tile's label reads the board after its own words ("Today's scoreboard: 1st Evan, 700; 2nd you, 640."). A game still to
play, and Daily Puzzles on a new day, keep their covers. The game's page (its Leaderboard, Today | Season) is unchanged.
Verify `node tools/home/check-dash-rules.cjs` (the board: five rows, yours last when lower, what stands in, the label,
`cellSig`, Favorites, a new day), `node tools/home/check-dashboard.cjs` (`dash/flow.cjs`: the board titled with the game
on the finished tiles only, a long board fitting 320 px with your row kept, patched in place; `signals`, `policy`) and
`tools/blitz/check-blitz.cjs` (Home after today's run). The hub scripts (`tools/home/hub/check*.cjs`) stage Dec 2 2026's
puzzle lineup (College, Word Wheel, Higher or Lower) and fail on Dec 3's (Mystery, Grid, Connections, Number Trivia)
with or without this change; with the clock pinned to Dec 2 the same two of each fail either way.

## Home: no suggested game at the top (December 2, 2026)

Evan, with Home showing Return Man as "Up next": "Remove the suggested game at the top". Everyone. Home is the date, then
the rows (Daily games first) and the dock: no hero, no wash of its art behind the top, no Play on Home. `dash-model.js`
`SHOW_HERO = false` (true brings it back; `arrange`'s input `hero: true` turns it on for the checks, as `allDay` does):
the plan's `hero` and `heroTile` are null and every game is in its row, Daily Puzzles too (first in Daily games on a fresh
day, at the end once finished). `dashboard.js` draws and patches without it (a null hero is guarded everywhere; focus falls
back to the first tile). A tile opens its game's page as before, and the page's Play is the one the hero had: Try again
while the puzzles can't be reached (the tile's label says Offline), Load new puzzles on a new day (Daily Puzzles is then
still to play, not `fin`, with a gold NEW PUZZLES chip on its art: `ownWords`, `rowsOf`, `gameCell`), Accept for a live
Rivals challenge (declined from the challenge's own notice, which drops in on any screen), Back to the table, See your
realm. Signals still put their game first in its row with a chip, and Rivals' and Keepfall's words under their tiles. A
check fixed with it: the "wobbled hold" in `tools/home/dash/pins.cjs` can open the page as a tap would, and with the first
row now where the page's Play lands, the next test's tap pressed Play; it shuts the page first. Verify
`node tools/home/check-dash-rules.cjs` (the hero's rules with the switch on, the shipped Home with it off, 3000 random
worlds of both), `node tools/home/check-home-record.cjs`, `node tools/home/check-dashboard.cjs`,
`tools/media/check-media-room.cjs`, `tools/dynasty/check-launch-reset.cjs`, `tools/puzzles/check-home-browser.cjs`,
`check-home-transition.cjs`. This supersedes "The hero" in the console dashboard section below and every other mention
of the hero in the Home sections.

## Home: no words under the game tiles, but Rivals' and Keepfall's notifications (December 2, 2026)

Evan: "Remove the text under each game card. Only the Keepfall and Rivals game modes should have notifications underneath
them." Everyone. A game's tile (`views/dashboard.js` `cellHTML`/`patchCell`) shows its art and name only; under Gridiron
Rivals and Keepfall (`dash-model.js` `NOTES`) goes a signal's words in gold (a challenge or battle, a raid, a finished
upgrade, the free pack) and nothing otherwise. Each cell's `note` is that line (`.dh-st`, hidden while empty). Its `st`
(where it stands: "2 of 4 left", "7 made · 2nd of 5", "Raided by Mason") still makes the tile's spoken label and the
cold-start cache, and the dashboard keeps it on the cell as `li._st` for the checks. The chips, dots, marks and Daily
Puzzles' bar on the art, the hero's status and the Media Room's card (a video, not a game tile) are unchanged.
Verify `node tools/home/check-dash-rules.cjs` (every tile's `note`) and `node tools/home/check-dashboard.cjs` (fresh: no
words under any game tile; signals: Rivals' challenge and Keepfall's raid under theirs, nothing under the rest).
The tile's "status line" in the sections below is now that note.

## Blitz Breakout is a daily game; Home sorts by daily games and the others (December 2, 2026)

Evan: "Make the blitz breakout game mode a daily game. The Keepfall and Gridiron Rivals games should be the only repeatable
games. Sort on the Home Screen by daily games and the others." Everyone.
- **One run a day** (`core/blitz.js`): `begin(run)` starts today's run only if the profile hasn't run today (`dayOf(n)`: the
  record's day, or the day's marker), writing a marker under its own key, `gg-blitz-day:<profile key>:v1` (`{n, t, y, c,
  done}`), before anything is used up (a Head Start). An older build's tab can't overwrite it. The run keeps its yards and
  coins in the marker as it goes (`keepLive`: on Pause and every second of run time). `bank` marks it done (`run.day`, the day
  it began, even past midnight). A run left behind (the page went mid-run) is banked where it got to by `settleLive` (when
  blitz-board loads, and when the game's screen mounts or refreshes outside a run): yards and coins only, no challenges.
  Leaving the screen mid-run banks it then and there (`unmount`) and posts it. `moveRecord` moves the marker with a renamed guest.
  Another phone's run counts: `blitz-board.js` `todayOf(n)` takes this profile's row on today's board (`LB.raw`) when the
  phone has none (`elsewhere`). Today, Dec 2, counts as played for anyone who already ran.
- **The screen** (`views/blitz.js`): the title's kicker says ONE RUN A DAY, or TODAY'S RUN IS IN, which replaces Break out with
  today's yards, the place (or OTHER PHONE) and "Next run in" (`.bb-today`). A press of Break out (or Space) once today's run
  is in starts nothing. The run's card has no Run it back: "Next run in" (`.bb-next`) and Leave (focused). The countdown
  ticks every 15 s, and midnight brings Break out back without a reload. Evan's Test play (`B.setTest`, from `games.js`
  `testAll`) runs as often as he likes: no gear, nothing banked, posted or counted toward challenges, with a note on the card.
  The checks' phones can run again through `__dev.many` (never set by the app).
- **Home** (`views/games.js` `GAMES` blitz `kind: 'daily'`, `blitzState`: `done` with today's yards (`812 YDS`), place, "on
  another phone"; `dash-model.js`): the rows are now **Daily games** (the ones still to play today first, in the old Still
  to play order, then the ones finished today, a PASSED one first, then the catalogue's order; the meta "N left · resets in"
  or "New games in"), **Play anytime** (Rivals and Keepfall only: something waiting first, then opened, the latest first,
  then never opened), **Favorites** and the **Media Room** (its own section since the same day, below). Still to play today, Keep playing, New and Played today are gone, and the
  facts' `blitz` too (its tile's words come from its state like any daily game). A game finishing slides to the end of
  Daily games and glows (`dashboard.js`; said "X finished: moved to the end of Daily games."). Its page (`dash-hub.js`) has
  Your result, Your runs (level, title, best), the Leaderboard, the countdown and About. NEW games never opened are no
  longer a row: Rivals and Keepfall show NEW on their tiles in Play anytime.
- Challenges and levels still come from runs, so they move one run a day now.
Verify `node tools/blitz/check-blitz.cjs` (its last section: no Run it back, today's run on the title with its place and
countdown, Space refused, midnight, a run left behind across a reload, leaving mid-run, a run on another phone, Home's two
rows), `tools/blitz/check-challenges.cjs`, `node tools/home/check-dash-rules.cjs` (Daily games' order and `fin`, Play
anytime's order, Blitz's words), `node tools/home/check-dashboard.cjs` (every script now reads the new rows),
`tools/home/check-home-record.cjs` and the other checks listed under Home below.

## Home: the Media Room is its own section, the newest video only (December 2, 2026)

Evan: "Make the media room its own section on the home page and only preview the latest video upload. The rest can be
removed." Everyone. The last row, Watch, is now a section titled Media Room (`dash-model.js` `ROWS` 'watch'), holding one
card the page's width (`latestCell`, kind 'latest', key 'latest'; `dashboard.js` `latestHTML`, `.dh-lv` in
`css/views/dashboard.css`, dark on every skin): the newest video's poster (`latestOf`: the press conference of the latest
week of the newest season; with none, the first video), LATEST VIDEO (NEW VIDEO and a gold dot while the press-conference
signal is on that video), its title, "Week 13" (with "12 min left" or "Watched"), its game line and Watch (Resume when part
watched); the card opens its title page (`/puzzles/media?v=<id>`), and See all at the header's right opens the Media Room.
Until the videos are in, the same card is the Media Room itself (Open), so a video arriving is a patch, not a reshape.
Gone: the Media Room's tile, the up-to-five episodes after it (`episodesOf`, `EPISODES_MAX`), the Media Room as the hero (a
new press conference and NEW no longer lead: `heroOf` skips 'watch' games) and as a Favorite (`core/home-record.js`
`pinnable`: a stored Media Room pin is let go on read, `PIN_MAX` 8). Verify `node tools/home/check-dash-rules.cjs`,
`node tools/home/check-home-record.cjs`, `node tools/home/check-dashboard.cjs` and `node tools/media/check-media-room.cjs`.
This supersedes the dashboard section's Watch row, the Media Room in the hero's rule 4 and 6, and its tile below.

## Keepfall: suggested upgrades (December 2, 2026)

Evan: "Add a suggested upgrade section to the Keepfall game". Everyone. Build opens with **Suggested upgrades** above the
shop (`views/realm.js` `suggestedHTML`, in `shopHTML`; styles `.rl-sug*` at the end of `css/views/realm.css`): up to four
rows, each a building with its level now and next, why (gold), what the level gives (`upgradeBenefit`), its cost and time,
and a state pill: Ready (green edge), Builder busy, Training under way, "650 more Ale", or "Needs more Gold storage". A row
goes to the building's card and spends nothing; the card's Upgrade is where it's paid, as ever. While the builder is on a
job the heading says when he's free and nothing is Ready. `core/realm.js` `suggestedUpgrades(s, now, max = 4)` (pure)
picks them: only buildings that are up, the lowest of each kind, never one that needs a higher Castle, is at its top, is
under way or is a hut; what can start now first, then by what it's for: the Castle till raids open (level 3), storage
that's in the way (the Castle's or another's next level costs more than the realm holds: the reason names it) or 90% full,
mines and breweries, a barracks whose next level opens a soldier, the war camp, the hatchery, the weakest defense, other
storage, the Castle (second once everything else is as high as this Castle allows, sooner from 70%), walls. The "Next
step" button over the lot is unchanged. Verify `node tools/realm/check-suggested.cjs` (optional `--shots=<dir>`: the rule
on staged realms, Evan and Mason; the section above the shop, a row to its card spending nothing, the card's Upgrade, the
builder busy, 320 px, Enter). `tools/realm/check-ui.cjs` stops at its two Keepfall kit checks that already fail as Evan,
the same with and without this change.

## Home: a console dashboard (December 2, 2026)

Evan: "The floating games you swipe through seems old school. What is a new digital design for something like this?", then
"Console dashboard (PlayStation 5, Xbox, Netflix)". Everyone (nothing in it reads `data.isOwner()`; Evan keeps only his Test
pill). Three designs (the player, the code, the screens) were judged into one spec; built in stages. Home (`#/puzzles`,
`views/puzzles.js`) is the date title, the dashboard (`views/dashboard.js` `dashHTML`/`mountDash`, styles
`css/views/dashboard.css`, class prefix `dh-`) and the apps as a dock.
- **It replaces earlier asks** (say so if he asks why): Daily Puzzles leads as the hero only until today's are finished
  (Nov 11's "first whether or not they're done": `dash-model.js` `HERO_PUZZLES_ALL_DAY = true` restores it); Home scrolls
  (Oct 27's "shouldn't be able to scroll down"); the six apps are one row, a dock stuck to the foot (`.hm-apps`, Oct 30's
  3 x 2 grid; "Matchup of the Week" reads "Matchup" there); a status line is back under each game (Oct 30); the cases,
  booklets, discs, the up-close view, the disc launch and Evan's Scoreboard / Front cover pills are retired (a tile opens
  the game's page; the printed backs of Rivals, Blitz and Keepfall are that page's About); the teal smoke is gone (the top
  of Home takes the hero's blurred art, dark skins only).
- **The hero ("Up next")**: the game's cover, an eyebrow, its name, live status and one Play button (and a second button to
  its page). `views/dash-model.js` `arrange()` (pure) picks it, first match: Daily Puzzles while loading, errored, new,
  started or a new day waits; a live Rivals battle or challenge (Accept / Decline on the hero); a daily game started but
  not finished; something waiting (a Keepfall raid, being passed on Blitz's board, a new press conference); the next daily
  game not played; a NEW game never opened; a lasting game with something ready or opened in the last 7 days; else Daily
  Puzzles, done for today. It never changes under a finger (below).
- **Rows**, fixed order, an empty one not drawn: Still to play today (daily games not finished; started first, then most
  played), Keep playing (lasting games opened; something waiting first, then most recent), Favorites (pins, your order; a
  dashed tip till the first pin), New (lasting games never opened), Played today (finished daily games; a PASSED one
  first), Watch (the Media Room, then up to 5 episodes: continue watching, then unwatched press conferences). Every game is
  in exactly one status row besides Favorites and the hero.
- **Tiles**: 3:4 art (`img/games/tiles/<stem>-v1.webp`, 456 x 608, and a blurred backdrop `<stem>-bg-v1.webp`, both cut
  from the covers by `tools/home/tiles.py`; `GAMES[].tile` / `bg`; a changed tile gets a new version), the name, a status
  line ("2 of 4 left", "7 made · 2nd of 5", "Raided by Mason"), marks (NEW, BETA, TEST), a chip (IN PROGRESS, 740 PTS,
  PASSED, RAIDED, FREE PACK...), a dot (gold waiting, red live), a star when pinned. `views/games.js` keeps the catalogue
  (`GAMES` with `kind: 'daily' | 'anytime' | 'watch'`), each game's state (`stateOf`, plain data: chip, place...) and
  the boards; a tile's words come from `dash-model.js` `statusOf`.
- **A game's page** (`views/dash-hub.js` `openHub`, a sheet; `css/views/dash-hub.css`): from any game tile (not the Media
  Room's, which goes straight in), the hero's second button or its cover. Header (art, status), Play (the same labels and
  routes as the hero: a finished game opens its results, which the shelf never could), Pin with Move earlier / later, then
  by game: Daily Puzzles' steps, Your result, the Leaderboard (Today | Season, `rowHTML` from `daily.LB.raw` through the
  cores, Ale tags on the ranked games, 17-0's team sheets once you've played), a countdown, where you are in Rivals, Keepfall
  and Blitz, and About.
- **Pins and order**: press and hold a tile 450 ms to pin it (a toast with Undo); a pinned tile's hold opens a menu (Unpin,
  Move earlier / later, Open its page); drag to reorder inside Favorites; right-click and Shift+F10 do the same; arrows
  move between tiles and rows.
- **Waiting for you** (signals, `dashboard.js`, each from data the phone may read: boards from `daily.LB.raw` only, raw
  saves parsed, never `D.mine()` / `F.mine()`, which make saves): a live Rivals challenge or battle (`core/rivals-live.js`),
  a raid on your Keepfall realm (`realm.js` `pendingOn` with `LB.raw`), someone passing you today on any board (a baseline
  kept in the record; cleared by opening the game or its page), a new press conference (new on this phone within 72 h and
  since the Media Room was last opened), a finished Keepfall upgrade, Rivals' free pack. A signal puts the game first in
  its row with a chip and gold words, and can take the hero.
- **The record** (`core/home-record.js`): `gg-home:<profile key | visitor>:v1` on the phone, never posted: `pins`, `last`
  (last opened), `n` (times opened), `pl` (today's place baseline), `pk` / `pkAt` (the newest press conference and when it
  was first seen), `k` (each daily game's last tile state, for a cold start), `tip`. `js/app.js` `syncVisibility` calls
  `home.visit(path)` on every screen change, so every way into a game counts (once per entry, a new count after 30 min). A
  new record is seeded from what the phone already knows (the seen flags, day stores, Blitz's runs, saves' times). A
  renamed guest's record moves with them. Stored ids are checked against `IDS` as own keys.
- **Refresh**: `refresh(why)` builds the states, signals and record into a plan; the same shape is patched in place (text
  only); a different shape (a tile changing rows, a new hero) applies at once only in the first moments after mount, on a
  profile, pin or new-day change or on coming back to Home, or once nothing in the dashboard has been touched for 8 s;
  else it waits. Motion is `ui.flip`; none under reduced motion. No animation frames at rest.
- **Checks**: `node tools/home/check-dash-rules.cjs` (the hero's rules, every tile's words, the rows' partition),
  `node tools/home/check-home-record.cjs` (the record: shape, seed, visits, pins, the place baseline, the press rule,
  renames), `python3 tools/home/tiles.py --check` (the art), `node tools/home/check-dashboard.cjs` (a real browser:
  `tools/home/dash/*` and `tools/home/hub/*`: a fresh day for five profiles and seven sizes, the geometry tables, flows,
  pins, the refresh policy, signals, skins, edge cases, every game's page), and the checks that used to look for the shelf:
  `tools/blitz/check-blitz.cjs`, `tools/media/check-media-room.cjs`, `tools/dynasty/check-launch-reset.cjs`,
  `node --experimental-vm-modules tools/dynasty/check-preview.cjs` (Rivals' tile, NEW only while new or unopened),
  `tools/puzzles/check-home-browser.cjs`, `check-home-transition.cjs`; the kit's "Home dashboard: …" and "Return Man on
  Home …" replace its shelf checks. `tools/puzzles/check-case-flip.cjs` and `tools/games/check-launch.cjs` are retired. A check's phone marks
  `core/release.js`'s v3.0 sheet seen under that profile's own key (`gg-release-3.0:` + a member's id, `user%3A<id>`,
  `guest%3A<name>` or `visitor`): unseen, it opens over Home (which is idle at once now), and a reload landing on its history
  entry leaves the page.
- **The shelf's code is gone**: `views/games.js` is the catalogue, each game's state and the boards' rows only (no
  `listHTML`/`mountList`/`miniRows`, no case-only state fields: `meta`, `actions`, `turns`, `again`, `sticker`);
  `views/game-case.js`, `views/game-launch.js` and `css/views/game-case-owner.css`, `game-case-controls.css`,
  `game-launch.css` are deleted. The covers, booklets, discs and backs stay on disk and on `GAMES` (`art`, `book`,
  `disc`, `back`) as the record and for phones still on an older build; the worker no longer precaches them.
- **Dragging a Favorite on an iPhone**: the touchmove that holds the rail still is registered once, at mount
  (`onTouchMove`, not passive); an iPhone ignores one added after the finger is down.
- **A review** (two of four areas, the rules and the screen, each finding reproduced in a browser and checked by hand;
  the reviewers of the game's page and of the rest of the app, and the verifiers, hit a usage limit) fixed: Keepfall's
  `online` listener took raids and made a save for whoever had Home open (`core/realm.js`: it syncs only a realm already
  open); "passed" from a board the server hadn't confirmed (a first snapshot from the cache can be your row alone:
  the place baseline is kept only once `daily.LB.synced`, Blitz's too) and from yesterday's puzzles just after
  midnight; a press conference stamped new again when a cached snapshot showed an older week first
  (`home-record.js` `notePresser`: an earlier week never replaces the newest); Undo restored a snapshot, so the first
  of two pins' Undo took both back (each Undo takes back its own change, one pin toast at a time, never on another
  profile); the hero's status cut puzzle names (4 lines) and a tile's cut its place (2 lines; the name keeps one); a
  waiting refresh left the hero's own game's tile words stale (`arrange` returns `heroTile`); a hold cancelled by a
  redraw opened the game's page on release; the red LIVE chip's white text was 4.2:1 (`#D92D30`).
The rows above were replaced the same day by Daily games and Play anytime (the section above this one). The sections below that describe the shelf, the cases, "Daily Puzzles leads the shelf", the case scoreboard controls and
the Home screen's app grid are history where they differ from this one.

## Word Wheel: three words in a crossword, the wheel on top (December 2, 2026)

Evan, with today's Word Wheel (CONTEST, 14 slots): "Make it at the top of the screen with the words below it. Make a 3 word
crossword puzzle and the user has to get it without 3 misses. Bonus words do not get any points. The way it is currently
laid out is too time consuming and it should be played quickly. The longest word should contain all the letters on the wheel
and should be the football related word." Everyone. The screen (`views/bonus.js` `wheelMount`, `css/views/trivia.css`): a
line with the count ("1 OF 3 WORDS") and the misses, the word being spelled between ⌫ and ✓ ("Swipe the letters" while
empty; one fixed height, so the wheel never moves mid-swipe), the wheel, then the words, the hint and Finish; finished, the
head with the result over the words. Sizing: `--wa`, the room between the run's bars less the notch and home bar, goes to a
5-row crossword's squares first (`--xcell`, 26-40 px, never wider than the card: `cqw`) and the wheel the rest (150-280 px,
its letters by the wheel: `cqw`), so from 375 x 667 up (home-screen iPhones too) the wheel and the whole crossword show
together; 320 x 568 scrolls a little. From the next Word Wheel (puzzle day 73, Wed Dec 9 2026; wheel level 2) a level is a
little crossword (`data/trivia-v9.json`, `[letters, targets, extras, base, ok, double, xw]`, `xw` = `[[word, row, col, 'a' |
'd']]`, `wheelGrid`): the football word across (every letter on the wheel; double: 100 of the 200, tagged ×2, edged gold)
and two common 4-5 letter words crossing it downwards (50 each); a found word fills its squares in place; `XW_MISSES` (3)
non-words end it ("Out of tries", the squares not found in red); an extra word says "Extra word · 0 pts" and is listed, never
scored; another word of every letter (GUNSHOT on SHOTGUN, OUTERS on ROUTES) says "Not the football word"; a real word the
wheel doesn't ask for and a repeat cost nothing. Today's wheel (day 66, CONTEST) and Nov 27's keep their lists and five
misses (`wheelMisses`), now under the wheel. A build from before plays v8's list on a crossword day (only that step differs,
so the day keeps release 1): crossword saves carry `x: 1`; a list finished there stands, read only ("Today's puzzle is
played", its points and board entry kept); one under way starts over on the crossword. Data: `tools/puzzles/trivia_v6.py`
`build_wheel3` (`--wheel` or a full run; `wheel_bank` keeps levels 0-1 and every crossword level already in the bank in
place, then appends new families only): across words from `WHEEL_DOUBLE`, 6-7 letters, in ENABLE, not `WHEEL3_NOT_BASE`
(LAMBEAU, ENDZONE, SHUTTLE, ILLEGAL), one a family (`wheel_stem`: SCORED, SCORES and SCORING are one; TACKLES and CONTEST,
played, skipped); crossing words from web2 ∩ ENABLE (zipf 3.3+, no names: `WORD_NAMEY`, nothing in `WORD_BAD`), never inside
the across word, never anagrams of each other, two columns apart, at most 5 rows, never a pair used before, a word used
before counting against a layout; `WHEEL3_FIRST` opens with SHOTGUN (SOUTH, SONG), FUMBLES, HELMETS, BLITZES; extras the
common words (3 letters zipf 3.6+, longer 3.0+, no names), the rest `ok`. 63 levels (61 crosswords: 14 months of weekly
wheels). v8 and v7 stay as deployed. A review (one agent's findings checked by hand; its verifiers hit a usage limit) fixed:
the finished grid ran past the card at 320 (40 px squares), a word of every letter was "Not on this wheel", names and
GUNSHOT among the extras, near-repeats (SCORED and SCORING, the same crossing pair twice), a rerun's dedupe, and a release
stamp that would have voided a whole day played on an older build. Verify `node tools/puzzles/check-trivia-v6.cjs` (now
also: day 73 played through by drags at 375 x 667; the crossword's points, ×2, a word filling its squares in place, an extra
word 0, a word of every letter, three misses, a reload, an older build's list finished and under way, eight screens with
simulated insets fitting the wheel and a 5-row crossword, reduced motion at 320 x 568 with every message fitting and the
finished grid inside the card; every v9 level a sound crossword, families and pairs unique, levels 0-1 as in v8, v7 and v8
as deployed).

## Blitz Breakout: boosted runs tagged on the leaderboard (December 2, 2026)

Evan: "Tag boosted runs on the leaderboard." Everyone. A run is boosted when it began with a Head Start or a Second Wind saved
it (`core/blitz.js` `BOOST` {head: 1, wind: 2}, `boostOf(run)`: the bits; a Second Wind held but never used is no boost,
nor is the Coin Magnet, which only pulls coins). The day's best on the phone keeps its run's `b` (`bank`; `cleanDays` keeps
1-3, drops anything else; a longer plain run that beats it takes the day without one), and it posts with the day:
`bb1.<profile key>.<day>.b` with `bt`, the day's `t` it belongs to (`core/blitz-board.js`; older builds ignore both). The
board's write merges (Firestore's set with merge keeps fields a later write leaves out), so a longer plain run, or an older
build's plain post, leaves the old `b` on the doc: `entryOf` takes `b` (1-3) only when `bt` is the entry's own `t`. Ranking is unchanged: a
boosted run counts like any other; it's only tagged. A person's day best across their phones carries its own run's tag, and
the Season row its best day's. The rows (`views/blitz.js` `rowHTML`) show the boost's marks on the row's second line, after its
coins (the shop's rocket for a Head Start, shield for a Second Wind, in a small cyan pill: by the yards they squeezed names
to two letters at 320), the row's words add "boosted with a Head Start" (or "a Second Wind", or both), and a key under the
list explains them whenever one shows (each mark kept with its words). The run's card (`boostNoteHTML`) says "Boosted:
tagged on the leaderboard" only when the run is the day's best a profile posts (saved, the day's best, not an unselected
phone), else "Boosted" (with the marks; read out with which boost). A review (each finding checked by a second agent) fixed
the merge's stale tag, the squeezed names (and rows growing past the list: `.bb-rows` is `minmax(0, 1fr)`), the card's
promise for a run that wouldn't post, and the key's marks wrapping away from their words. Runs posted before the tags (Dec 1-2 2026, the shop's first
day) carry none: the phone never kept what boosted them. Verify `node tools/blitz/check-challenges.cjs` (boost: the bits, a
day's best keeping, losing and replacing its tag, garbage dropped, entryOf, a person's best across docs and the season, the
post, a merging board left with an old b by a longer plain run and by an older build) and `node tools/blitz/check-blitz.cjs`
(a Head Start and Second Wind run: the card's note, the post's b 3, the row's two marks and words, the key, an untagged plain
row; a longer plain run after it: untagged though the doc keeps the old b; a boosted run that isn't the day's best: no
promise; a plain run: no tag, no note, no key; on a turned phone a doubly tagged 12,345-yard row keeps its name and the
list's width).

## Blitz Breakout: challenges to level up (December 1, 2026)

Evan: "Add challenges to level up." Everyone. Our own (no Jetpack Joyride names or texts: no "missions", "stars" or ranks).
Three designs (the player, the code, the screens) were judged and merged into one spec; built from it, with a node suite
and a review (each finding checked by a second agent).
- **Challenges** (`core/blitz-challenges.js` `CATALOG`): 14 in 7 families (yards: `drive`, `haul`; coins: `grab`, `purse`,
  `sweep`; fire: `dodge`, `dodges`; chains: `skim`; rides: `rides`, `wrecks`, `hops`; line: `lines`; style: `air`, `turf`),
  each `run` kind (this run only; its `p` the best run) or `all` (a total from when it was dealt), five tiers of target, a
  minimum level (the line's 7: it only comes from 267 yards on, rarely at first, so its targets are 1, 1, 2, 3, 5), full and
  short words (singular forms for 1) and a help line. Three at a time, each from a different
  family. The first three are fixed (Go 250 yds in a run, Grab 30 coins in a run, Dodge 3 footballs in a run); after that a
  slot is dealt (`deal`, by an FNV-1a hash of the profile key and the deal count: `state()` is pure, a reload deals the
  same) from what the level allows, of a family the other two don't hold, never what it held (`last`) nor anything else that
  run finished. The tier is set when dealt: `tierFor(L)`, T1 at levels 1-3 up to T5 from 13. A finished slot is dealt again
  at the run's bank, in place. One free swap a day (`swap`, two taps: Swap, Sure?), from the Challenges card.
- **What a run counts** (`core/blitz.js`, tallies only: nothing draws a random number or moves anything; seeded runs play
  exactly as before, which `check-challenges.cjs` proves against the last build's rules): coins not taken in a Head Start
  (`tally.c`), whole coin patterns (a pattern's coins share a group, `grp`; one missed or in a Head Start spoils it),
  footballs that flew past him (not through him, nor while he blinks), chains he passed within `SKIM` (18) units of their hit
  distance without touching (not while blinking), hops, first-down volleys beaten (the last row gone off, him not hit by it
  nor blinking through any of its beams: `lineThru`), the longest flight on foot (`air`, a ride or a Second Wind starts it over) and yards on the turf; rides and
  wrecks from `vehicles` and `crashes`; yards less a Head Start's (`ownYards`). `tallyOf(run)` gives them in yards.
- **XP and levels:** a finished challenge gives `XP` by tier (100, 150, 200, 250, 300); level L to L+1 needs
  `min(1200, 100 + 100 L)`; titles Walk-On, Camp Body, Practice Squad, Scout Team, Special Teams, Backup, Rotation, Starter,
  Playmaker, Captain, Pro Bowler, All-Pro, Game Changer, Superstar, MVP, Champion, Repeat Champ, Legend, Ring of Honor, Hall of
  Famer (from 20 on; the number keeps rising). Reaching L pays `min(1000, 100 + 50 L)` coins, and gifts (`rewardsOf`): a Head
  Start at 3, Silver Streak (a uniform) at 5, a Second Wind at 7, two Head Starts at 9, Comet (a jet flame) at 10, one of
  each at 12, Glacier (a uniform) at 15, two Second Winds at 17, Supernova (a jet flame) at 20, one of each every fifth level
  after. The four looks are levels only (`core/blitz-shop.js` `lv`, `owns`/`lockOf`: derived from the level, never sold;
  the shop shows "Level 5").
- **Judged at the bank** (`B.bank(run, key, at, CH.settle)`, once: `run.banked`): the slots against the run's tally (run
  kind: this run; all kind: the total), XP, every level reached paid once (the paid level is kept), the finished slots dealt
  again. A run is the profile's it started on (`runKey`).
- **Kept** per profile on the phone under its own key, `gg-blitz-ch:<profile key>:v1` (`{v, xp, lv, n, sw, a, last}`,
  `cleanCh`), so an older build's tab never writes over it; `save` writes the record, the shop and the challenges, or none.
  A renamed guest's moves (`moveRecord`: the higher XP and level, the slots the new name has dealt, else the old name's).
- **Screens** (`views/blitz.js`): the title's stats are Best yards and the level (a badge, the title, the XP bar; it opens
  the Challenges card); a first-timer gets the how-to, everyone else the three challenges (both only on a screen 661 px tall
  or more, so the card clears him). Mid-run, a challenge reached shows once, a toast under the floor line where no hazard goes
  (`--bb-floor`; its own live region; sound `goal`), a skim or a whole pattern gets a cue while a challenge wants it. Pause
  lists this run against the three. The run's card has the level (its bar filling from before the run), what this run
  finished and the three as they now stand (NEW for a refill); a phone that couldn't save the run says so. A level up shows
  its own card first (the badge, the title, what it paid, Wear/Use for an unlocked look, what's next; sound `level`,
  confetti, read out), Continue or Escape to the run's card. The Challenges card: the level and what the next pays, then
  Challenges (each with its words, where it stands, its XP and help, Swap) or Levels (every title and its rewards, opened at
  yours). At 660 px tall or less the run's card drops its stats row (since the boost tags, below: they repeat the HUD's and
  the Shop's coins); at 520 its rows (the header and what was done stay).
- **A review** (each finding checked by a second agent) fixed: the line dealt from level 3 sat unmoved for dozens of runs
  (now from 7, lower targets); a volley blinked through counted; a stored id like 'constructor' passed for a challenge and
  broke the title and every bank (own keys only); a swap's reset kept "Sure?" for screen readers, and arming a second slot
  left the first armed (each its own timer, one armed at a time, a refusal disarms); the run's card's done line was silent to
  screen readers (hidden text, not a label on a paragraph); the level card ran past Continue on a short desktop window (its
  rewards scroll); Wear dropped focus; a queued toast chimed in the tumble; reached levels were dimmed below AA.
- **Leaderboard** (`core/blitz-board.js`): from level 2 the level rides beside the profile's days, `bb1.<profile key>.lv =
  {l, t}`, posted when it rises; the rows read "Lv 7 · " (the highest across a person's phones; `entryOf` skips it, so
  nothing that reads days, and no older build, takes it for one).
Verify `node tools/blitz/check-challenges.cjs` (66 checks: the catalog, the curve, dealing, every tally staged on the real
core, settle, save with failures, moves, swap, the shop's level looks, the rules unchanged against the last build, the
board) and `node tools/blitz/check-blitz.cjs` (a first-timer's title, the starter three, the toast once, Pause, level 2's
card and coins, the run's card's block, the level posted once and shown, the Challenges card, a swap and a refused one, a
locked look, level 5's Silver Streak worn (focus kept), a refused bank, no toast in the tumble, a run banked to the profile it
started on, arming one swap disarming another and a reset restoring its label, the level card's Continue on 1280 x 440 and
1024 x 400 windows, the title clearing him
and the run's card fitting with every challenge whole at 320 x 568, 360 x 640, 375 x 667, 375 x 812, 390 x 844, turned, and
a desktop window).

## Blitz Breakout: a shop (December 1, 2026)

Evan: "Add a shop." Everyone. The coins a run banks are spent in the game's own shop, per profile on the phone: the coins stay
in the record (`gg-blitz:<profile key>:v1`), what's bought under a key of its own, `gg-blitz-shop:<profile key>:v1` (`{own,
suit, flame, mag, head, wind, useHead}`, `core/blitz.js` `shopKey`, `cleanShop`), so a tab still on a build from before the
shop, banking a run, never writes over it; `load` gives both as one record, `save` writes both or neither (a shop the phone
can't write puts the record back); nothing is posted, no new board field. `core/blitz-shop.js` holds the catalog and the transactions (`buy`, `equip`, `useItem`,
`setUseHead`, `runOptions`); a purchase or change counts only once it's saved (storage that refuses it takes no coins).
Gear: the Coin Magnet (400, 1,000, 2,200 for levels 1-3: coins within 70, 105, 145 units fly to him; coins only, never yards),
Head Start (150 each: the run rockets him `ITEMS.head.yards` 300 yards out of the tunnel at `BOOST_V` 820, untouchable (through
the chains; no footballs, first-down lines or crates meanwhile; coins in his way count), then "Your turn", 1.6 s safe and 1.5 s
before anything's fired; one used a run, its switch by Break out on
the title and the card, `useHead`) and Second Wind (300 each: the first hit on foot in a run is taken off him (a gold ring, up he
goes, 2 s safe), used up then and there; a ride's wreck still comes first). Uniforms (250-1,500): his red #7 in another colour
(`SUITS`; `views/blitz-sprites.js` `recolour` turns the sheets' reds, his rides' too, into the suit's hue once a sheet is loaded,
one sheet every 40 ms, kept per suit). Jet flames (300-2,000, `FLAMES`): with one on, his flight shows the glide frame with the flame
drawn at its nozzle (`views/blitz-art.js` `drawJetFlame`, `flameCols`; Rainbow turns), the exhaust's sparks in its colours.
The screen: a Shop button beside Leaderboard (the coins to spend under it) on the title and the run's card opens the shop card
(Gear · Uniforms · Jet flames, a tablist with arrow keys; Buy with the price, greyed with how many more are needed; Wear/Use
and ON for what's yours; Escape or Back). The HUD shows a Second Wind ready. Sounds `buy`, `boost`, `wind`. A renamed guest's
shop moves with their record (`moveRecord`: owned things joined, counts added, the levels' best, the Head Start switch as the
new name had it or, new, as the old one did). A run is banked to, and its Second Wind taken from, the profile it started on
(`run.key`, `runKey`), whatever another tab switches. A review (each finding checked by a second agent) fixed: the shop and
board cards sit at the top (the card's height changed with the tab, moving the tabs under a finger: a tap could buy a
uniform); the run's card fits 320 px with a Head Start's switch (and did not quite without: `minmax(0, 1fr)` column, a
container query for narrow cards); the HUD's Second Wind badge sits on the coin pill's corner (it took the yards' width);
the gear's names wrap (counts and levels show), the leader's line by Leaderboard takes two lines; the run's card shows the
coins left after a trip to the shop; no blinking while a Head Start carries him, and when it ends on reaching the Practice
Field the place's banner stays and "hold" is the hint under him; only the uniform on is kept (about 20 MB a set) and a sheet is
never recoloured inside a frame. The leaderboard is unchanged: a
run with a Head Start or a Second Wind posts like any other. Verify `node tools/blitz/check-blitz.cjs` (the shop: buying, the purse,
the tabs holding still, what can't be afforded, storage that refuses (the record or only the shop), an old build banking a run,
wearing, the recolour's pixels and one uniform kept, the switch, a Head Start to 300 yards used up without blinking and its end
at the Practice Field, the magnet pulling in a coin behind him, the bought flame, a Second Wind taking one hit, the card's
coins after shopping from it, a moved record, 320 x 568: the shop, the gear's names, the leader's line, the run's card with 1
and 99 Head Starts, the HUD with a Second Wind; the check's phones skip the launch splash, whose buzz before a tap Chromium
logs as an error) and
`node tools/blitz/check-fair.cjs` (runs without gear are as before).

## Blitz Breakout: in the air he holds the jetpack (December 1, 2026)

Evan: "The player looks like he's running mid air when he flies. Make it look like he's holding onto/controlling the
Jetpack mid air." Everyone. The sheet's flight loop (fly 1-8) is a running stride drawn in the air, so played as a loop he
ran on nothing; it's no longer played. `tools/blitz/sprites/runner_hover.py` builds two frames from takeoff 6 (leaning
into it, legs together trailing under him, his near fist at his hip under the pack) and writes `img/blitz/sprites/runner-v2`
(v1's atlas and animations plus these; v1 stays for old caches and the booklet): `hover`, a steel control arm from the pack's
lower front corner (a bolt) down into his fist, his glove drawn back over it so his hand closes round it, the grip out the
front of his glove with a red throttle on top, the sheet's flame on; `glide`, the same with the flame and its glow taken
off the nozzle (along the flame's own line, its colours only, his outline, pants and red stripes kept). Both keep takeoff 6's
anchor. `views/blitz.js` `drawPlayer`: after the takeoff he's on `hover` while held and `glide` when let go, with a gentle
bob and sway (none under reduced motion) and the lean by his climb or fall as before; the exhaust comes out of the hover
frame's nozzle (`nozzleAt`, `NOZZLE`, turned with him). `views/blitz-sprites.js` `VER` (runner: 2). Verify
`python3 tools/blitz/sprites/runner_hover.py --previews=<dir>` (the frames on navy, grey and sunset) and
`node tools/blitz/check-blitz.cjs` (held: hover; let go: glide).

## Blitz Breakout: a held finger never selects text (December 1, 2026)

Evan: "The screen keeps trying to select something to copy and paste when im playing." Everyone. Holding to fly is a long
press to iOS, which starts selecting text (the loupe, Copy | Paste) under a still finger whatever the CSS says unless the
touch is cancelled. `views/blitz.js` `bind`: the stage's `touchstart`/`touchmove` are non-passive and cancelled (not on a
button; the pointer events that fly him still come, and the cards' buttons, outside the stage, still click on a tap); a
document `selectstart` is cancelled while the game shows (a text field keeps its own); a selection already made goes on
Break out and on each press (`clearSelection`). `css/views/blitz.css`: no selecting or callout on `html.is-blitz`, its
body and everything in `.bb`. Verify `node tools/blitz/check-blitz.cjs` (nothing selectable, a stage touch cancelled, a
selection can't start, a 1.2 s long press flies him with nothing selected, a touch tap on the card's Leaderboard opens it).

## Blitz Breakout: easier, then harder as it goes (December 1, 2026)

Evan: "The game is too difficult. Make the gravity less and slow it down. The game should get progressively harder by
increasing the running speed and football rocket speed." Everyone. `core/blitz.js`: gravity 1000 (was 1550) with the
jetpack's thrust 2450 (was 3350), climbing at most 430 a second and falling at most 520 (were 470 and 640): he floats.
The Buggy and the Truck hop with gravity 1500 (was 2300), their hops lowered to keep the same heights (-695, -598), longer
in the air; the Eagle is unchanged. The run starts at 120 units a second (was 165) and keeps speeding up toward 320
(`speedAt`: about 180 at 1,000 yards, 250 at 3,000, 285 at 5,000; was 165 toward 345); a flaming football flies at
`fireSpeed` over the run's speed, 200 at the start toward 460 (about 285 at 1,000 yards, 380 at 3,000; was a fixed 400),
set when it's fired (`e.v`). The hazards still come by distance as before. `tools/blitz/check-fair.cjs` (new): a beam
search plays seeded runs on foot (no rides) at the narrowest band and reports any seed with no way through (`--seeds`,
`--yards`, `--beam`, `--per`; `--core` to compare another copy of the rules). Verify it (`--seeds=1-480` to 5,000 yards, beam 96,
a choice every 1/20 s; its defaults are the same but seeds 1-120, a few minutes a dozen seeds, so run shards in parallel; the merge key holds each state's footballs' lines, since a ball's warning follows him,
and the culling covers height and speed first, so a slow descent isn't lost; on Dec 1 2026 all 480 had a way through,
seed 99 only with --beam=400) and `node tools/blitz/check-blitz.cjs` (the truck faster than the run's own speed).

## Blitz Breakout: flaming footballs, a leaderboard and sound (December 1, 2026)

Evan: "Replace defenders with flaming footballs. Continue with leaderboard, sound and ship." Everyone.
Flaming footballs: the diving defenders are gone (their rig kit, dive pose and tackler on the tumble too). `core/blitz.js`
`fireball` (k 'ball') keeps their clock and warning (the badge at the right edge follows his middle, locks, then the ball
comes in at `FIRE_V` 400 over the run's speed, `fireSpeed` since the same day (above), one to three in a row); its hit box is the ball alone (`BALL`, half 11 x 6.5,
x `SIZE`), never its flames; a hit is `why: 'fire'` ("Torched by a flaming football") and bursts on him (fire, embers,
smoke, smoke off him as he tumbles). `views/blitz-art.js` `drawFireball` (a football in a spiral, laces rolling, a trail of
glowing puffs, flames licking its back) and `drawWarn` (the ball in a red badge with a !); `views/blitz.js` `embers`.
The booklet's third tile is FIREBALLS (`blitz-book-v3.webp`, `tools/blitz/booklet.cjs`).
Leaderboard: in the game (the case keeps Evan's printed back): a Leaderboard button on the title and the run's card, with
where you stand today ("2nd of 5 today", or the leader), opens Today (everyone's best run of the day; as many runs as you
like) and Season (everyone's best since the game's first day, with days played); Escape or Back goes back. Days count
from `core/blitz.js` `START` (Dec 1 2026, day 1, local midnight); `bank` keeps each profile's best of each day (`days`,
60 days). `core/blitz-board.js` posts a profile's day best when it beats what its phone's board doc has, under its own
profile key (`bb1: {<profile key>: {<day>: {y, c, t}}}`, so a phone that changes who it is never posts one person's runs
as another's), after a run, when the board comes in and when the app comes back; an unselected phone posts nothing.
Rows read `daily.LB.raw` (THE RULE), names by `realm-active.js` `visitWho` (members, app users, guests from a guest's doc;
no one's rows hidden); a day's best across a person's phones is the longest, ties to whoever ran it first.
Sound: `views/blitz-sound.js`, every effect made with Web Audio (no files): the jetpack's roar while he holds (the Eagle's
boost too) and a ride's motor, coins (rising on a streak), the wall, the chains, the line's warning beeps and beam, a
football's alarm and whoosh and its burst, the hit, a landing, a ride picked up and wrecked, a hop, a new place, the card
(a fanfare for a new best). The speaker in the corner turns it off and on (`gg-blitz-sound`, per phone); the audio starts
with Break out (a gesture), is suspended on pause and while hidden, and closed when the screen goes.
A review (each finding checked by a second agent) fixed: a phone whose own row daily.js `HIDDEN` takes off the board
(a duplicate phone) looked for its doc in `LB.raw`, never found it and posted again after every snapshot: `autoPost` finds
its own doc in `LB.all` (reading your own doc to decide a write isn't a scoreboard read) and never sends a day it has sent;
a guest who renames keeps one row: `data.js` `setGuest` logs a rename where it happens (one guest name for another, no
app user either side: `RENAMES`, `gg-guest-renames`), and whenever Blitz loads (or the profile changes with it open)
`blitz-board.js` `drain` moves their record on the phone to the new name (`core/blitz.js` `moveRecord`) and `autoPost`
carries every day the old name posted (the season's too) to the new name and clears the old one (`bb1.<old>: null`) in one
write, only from a board the server has confirmed (`LB.synced`: a first snapshot from the cache can be empty) (`gg-blitz-moved`
till then; renaming back works the same way). Folding by the doc's name was tried and dropped: on a
shared phone it gave one guest's runs to another. The board's list takes the keyboard (Safari), a held ↑ or Space
scrolling it; the HUD's score gives way so Pause and the speaker stay on screen (BEST, then YDS, wrap whole onto a line the
box doesn't show; the yards come down to 25 px by the HUD's width, `cqw`, so a long run with four-digit coins shows whole); the board card is sized by its container, not 100svh, so a turned phone (the portrait lock) shows the list; the
title's how-to hides under 600 px tall so the card clears him behind the wall; the sound suspends whenever the app hides
(the title and card too) and while it's off, and wakes from iOS's 'interrupted'.
Verify `node tools/blitz/check-blitz.cjs` (now also: a stand-in board with a member, an app user, a guest and no one's
row, a guest renaming before Blitz opens (a season best ten days back carried over) and back again, Today and Season, the post under Mason's key once and not for a worse run, a hidden phone posting once, his
place, a turned phone's board, the HUD's buttons and whole numbers on a 12,345-yard run with 1,234 coins at 320 and 390 px, the title clear of him, the speaker, every
effect, suspend on pause; the clock set to Dec 3 2026), and the home, case-flip, launch, swipe-back and media-room checks.

## Blitz Breakout: a side-on flight game, first design (December 1, 2026)

Evan: "Start designing a Jetpack joyride like game called blitz breakout. The game will play like Jetpack joyride with
obstacles to avoid with a moving background. The scenery changes every so often. The game should include coins to pick up
and vehicles to collect. Once the vehicle crashes, the player will continue on. Defenders come flying on to make the tackle
similar to the missiles in joyride. The game will start with the player breaking through the wall. The sprite animations
should include running, landing, and flying on their Jetpack (or whatever we decide is the propulsion system)." Everyone
(the standing rule); its case says BETA while it's designed. Our own game in that genre: its own names, art and rules, no
Jetpack Joyride names, characters or art. A case on the Home shelf after Return Man (`views/games.js` `blitz`, LASTING: no
board on the case (the game has its own, below), its printed back Evan's back cover (`g.back`), no flip control) opens `#/puzzles/blitz` (`views/blitz.js`, `chrome: 'none'`, full
screen, `html.is-blitz` hides the tab bar; no swipe back: `app.js` `NO_SWIPE_BACK`). Rules in `core/blitz.js` (seeded,
world units: the band 0..400, 12 a yard); the drawn art in `views/blitz-art.js` (hazards, coins, crates, the wall, the
stand-ins); styles `css/views/blitz.css`. The title: he waits crouched behind the locker-room wall; Break out: he charges
and the wall bursts (bricks, dust, a flash and a shake), then the run. Hold (touch, mouse, Space, W or ↑) to fire his
jetpack, let go to fall. The hero and the rides are Evan's sprites (same day, five sheets: the runner in red #7 with a
jetpack, a rocket eagle, a mechanical eagle, a buggy, a pickup truck): `tools/blitz/sprites/<sheet>.py` cut each sheet
(kept in `tools/blitz/src/sprites/`) into `img/blitz/sprites/<sheet>-v1.{webp,json}` (frames with anchors at the feet or
wheels; the near-invisible red-fringe pixels and the labels, numbers and shadows gone), each checked by an independent
inspector; `views/blitz-sprites.js` loads and draws them. His moves: `stance`, `runpack` (the run cycle with the jetpack
composited on, since the sheet's run has none), `takeoff`, `fly`, falling on the landing's first frames, `land`; a
tumble when he's hit. The runner stands `RUN_H` (36 x `SIZE` 1.62, about 58 units, a sixth of the band); each ride is
sized for play (`RIDE_FIT`: a matched helmet would make the buggy half a phone wide), the sheet's own size slips undone
(the buggy's rows by their own `helmet`, the truck's frames by their own `s`). Until a sheet loads the jointed rig
(`poseOf`, in his colours) and the drawn rides stand in. The hit circles scale with `SIZE`; the rides' are fitted to
their sprites (`VEH`; the check can draw them: `window.__bbHit`). The second eagle sheet (on wheels) is cut but not used.
The speed
climbed from 165 toward 345 units a second (120 toward 320 since the same day, above). Hazards: the chain gang's electrified chains (single, staggered pairs, spinning
from 15% difficulty, gates from 30%), the first-down line (a warning, then a beam across; never while a chain is ahead) and
flaming footballs (they replaced the defenders the same day, below: a red warning at the right edge follows him, locks,
then the ball comes in on fire; up to three in a row as it gets on). The speeds, gravity and football speeds were eased
the same day (the section above). Coins in patterns. A crate (every 2,600-3,800 units, none while riding) gives a ride: the Eagle (hold to climb,
glide down when let go, a bigger coin pull), the Buggy (tap to hop), the Truck (tap to hop, 30% faster, flames on); any
hit wrecks it
(debris, smoke, "Wrecked!") and he flies on with 1.5 s of blinking safety. Any other hit: he tumbles, bounces, skids, and
the card shows how (Torched by a flaming football, the chains, the first-down line), yards, coins, NEW BEST, the
Leaderboard, Run it back / Leave. The
scenery is Evan's panoramas (same day, nine pictures: "Use these for the background scenery"): `core/blitz.js` `SCENES`,
`img/blitz/scenes/<id>-v1.webp` (2172 x 724, `tools/blitz/scenes.py`), drawn by `views/blitz-scenes.js`. The Locker Room
first, then The Practice Field, Game Day, The Sports Bar, The Strip, The Highway, The Boardwalk, round again (not the
locker room). Each place is anchored to the world (`zoneAt`): its picture scaled so its `feet` line (the floor in front
of the back wall) sits on FLOOR and its top at `SCENE_TOP` (-64, under the HUD on a phone), the room above and below
filled with its own edge colours; shown twice, the second mirrored so the join is seamless (the practice field once:
mirrored, its yard numbers and GG would read backwards), about 280 yards a place; between places a dark gateway hides
the cut (a cross-fade ghosted one picture over the other), and crossing it announces the place ("NOW ENTERING"). A
picture still loading is stood in for by the drawn scenery (`views/blitz-art.js` `ZONES`). Not used: his sheet of six
sports-bar strips and his 3 x 3 sheet (too small to fill a phone; full-size ones slot in with a line in `SCENES`). The
runner grew with them (he was as tall as a bar stool), to 1.62 times the art's size with the sprites; gates' gaps widened
to match (140-170 less up to 20 as it gets on: 134-164 when gates start, 120-150 at the hardest). The band shows at least
240 units across (a narrow phone gets a shorter band, the rest filled with the scenery); sized by layout, so the app's
portrait lock on a turned phone draws it right.
Pause: the button, Escape, hiding the page or the app. Haptics only for touch. A review (code, a fairness bot over 480
seeded runs with no unwinnable death, docs; each finding checked by a second agent) fixed: the first-down line's rows are
placed in slices with the gap built in (picking and retrying could find no room for a third row and freeze the tab past
~1,250 yards); the view's `update()` keeps a run through the app's 'data'/'me' refreshes (they rebuilt it and lost the
run); a fly key held through a pause is swallowed, never stuck on after Resume or pressing the card's buttons
(`s.swallow`); every finger counts (`s.ptrs`); gateways draw in their own pass (no pop-in at the edge); the defenders'
numbers read the right way (retired with the defenders); the jetpack's exhaust is flame and smoke, the landing keeps the pack on
(`landpack`). Each profile's best, banked coins, runs and
its best run of each day stay on the phone (`gg-blitz:<profile key>:v1`, `core/blitz.js` `load`/`bank`; the coins are
spent in the shop, top of this file); the day bests go on the leaderboard (below). The case (same day, Evan sent a picture of a Blitz Breakout case, cover, back, disc and a pamphlet: "Game case. Do
not import that pamphlet. Create your own"): `tools/blitz/case_crop.py` cuts his cover, back cover and disc out of the
picture (kept as `tools/blitz/src/case-source.png`), un-warping the photo's lean: `blitz-cover-v2.webp` (808 x 1040; the
shelf shows its middle, the whole title), `blitz-back-v1.webp` (the printed back, `g.back`: fitted to the slot's width,
808 x 1202, the room above and below a gradient from its own edges, more below since up close keeps the top) and
`blitz-disc-v2.webp` (round, the hole clear). The booklet in the lid is our own, never the pamphlet (no Magnet, Shield,
2x Coins, game modes or endzone: none of them are in the game): `tools/blitz/booklet.cjs` draws `blitz-book-v2.webp`,
the arcade insert card three judges chose from three designs, with their fixes: HOLD TO FLY! in the cover's chrome and
gold with its lightning, a finger held on the screen, Evan's runner (his flight frame, cut out) climbing out of the wall
he broke with his flame carried on, coins, and DODGE! over the chains, the first-down line and the tacklers (v3 since the
footballs: FIREBALLS, below). The first design's v1 pictures stay for old caches.
The shop came the same day (top of this file). Verify `node tools/blitz/check-blitz.cjs`
(optional `--shots=<dir>`: the case for four profiles, up close every picture loaded (cover, back, booklet, disc), the title, the charge and the wall, fly/fall/land poses, Space,
coins, every place in order (each panorama loaded and announced), a gateway and a mirrored join, hazards over the
brightest sunsets, each ride's move and wreck (with its hit circles drawn), the first-down line, a flaming football's warning and flight, the hit and
card, the record per profile, the leaderboard and the sound (below), pause on Escape and on hiding, Leave; 320 x 568, a turned phone and a desktop window), the
home, case-flip, launch and swipe-back checks.

## Survivor: a shared loss keeps everyone in, and nobody is out early (November 28, 2026)

Evan: "Reset the survivor since both Jayton and I lost the same week. There needs to be a winner." Everyone. Evan and Jayton
were the last two (12 entered) and both lost week 12: Jayton's Dallas on Thanksgiving (38-39 to Philadelphia), Evan's
Denver the day after (5-27 to Pittsburgh). The rule already in `core/survivor.js` `pool` (everyone still in who picked
losing the same week all stay in) keeps them both in for week 13, so Survivor goes on until one is left; nothing was reset
on the board. What went wrong was the day between: a loss was marked out at once even while someone else still in had yet
to play, so from Thursday night to Friday Jayton showed Out W12 and Evan the winner. Now a loss in a week not settled yet
(someone still in hasn't played, or hasn't picked before the lock) leaves its player in with `risk` (the week): the pool tags
them "Lost · waiting", their card says they stay in if everyone left loses and go out if anyone still in wins, and there is
no champion while the last one standing's week is open. A missed pick still goes out at the lock, as before. A week everyone
still in lost together is named: `pool` returns `saved` ({w, keys}; each row `saved`, `savedWeeks`), the pool shows "Week 12:
Evan and Jayton both lost, so everyone still in stays in. Survivor goes on until one is left.", those cells wear a gold
ring, and your card says "Broncos lost, but so did everyone else still in, so you all stay in. Week 13's picks open once
Week 12's games are over." (`views/survivor.js`, `css/views/pickem.css`). The kit check "Survivor: the last two, one losing
before the other has played…" (`js/core/checks-lpick.js`) covers the wait, both losing and the other winning; the earlier
Survivor kit checks still pass.

## League › Seasons: past standings and playoff brackets (November 28, 2026)

Evan: "Add a regular season standings and playoff bracket for previous seasons under the league tab." Everyone. The League
tab's control is Standings · Seasons · Trophies · Records · Shame (`views/league.js` `SEGS`; `app.js` `LEAGUE_SEGS`; at 360 px
and under the five labels shrink to 11 px so none is cut off, `css/views/hall.css`). Seasons (`views/league-seasons.js`,
`#/league/seasons?y=<year>&v=standings|bracket`, the choice also kept per phone in `gg-league-seasons`) is every finished
season (`data.DONE`, newest first) as a chip rail, a line with the champion, the top seed and a link to the full season page,
and a Standings · Bracket switch. Standings is the regular-season table the season page draws (`season.js`
`standingsHtml`, now shared): seed (record, ties half, then points for), record, PF/PA, how the season ended, the bye and
playoff lines. Bracket is drawn top to bottom in two columns (`bracketOf`, `miniCard`): the byes over their side, each
quarterfinal over the semifinal it fed (the league reseeds, so the columns follow the real semifinals: the top seed's on
the left), a connector row carrying the Semifinals label, the join into the championship (the champion crowned, his path in
gold), the champion's name, third place, then the consolation games by week (`season.js` `bugCard`). A season of another
shape (not two quarterfinals each feeding one semifinal, e.g. 8 or 4 teams) falls back to its rounds as cards, so no game is
dropped and no bye is made up. Any game opens its matchup sheet. The tree's lines are the skin's `--ink-3` (a separator tone
was 1.3:1; readable on light skins too), the champion's name is ink with a gold trophy, losers' avatars dim, PF/PA wrap at
360 px and under (the season page too), and Full season has a 44 px tap target. Styles: `css/views/season.css` (the shared row
and card rules now also cover `.v-league .ls`; League › Seasons at the end). The season page (`#/standings/<year>`) and the
Standings segment's Seasons rail are unchanged. Verify `node tools/league/check-seasons.cjs` (optional `--shots=<dir>`: five
segments uncut at 320/360/390, every finished season's table against its games, seeds against the real quarterfinals, every
bracket's games, crown, byes, columns, gold path, third place and consolation, the matchup sheet, reload, a deep link, the
choice kept across segments, no sideways scroll and the tree inside 320; line and name contrast on Prime and Old School, PF/PA
whole at 320, the link's tap target; made-up 8- and 4-team seasons falling back), `tools/nav/check-swipe-back.cjs` and the
home checks.

## Daily trivia: 3-4 a day, word puzzles mixed in (November 27, 2026)

Evan: "Each day should have 3 game modes and a puzzle "Wordscapes, crosswords, etc"", then "Do not specify "bonus" puzzles.
They should just be mixed in the rotation. 3-4 puzzles a day. When there is a complex puzzle like the crosswords, there
should only be 3 puzzles but they do not need to appear every day." Everyone. From puzzle day `daily.MIX_FROM` (62, local
midnight Nov 28 2026) a fresh day is `FRESH_LINEUPS`' list in its own order (`daily.js` `mixOf`, `lineupOf`; `fullSet`
sorts a `mix` day's steps by its `t`): games and at most one word puzzle (Gridword, Word Wheel, Unscramble, Crossword,
Score Match; inside the app still the `bonus` step and DS.bonus). The long ones (Crossword, Word Wheel) come with two games
(3 a day, 600 points), the others with three (4, 800); two days a week are four games and no word puzzle. Weekly: Mystery,
Gridword, Connections, Number Trivia · College, Journey, Grid, Higher or Lower · Mystery, Crossword, Connections · Journey,
Unscramble, Grid, Number Trivia · College, Word Wheel, Higher or Lower · Mystery, Grid, Connections, Number Trivia ·
College, Journey, Score Match, Higher or Lower: each game three times, each word puzzle once, a classic and a newer game
every day, none two days running. `bonusKindOf` reads the list (a kind without levels: that day has no word puzzle).
Nothing says Bonus: a word puzzle's step is its name ("Crossword") with its own icon (`PUZZLE_ICON`: letters, sparkle,
swap, table, versus; `board.js` `stepIcon` reads `step.icon`), its header line names it ("CROSSWORD · 2 OF 6"), the Word
Wheel's extra finds are "Extra words", a read-only save of another kind says "Today's puzzle is played". Days 60 and 61
(played) keep four games and the puzzle last (1,000). Levels still come from `usesBefore`: nothing repeats for 215 days
(Journey first). The day's total, grades and share card follow `maxPts`; `countWord` says "four". The mixed days carry
release 1 (`relOf`: `MIX_FROM` sits beside `RERELEASED`), so a save or board entry made by a build from before (which built
another list for day 62 on, e.g. a phone on a slow network whose old service worker answered) never counts for them. The
share image names every row by its step (`sharecard.js`: the newer games and word puzzles had all drawn as "GRID 0 PTS").
A word puzzle locked in untouched reads "Not played". Gridword takes the keyboard when focus is on the run's bottom button
or an arrow that was clicked or tapped (it now sits mid-run; Chromium shows a clicked button as keyboard-focused once a
key is typed, so it tracks presses, not `:focus-visible`); one reached by Tab keeps its Enter. Verify
`node tools/puzzles/check-trivia-v6.cjs` (the lists of days 60-82, whole days 60, 61, 63, 64, 65 and 68 with totals and
results, every word puzzle; the release stamp, Gridword after a click on the bottom button, Not played, the share image's
rows) and the checks listed under the trivia pass below.

## Bonus: Word Wheel fixes, misses and double words (November 27, 2026)

Evan: "For the Wordscapes bonus game, the letters need to be centered on the bubbles. There should be a limited number of
attempts. Football themed words gain double points. After each word, the screen keeps moving to the top, fix that."
Everyone (`views/bonus.js` `wheelMount`, `css/views/trivia.css`). Centring: the global button reset gives buttons
`display: block; text-align: start` (letters sat 22 px left), so `.tv-wl` and the ⟲ are centred grids. Tries:
`WHEEL_MISSES` (5) wrong words end the wheel ("Out of tries") with the points found and the other words shown; a red dot
goes per miss ("Misses left", read out). Only a non-word is a miss: a real word that is neither a slot nor a bonus word
says "Not on this wheel" (the level's `ok` list; `TV.w5` only for a level without one); a repeat (found, bonus or the same wrong
word: `bad`), anything under 3 letters and a drag the system cancels (pointercancel) cost nothing. What became of a word
is said in the word display by the wheel, in place of the word, for about a second: gold "SHOTGUN +25 · DOUBLE", blue "Not
on this wheel" / "Already found" / "…: extra word!", red "Not a word · 4 left" (no pops: they landed on the misses row and
vanished under reduced motion; the line shrinks to fit 320 px). A letter's catch circle is smaller than the gap a straight
swipe to the letter after next passes its neighbour by (`letterAt`), so on a small wheel a swipe never picks up or takes
back the letter between; Finish asks "Sure?". The wheel is sized by the screen's height (`max(210px, 100svh - 330px)`), so at
320x568 the misses row, the display, the wheel and the buttons fit between the run's bars. Double: a level's `double` words
weigh 2, the rest 1 (`wheelWeight`, `wheelPts`: every word found is still 200); their slots wear a gold edge and a ×2 tag
and the subtitle names the rule on levels that have them. They are `trivia_v6.py` `WHEEL_DOUBLE`: a wheel's base when it
names a football thing (a position, play, formation, penalty, official or gear) and words whose first meaning is football
(KICK, SACK, SNAP, BLITZ, ZONE, CATCH...); no food, weather or fan words, nothing like END, RUN, HUT or TEE. `FOOTBALL_WORDS`
only picks the wheels' base words. Nov 27 2026's own wheel (level 0, TACKLES, played under v7) has no double words, one
rule for its whole board; levels 1-3 (CONTEST, PARADE, TICKET) spell no football word, so the first ×2 words come with
level 4, SHOTGUN (Dec 23 2026 in the mixed rotation). A save with words and no `w`, done or not, or a level without
its lists keeps flat points (`w: 1`) and shows no tags, so nothing drops; new saves carry `w: 2`. No jump: a found word
fills its slot in place; a bonus word, a miss and Shuffle patch only what changed; the board is rebuilt only on opening
and when the wheel ends (focus stays in the card, the result is announced, header and slots revealed). The jump never
showed in Chromium; the old full rebuild after every word is the likely cause on iPhones. DS.bonus gains `miss`, `bad`, `w`
(a wheel with only misses counts as started).
Data: `data/trivia-v8.json` (`daily.TRIVIA_URL`, the service worker's shell; v7 and v6 stay as deployed), made by
`trivia_v6.py --wheel` (the bank as it stands, wheel levels upgraded, nothing rebuilt; a full run writes v8 too, wheel
levels merged by base word): each level is [letters, targets, extras, base, ok, double]. `ok` comes from `real_words()`:
ENABLE (`tools/puzzles/enable1.txt`, the public-domain word-game list, plurals and verb forms in it), common web2 words it
lacks (zipf 3+), `WHEEL_MODERN` (email, blog, app...) and `WHEEL_DOUBLE`. Levels from 1 on (`WHEEL_PLAYED`) also gained
their base word and every `WHEEL_DOUBLE` word their letters spell as slots (HUDDLES, WIDEOUT, BLITZES, CLEATED had none);
their slots and extra words that are not words (ING, HUD, SAO, ERIC: fragments and names from v7) moved to `ok`, and a wheel
left with under 6 slots is topped up with common dictionary words. Level 0 keeps its slots and extra words. 80 of 125
wheels have double words. An upgraded level never changes on a rerun.
Verify `node tools/puzzles/check-trivia-v6.cjs` (day 61: centred letters, no doubles, the same wheel and scroll after a
drag, a bonus word, real words, a miss and Shuffle at 375x667, a repeated wrong word and a cancelled touch drag free; day
66 runs out of misses and reloads ended; day 81: a double word's points, tag and message, an old save flat and untagged
(finished too), reduced motion and 320x568 with a miss's message fitting; straight swipes LEAST, EAST, TAKE on the 238 px
wheel at 320x568; every v8 level sound: slots and extra words real words, 6+ slots, v7 unchanged) and the checks listed under the trivia
pass below.

## Bonus: Gridword, one football word (November 25, 2026)

Evan: "Add another bonus game mode like wordle but with football terms, only one word." Everyone. A fifth Bonus kind,
`gridword` (the app's own name and colours, not Wordle's), leads the rotation: `daily.BONUS_KINDS` = gridword, wheel,
scramble, cross, score (changed before any fresh day was played; day 60, Nov 26 2026, is the first Gridword). One
five-letter football word, six guesses, typed on the on-screen keyboard or a real one (`window` keydown while the screen
shows, never from a text field; the run's own keys are only the arrows). Each guess's letters flip to green (right spot),
gold (in the word elsewhere) or grey, repeated letters counted as the answer has them (`views/bonus.js` `gwMarks`); the
keyboard keeps each letter's best colour. A guess must be 5 letters and a word (`TV.w5`: 9,620 common words, plurals and
the answers); a refused guess shakes and costs nothing. 200/170/140/110/80/50 points by the guess it's solved on
(`GW_PTS`), 0 on a miss; the answer's football meaning shows at the end. DS.bonus {g, won, done, pts, line}. Words:
`tools/puzzles/gridword-words.json` (110 [ANSWER, meaning], BLITZ first; an adversarial review dropped generic words and
corrected meanings; a meaning never contains its answer), built into `data/trivia-v6.json` `bonus.gridword` by
`trivia_v6.py` (append-only as before). The bank was `data/trivia-v7.json` (`daily.TRIVIA_URL`; `data/trivia-v8.json` since Nov 27 2026, above; v7 and v6
stay as deployed for older builds: a file whose meaning changes gets a new name, since the service worker can answer from an older cache), and
`bonusKindOf` indexes the fixed `BONUS_KINDS` (a kind without levels gives no bonus, never a shifted rotation). Every bonus
save carries its `kind`; a save of another kind on the day shows read only. The real keyboard is taken only while the word
is under way, with no sheet open and the screen visible, and never from a focused button outside the board (Enter on the run's
Next still works; a key reached by Tab keeps its own Enter). A guess patches its row and recolours the keys in place (focus
stays), the board and keyboard are sized by the screen's height and revealed between the run's bars, keys about 27 px wide
at 320 (the typing bonuses' card bleeds into the gutter on phones), ruled-out keys 7.6:1. The bonus step counts any kind's
progress as started. Styles: `css/views/trivia.css` (Gridword). Verify `node tools/puzzles/check-trivia-v6.cjs` (marks with
repeated letters, refused guesses, colours, focus, a sheet on top, Enter on Next, 390x844 and 320x568 fits, key width, a
real-keyboard win, the meaning, another kind's save, the fixed rotation and the bank file (v8 now); all five kinds).

## Daily trivia: fresh levels, a Bonus puzzle, sharper games (November 25, 2026)

Evan: "Every time the trivia game has used the game where the user has to match the players with the team, all of the
correct answers have been on one side. Ensure they are mixed up and make another big pass on the trivia. Provide a bunch of
new levels and ensure that no game is repeated ... smooth transitions and feedback when clicking on stuff or moving the
needle ... text ... more flashy ... Include a new feature that allows players to do a bonus puzzle ... Wordscapes ... A
crossword puzzle. Unscrambling letters ... guessing the score of a game this season." Everyone. Causes: Team Connections'
fixed tile order (`[3,0,4,1,5,2]`) put each group down one column, and the v5 days cycled 4 hand-written sets and replayed
October's College/Mystery/Journey/Grid source days. Today's old-format Connections now deals a seeded order with neither
group in one column (`views/daily-challenges.js`).
From puzzle day `daily.FRESH_FROM` (60, local midnight Nov 26 2026) every day is "fresh" (`day.nv === 6`, still `v: 5`):
the same four-game rotation plus a 5th game, the Bonus (1,000 points; three games and the Bonus from Nov 28 2026, above). Levels come from `data/trivia-v6.json` (built by
`tools/puzzles/trivia_v6.py`, append-only: a rerun keeps every level in place and only adds; rerun it with later weeks'
ESPN scoreboards to add Score Match levels), loaded by `daily.ensure` with the puzzles (`daily.TV`). `freshDay(pnum)` gives
each game the next unused level (`usesBefore`): College/Mystery/Journey/Grid from puzzle days never played (not days 1-46,
not the sources days 47-59 borrowed, no repeated mystery or journey player: `TV.classic`), Higher or Lower `hl` (4 career
match-ups from the stars' career lines, retired players, sacks from 1982), Team Connections `cn` (3 groups of 3: drafted by
a franchise with relocated-name rules, college, first overall pick, first name; each player fits only his group), Number
Trivia `nq` (2 questions: career totals, draft picks on whole-round dials, hand-checked records), Bonus `bx` ({kind, n, d}:
`BONUS_KINDS` wheel, scramble, cross, score in turn). Nothing repeats for 214 days (Journey runs out first, then Score
Match at 219 unless more weeks are added); later they wrap. Pro Bowl counts in the data are unreliable and never used.
Screens (`views/trivia.js`, `views/bonus.js`, `css/views/trivia.css`; `challengeModule` hands fresh days to them, the run's
slug `bonus`): Higher or Lower (4 rounds, the hidden total counts up, glow, +50), Team Connections (9 tiles in a seeded
deal with no group in one row or column, Shuffle, Clear, 3 lives, "One away", groups drop into coloured bands; 0/70/140/
200), Number Trivia (a gradient dial moved in place while dragging, ticks with haptics, − + nudges and arrow keys, Lock in
sweeps the answer onto the dial; 100 a question by distance), Bonus: Word Wheel (drag across letters with a traced line, or
tap then ✓; every common word in the letters; bonus words), Unscramble (player/team/coach/player, tap tiles or type, 3
tries, Skip; 50 each), Crossword (criss-cross grid, tap squares or clues, on-screen keyboard, solved words lock green;
Finish reveals), Score Match (3 of this season's finals: put the 6 scores on their teams, Lock in). Progress per game in
`DS[stats|connections|numbers|bonus]` via `saveChallengeState`; board entries' `b` carries every fresh game's points.
Test Play previews the fresh days (`setTest`: today or day 60 on). The classic games' cards, names and right/wrong answers
get the same glass, condensed glowing names and pulse/shake (trivia.css, end). Icons in `board.js` `STEP_ICON`. Verify
`node tools/puzzles/check-trivia-v6.cjs` (optional `--shots=<dir>`: 200 days without a repeat, the deal, every game and bonus
kind played through, results, reload, Test Play), `check-rollout.cjs`, `PUZZLE_DAY=5 check-challenges.cjs` and the home and
case-flip checks.
## Scores: the conference chips swipe easily (November 25, 2026)

Evan, with the College screen: "It is currently hard to swipe across the conferences on the scores tab." Everyone.
`views/live-cfb.js` `draw` rebuilt the chip rail on every redraw, and a live week redraws every 30 s, which stopped a
swipe mid-way; now the rail is built once per set of chips (`data-key` on its wrapper) and a redraw only moves the
pressed chip. `css/views/live.css` `.lc-chips`: a 44 px strip (6 px above and below the chips), `touch-action: pan-x`
so a wandering swipe still moves the chips, no scroll snapping. `tools/live/check-scores-browser.cjs` asserts the
strip, the pan and that a redraw keeps the same rail where it was scrolled.

## Scores: the NCAA logo alone (November 25, 2026)

Evan, with the Scores tab on College: "Remove the college text underneath the logo in scores." Everyone. `views/live.js`
`MODES`: the College button shows only the NCAA logo, like NFL's (its `sub` is ''; the accessible label stays "College
scores"); League keeps its word. `tools/live/check-scores-browser.cjs` asserts it and now pins the browser's clock to the
fixtures' day (Nov 22 2026), so it no longer fails once the real week moves on.

## Media Room: every video on its own disc (November 24, 2026)

Evan: "Create a new disc on the Home Screen for the media room. This should include all the videos in the app from the happy
meal challenge to the weekly press conferences. Make this look like a Netflix or HBO app. You can leave the press conference
videos in the matchup tab, but get rid of the media archive section since this will be replacing it." Everyone. A Media Room
case is last on the Home shelf (`views/games.js` `GAMES` id `media`, LASTING like Keepfall: no board, no flip control, its
printed back the booklet's lineup, NEW until December 8, 2026, Watch in place of Start); cover, booklet and disc are drawn from
the videos' own posters by `tools/media/case-art.cjs` (`img/games/media-cover-v4.webp`, `media-{book,disc}-v1.webp`; a changed design
gets a new version; the cover's v2, Nov 25 2026, Evan: "Remove the now streaming and bottom text from the media room case":
no NOW STREAMING tag, tagline or TV-GG bar; 808 x 1040, what the case shows of it, so the whole wordmark shows; v3 the same
day, "Remove gridiron hub as well": the cover's title is MEDIA ROOM alone; the case's own GRIDIRON HUB band stays, as on every case; v4, "Make the play button
larger and semi transparent. Ensure the text size and position is adjusted so it looks natural": a 212 px frosted, see-through
button over the poster wall, the title a little smaller and anchored above the cover's foot). It opens `#/puzzles/media` (`views/media.js`, `chrome: 'none'`, `css/views/media.css`, dark whatever the theme): its
own bar (Back, the MEDIA ROOM wordmark, clear over the billboard and solid once scrolled) over All · Press Conferences · Happy
Meals (`gg-media-filter`); the billboard (newest presser, or the 1st pick's Happy Meal) with Play/Resume and Info; All has
Continue Watching, Press Conferences (newest first, the week 7 no-show among them), The Happy Meal Challenge (Top-10 style, the
draft pick in big numerals, in draft order) and the 2026 Draft Order card (the season's week-by-week poster row was
removed Nov 25 2026, Evan: "Remove the 2026 week by week section"); the other filters list every
episode. A poster opens its title page (a dark sheet): the app's own player (play/pause, 10 s back/on, slider, time, full
screen; YouTube's for a presser with only a link), Play/Resume/Start over, the story, Starring, From the Press (the questions,
read only) or The Times, and More Episodes (tap plays). Where each video got to is kept per profile on the phone
(`core/media.js` `gg-media-watch:<member id | visitor>`, never posted); closing, hiding or leaving stops the video. League ›
Media is gone (`league-media.js` removed, its `mealsOf`/`draftOf` now in `core/media.js`; `#/league/media` redirects to the
Media Room); the Press Room and Matchup's Press tab keep the pressers. Pick numerals size to their digits (Nov 25 2026, Evan:
"10 and 11 happy meals are hidden and look like 1": `.mr-top-n` is as wide as its text, two digits smaller, the poster over
at most the last digit's edge; the browser check measures it). The shared Jackson & Jacob video carries both its picks (Nov 25
2026, Evan: "Jackson and Jacob (the last video) got 11&12"): "11&12" on its numeral, "11 & 12." in the episode lists. Verify `node tools/media/check-media-room.cjs` (optional
`--shots=<dir>`), the Media kit check, `tools/press/check-no-questions.cjs`, `tools/nav/check-swipe-back.cjs` and the home and
case-flip checks.

## Return Man: much harder (November 24, 2026)

Evan: "Increase the difficulty for the return man game. This should be much more difficult. Create new obstacles and make
power ups less frequent. Also there should be a quick pop up on the screen when a power up is collected of what it is,
except the Jetpack... Make the scooter and hover board animated... falling into a pothole should be an automatic fail and
add an animation specifically for this where the return man falls down the pit. Make the pot holes more visible... Include
new barriers to slide under and more objects to jump over. Search through the current assets we have and insert them."
Everyone (the shared enhanced course; the legacy hard/regular fixtures are unchanged). `core/return.js`: `ENH_GAP` (beats
from .95 s closing to .3 s by 450 yds, more and wider vehicle sets) and `addRowEnhanced` (fuller rows, about half of them
all three lanes; potholes from 55 yds, never in all three lanes) with three new row types in `OBST`/`NEW_OBST`: `pile`
(jump, clear .62), `gate` (boom gate, slide) and `beam` (low beam, slide), named per place (`PILES`, `BEAMS`). Power-ups
come every 380-640 yds (was 180-360), the first at 220; the jetpack is still every third. A pothole run into on the ground
(`pitFatal`) is `pitfall`, `run.why = 'pit'`: the end of the return whatever he has on (painkillers, salts, a ride); a
jump, the jetpack or its landing carries him over. Art: `return-models.js` `obstacle` builds piles and beams from each
place's existing scenery models (barrels and crates, hay, boulders, trash cans and a chair, a sandcastle and chest, fuel
barrels; stacks with a plank and more on top), `return-3dworld.js` `obstacleOf` the boom gate, the stadium's trunks and
hanging tackling dummies and every fallback, `return-world.js` the canvas versions. Potholes: a hazard-striped ring, a
darker pit, a pulsing orange glow and a flashing lamp on the cone (3D and canvas). `views/return.js`: `pitOf`/`PIT`, he
teeters with his arms up and drops out of sight, the camera leaning in, the end card after 1.5 s; `powerPop` pops each
power-up's name and line for 1.4 s (none for the jetpack; this supersedes the Nov 8 "no text popup" rule). Rides
(`return-3d.js` `rideMotion`, `return-rides.js` `animateRide`/`drawRide`): a kick-push on the scooter with the bars
steering, the hoverboard bobbing and rocking under a surf stance with his arms balancing; reduced motion stays still.
Help text says potholes end the run. Verify the kit check "the shared course is much harder…" (`check-stumbles.cjs`),
`check-rides.cjs`, `check-intro.cjs` (pop-ups), `check-motion.cjs`, `check-performance.cjs`, `check-environments.cjs`
and the other tools/return checks (`check-powerups.cjs` fails the same without this change).

## Matchup of the Week: every game shows (November 24, 2026)

Evan: "Show all matchup of the week options to vote on without a 'show more' button." Everyone. `views/rivals.js`
`motwHTML`/`mcRow` list every game of the week in the vote card (no `SHOWN` cut-off, no `is-more` rows, no Show all /
Show fewer button, `toggleMore` and `keepRow` gone); the foot keeps the share button. Past Matchups of the Week keep
their own Show all. Verify `node tools/matchup/check-tabs.cjs` and the Matchup kit checks.

## Happy Meal times set the draft order (November 24, 2026)

Evan, with his note "Happy Meal Times/Draft Order" (Aug 23 2026): "The videos in the media of league members eating happy
meals was how we determined the draft order. Here are the times." Everyone. `data/media.json` `draft` ({year, times:
[{who, pick, raw, adj: [[seconds, why]], time, note?}]}) holds each manager's video time, penalties (+) and credits (-)
and the time that counted; `pick` is the 2026 draft's first-round pick, which matches the times and breaks the Dresden-Ben
tie at 3:03 (Dresden 7, Ben 8). Evan's own note lists a 3 s unwrapping credit but the same 2:48, so his row keeps 2:48
with that note. The Media Room (`core/media.js` `draftOf`, `views/media.js` `draftHTML`; League › Media until Nov 24 2026)
shows a "2026 Draft Order" card (pick, manager, raw time and adjustments, time; your row highlighted) and the Happy Meals in
draft order, each with "Nth pick · time" (the shared Jackson & Jacob video "Picks 11 & 12").
The Media kit check validates every manager once, picks 1..n, raw + adjustments = time and fastest first.

## Swipe back on pushed screens (November 24, 2026)

Evan, with the NO @ CHI game page: "On a screen where the user can tap the back button, they should also be able to
swipe over to go back to the previous page. Right now, swiping will bring them back to the home page." Everyone, every
touch phone. `js/app.js` `enableSwipeBack` started only within 20 px of the left edge, where iOS's own back swipe lives in
the home-screen app (since iOS 12.2), so one edge swipe went back twice (game page, past Scores, to Daily Games). Now a
swipe right from anywhere on a pushed screen except that edge (`SWIPE_EDGE`, 24 px, left to the system's one-step back)
pops one screen; never from `NO_SWIPE` controls or anything that scrolls or swipes sideways (`ownsSideways`), and not
on Keepfall, Rivals or the games' own pages (`NO_SWIPE_BACK`: Return Man, Kick It, the Drill, 17-0; Daily Puzzles' page
swipes back). Tab roots keep the tab swipe. Enabled for `(pointer: coarse)` as well as the iOS home-screen app.
Verify `node tools/nav/check-swipe-back.cjs` and the home transition checks.

## Grid: edge rushers count as DL (November 23, 2026)

Evan, with a screenshot of Micah Parsons marked wrong for Cowboys × Played DL: "This seems incorrect." Everyone. The
puzzle file gives each player one position, so 3-4 outside linebackers and hybrid edges were LB only. `core/daily.js`
`posFits` (used by `critOk`/`critFn`) also lets a linebacker fit "Played DL" when his career line in `PZ.N` shows an
edge rusher's pass rush: `EDGE_SACKS` (5) sacks a 17-game season and `EDGE_MIN` (20) in all (35 players: Parsons, T.J.
Watt, Von Miller, Lawrence Taylor...); he still fits LB. Off-ball linebackers stay LB only (Ray Lewis, Urlacher,
Wagner). Players without `PZ.N` stats are unchanged. The existing `regradeGrids` re-judges wrong squares of the last
two weeks on each phone, so Evan's Nov 23 Parsons square turns right and his posted entry gains the points. The kit
check "Grid: edge-rushing linebackers fit Played DL…" covers it.

## The Lay: every week keeps its slip (November 23, 2026)

Evan: "Ensure the lay shows up on the 'every slip' section after each week." Everyone. `views/lay.js` loaded the app's
legs (and ESPN tracking) only for the live week and the one before, so a week not yet in `data/lay.json` dropped off
Every slip two weeks on (weeks 9 and 10 did). Now `wantWeeks` adds every earlier week of the season that the file
doesn't have a leg in every slot of (`for || by`, `legs` slots), `ensureWatched` (from `fill`, once the file loads)
subscribes to their legs (`core/lay.js`) and tracks them (`core/laytrack.js`), and `buildWeeks` gives each such week
its slip. Legs are graded provisionally from ESPN's box scores until the file has results (the file still wins); a
graded leg shows the tracker's words (with the score for spreads and totals) where a file leg shows its `stat`. A leg
the tracker can't settle (no line, a player who never played) stays open for the league. Weeks the file covers in full
fetch nothing extra. Verify `node tools/lay/check-every-slip.cjs` (fixtures in `tools/lay/fixtures`: ESPN's 2026
weeks 9 and 10, trimmed).

## Scores: College and game pages (November 22, 2026)

Evan: "Make the scores tab include college football. This tab should be similar to the information you can find using other
popular sports apps like The Score, yahoo sports, nfl. Users should be able to click on a live game and get taken to a more in
depth view with box scores, latest plays, scoring plays, etc." Everyone. The Scores switch is NFL · College · League
(`views/live.js`, remembered in `gg-live-mode`). College (`views/live-cfb.js`) is every FBS game of the week from
`core/nfl.js` `cfbAll` (ESPN's college scoreboard with `groups=80&limit=300`, memory-only finished weeks; the Top 25
pick'em feed `cfb` is unchanged; teams now carry `conf`): a week stepper, chips Top 25 (default) · All FBS · each
conference playing (`core/espn-game.js` `CONFERENCES`, remembered in `gg-cfb-scores-filter`), games on now first, then
each day's slate with ranks, records, kickoff/TV/line or the final. Any NFL box/mini or college row opens
`#/live/game/<nfl|cfb>/<id>` (`views/game.js`, pushed on the Scores tab; `css/views/game.css`): scoreboard, score by
quarter, where the ball is (the scoreboard's situation when the feed has the game, else the summary's last play), last
play, win probability bar and chart; tabs Summary (scoring plays by quarter, leaders, key team stats, game info) · Box
score (each team's player tables, every team stat) · Plays (every drive, newest first, the one on now open; hand-opened
or closed drives stay put) · Fantasy (NFL only: PPR points with each player's league manager, `core/gameday.js`). Before
kickoff: matchup predictor, line, season leaders and season stats, no tabs. `core/espn-game.js` `parseSummary`/`watchGame`
read ESPN's summary (every 20 s live, at kickoff before, a minute at a time for 10 minutes after the final, never while
hidden). The NFL box no longer filters League's top performers (the game page's Fantasy tab has them). College postseason
(bowls, the CFP) is not in the College screen yet. Verify `node tools/live/check-scores-browser.cjs` (fixtures in
`tools/live/fixtures`: real ESPN payloads, Nov 22 2026) and `node tools/matchup/check-live-browser.cjs`.

## Press Room questions retired (November 18, 2026)

Evan: "Remove the option to add questions in the app. We are no longer doing questions for the press conferences."
Everyone. The Press Room (and Matchup's Press tab) has no Add a question (Evan's sheet), no "Ask {loser}" section and
no question sheets; `core/press.js` no longer has `saveQuestion`/`removeQuestion`/`sendQuestion`/`unsendQuestion`,
`canAddQuestions`, `canSend` or `sendClosed`, so nothing writes `prq`/`prs`. Questions already asked stay as history:
the seed's and the ones on board docs still show, read only, under their presser's "Questions from the press" (no
section when a week has none) and count in the archive. Questions sent for a week still waiting on its presser show
nowhere. The post prompt for a missing presser is unchanged. This supersedes the two question sections below.
Verify `node tools/press/check-no-questions.cjs` (kit checks, Evan/Mason/loser/visitor, phone and tablet, Matchup's
Press pane) and `node tools/matchup/check-tabs.cjs`.

## Featured trivia lineup (November 12, 2026)

Evan removed the Build his career / Career Timeline mode and requested only 3–4 featured games per daily.
The v5 rollout now uses four games per day, worth 800 points total, in a seven-day rotation across College,
Mystery, Journey, Grid, Higher or Lower, Team Connections and Number Trivia. November 13 specifically features
College, Higher or Lower, Team Connections and the circular Number Trivia game. Career Timeline is removed
from selectable challenges and routes as well as the scheduled lineup; Plays and Silhouettes remain excluded.
Test Mode previews the same four-game days, advancing the lineup when starting a fresh test day. The run,
results, board summaries and score maximum follow the selected games. This supersedes the eight-game daily below.
Verify `check-challenges.cjs` with `PUZZLE_DAY=5` and `check-rollout.cjs`, including 30 future lineups, tomorrow's
Number Trivia selection, complete four-game play, scoring, persistence and non-owner rollout boundaries.

## November 13 trivia rollout and Number Trivia (November 12, 2026)

Evan requested all recent trivia/UI changes and the new game modes for tomorrow's trivia. From local midnight
November 13 (puzzle day 47), everyone gets a v5 eight-game daily: College, Mystery, Journey, Grid, Higher or Lower,
Career Timeline, Team Connections, and Number Trivia. Plays and Silhouettes are excluded. `daily.dayFor` creates
stable, cached v5 days from the existing short-form data, keeping the source file and all days before 47 intact.
The named puzzle buttons and Play today UI are shared on v5 days. New modes run inline with normal progress,
results and leaderboard posting. Daily saves/board entries carry v5; new-mode point breakdowns are in `b`.
Each game is worth 200 points (1,600 total), with historical scoring preserved. Old-format entries do not count
for new-format days. Owner Test Mode previews the same full day immediately and never posts.

Number Trivia uses a pointer/touch/keyboard circular dial with a question-specific range: e.g. 0–5,000 yards or
0–10 championships. Arrows adjust one, PageUp/Down adjusts 5%, Home/End selects bounds. Guess points are
round(200 × max(0, 1 − absolute error / range)); reveal shows guess, correct answer, distance and points. The
question data and dial geometry are in `views/number-trivia.js`; records use completed seasons/careers. A locked
answer cannot be changed. Test Mode supports fresh days; real daily progress resumes after reload.
Verify `check-challenges.cjs` with `PUZZLE_DAY=5`, `check-rollout.cjs` (Nov 12/13 boundary, non-owner complete run,
5,000 vs 10 scales, dial controls, scoring, v5 board entries, reload persistence) and home-browser checks.

## Full test day (November 12, 2026)

Evan clarified that Test Mode must include a full day's games to test the complete UI flow. Its primary action
now starts/continues a seven-puzzle test day: College, Mystery, Journey, Grid, Higher or Lower, Career Timeline,
and Team Connections. All seven use the existing run navigation, numbered progress, next/previous controls,
and shared results screen (1,400 possible test points). The three new modes reuse their challenge UI inline,
store state in the test save, and preserve it when moving between puzzles. A fresh test day resets all seven
and advances sample content. Results explicitly identify the test day and never post; actual daily saves,
ranked scoring, streaks and the owner scope are preserved. Plays and Silhouettes remain excluded.
This supersedes the standalone sample-picker flow below. Verify the full seven-game run through results,
back-navigation persistence, fresh day reset and real-save restoration in `tools/puzzles/check-challenges.cjs`,
including `PUZZLE_DAY=5`, plus the home-browser checks.

## Test Mode sample playground (November 12, 2026)

Evan clarified that Test Mode should provide samples of every supported daily puzzle and new mode to evaluate
UI changes. Opening the Daily Puzzles case in Test Mode now lands on a sample picker. College, Mystery,
Journey and Grid are always available, assembled from existing short-format puzzle data regardless of today's
rotation. Each picker button resets that sample; Load new samples advances the sample content and resets the
sandbox. Higher or Lower, Career Timeline and Team Connections appear alongside them, open fresh, and provide
Replay sample and Next sample buttons in their sheets. Plays and Silhouettes remain excluded. All sample progress
stays separate from real daily results; leaving Test Mode restores the real day's data and scoring tables.
Verify `tools/puzzles/check-challenges.cjs` on today and `PUZZLE_DAY=5`, including every sample route, content
advancement, replay, restoration and profile boundaries, and the home-browser regression.

## Daily Puzzles Test Play updates (November 12, 2026)

Evan requested the puzzle updates in his Test Play mode. Daily Test Play excludes Plays and Silhouettes from
its playable steps and navigation; remaining steps keep their normal points and the displayed maximum follows
the smaller set. The real day entry, ranked rotation, stored results and historical scoring stay unchanged.
`daily.setTest` creates a private day copy and restores the real day on exit; only the owner can start it and
profile changes end it. The three new daily challenges use temporary in-memory progress during Test Play,
reset on each fresh test run, leaving their real daily completions untouched. The landing page refreshes its
steps, points and challenge status when test mode starts, resets or ends. Verify `check-challenges.cjs` on today
and `PUZZLE_DAY=5` (a day containing both removed types), plus the home-browser regression.

## Daily Puzzles challenge preview (November 12, 2026)

Evan requested stat comparisons, career timelines and team connections, plus a simpler puzzle UI.
Under AGENTS.md's non-Rivals owner pilot rule, `views/daily-challenges.js` opens three daily bonus puzzles on
Evan's Daily Puzzles page. Historical season comparisons, ordering four career stops, and grouping two draft
franchises rotate through four curated sets by local date. Completion and partial timeline/group progress save
in `gg-daily-challenges-v1:<profile>:<date>` on this device. These are explicitly separate from league scoring;
existing daily results, streaks, coins and cloud records are unchanged. A profile/date change prevents stale actions;
profile changes close sheets and failed storage writes do not advance progress. Other profiles retain their page.
Evan's main puzzle icons become named Play/Complete rows and the primary action says Play today. New challenge
sheets support keyboard buttons and visible feedback. Verify `tools/puzzles/check-challenges.cjs` with local
Firebase disabled and external requests blocked; run the home-browser regression check before publishing.

## Daily Puzzles leads the shelf (November 11, 2026)

Evan: "Make the daily puzzles the first option when launching the app." Everyone gets it. Daily Puzzles is first in
`views/games.js` `GAMES`, with Gridiron Rivals second (still NEW on its band until December 1, 2026). On launch the shelf
opens on the first case, Daily Puzzles, whether or not today's puzzles are done; only a position saved this visit
(`gg-shelf` in sessionStorage) overrides it. This supersedes the Rivals launch's "first in GAMES" below. Verify
`check-launch-reset.cjs`, `check-preview.cjs`, `check-start-browser.cjs` (kit checks), `check-case-flip.cjs` and home checks.

## Rivals marketplace (November 10, 2026)

The Packs destination has top tabs for Packs and Marketplace (`views/dynasty-market.js`), as Evan requested later
on November 10. The bottom Packs item stays selected in both views. The top tabs remain visible above either pane,
support keyboard arrows/Home/End, and hide in other destinations. Menu/card-details shortcuts open this same
Marketplace subtab; the standalone Home marketplace button is removed. Everyone who can play Rivals
can buy specific collectible cards or sell owned copies to fixed game-market offers; these are not peer listings.
Search, rarity, overall/price sorting and pagination use canonical players and collectible legacy supports only.
`core/dynasty.js` `marketQuote` prices Epic players at 12,000–16,000, Legendary at 60,000–90,000 and Mythic at
450,000–750,000 coins by OVR (Common 600; supports use their rarity's base). Evan capped the most expensive
card at 750,000: Mythic ratings 96/97/98/99 cost 450,000/550,000/650,000/750,000. Market sell offers are Common 40,
Epic 300–400, Legendary 900–1,275 and Mythic 3,000–4,500 (raised at Evan’s request later the same day); all quick-sell paths pay 70%, rounded down. Specific-card
purchase prices carry a large premium over sell offers to keep random-pack resale from becoming a coin farm.
Seeded pack-resale samples remain below pack purchase prices after the increase; market offers follow rarity and OVR.
`buyCard`/`sellCard` use existing profile wallet and dy2 inventory/save sync, reject stale saves, and preserve the
99-copy cap and Jayton's unlimited coins. `sellableCount` protects the maximum copies required by every saved
legacy/table/Pocket deck, including development bases. No progress reset or live battle/schema/rules changes.
Sheets show buy/market/quick quotes, confirm a single transaction and close on profile changes. Card details and
bulk quick sell retain their shortcuts, with selected-profile guards. Verify `check-market.cjs` (optional
`--shots=<directory>`), start-browser, scope, access, preview, deck-shelf and Pocket integration in tools/dynasty.

## Rivals unlimited packs removed (November 10, 2026)

Evan: "Remove the unlimited packs for everyone." `features.packsUnlimited()` is false for every profile (`PACKS_UNLIMITED`
is empty), so Evan and Ryan S, who had them since Oct 29 2026, now open only packs they hold, buy, claim daily or earn,
like everyone else; packs already held stay. Headers show the held-pack count instead of ∞ MAX. Jayton's unlimited
coins (`coinsUnlimited`) were not part of this ask and remain. `D.open`'s `free` option stays for the kit checks only.
Verify preview, access, launch-reset, Pocket integration, pack-preview, rollout and start-browser checks.

## Gridiron Rivals launch: everyone plays, preview progress reset (November 10, 2026)

Evan: "Make the gridiron rivals game mode available to everyone and reset the progress that Jayton, Ryan, and I have
made so far. Make the gridiron rivals case the front option when loading the game with a new or just released tag on
the top of the game." `features.dynastyOpen()` / `rivalsUpdated()` now open Rivals, with every completed Rivals update,
to every league member, app user and named guest (any profile with a save key, as Keepfall's `mayPlay`); a phone that
hasn't said who it is waits for "Who are you?". `dynastyKey()` accepts any member/app-user/guest key, so everyone's
Dynasty shows as an opponent. `DYNASTY` remains only as the record of the four-profile preview. Live battles
(`core/rivals-live.js` `liveKeys()`) list every member and app user; guests play Solo. The owner/admin tools and Jayton's
unlimited coins are unchanged (the unlimited packs were removed later the same day, above).
Reset: saves moved from `dy1` to `dy2` (`D.FIELD`; `D.PREVIEW_FIELD` names the old one), locally `gg-dy2-<key>` and the
Solo record `gg-dys2-<key>`. Every preview save (Evan, Jayton, Ryan S and Ryan Y) is left untouched as an archive in its
board doc's `dy1` and the phone's `gg-dy1-`/`gg-dys-` keys, which nothing reads; old cached clients write only `dy1`. Everyone
starts a fresh save (Starter Pack, welcome packs, first-play tutorial, Solo ladder from game 1, coins earned from today).
Friend matches (`dyb`, still paused), music/effects settings and pack-preview rotation are not progress and are kept.
The shelf: Gridiron Rivals was first in `views/games.js` `GAMES` (Daily Puzzles leads since Nov 11 2026, above), and its
`fresh: '2026-12-01'` puts a red NEW tag at the left of its GRIDIRON HUB band (front, printed back and up close; "(new)" in
its label) until December 1, 2026 (`isFresh`). Verify `tools/dynasty/check-launch-reset.cjs` (optional `--shots`),
`check-preview.cjs`, `check-access.cjs`, `check-rollout.cjs`, Pocket integration and the start/live/tutorial/ladder,
deck-shelf, home and case-flip checks. This supersedes the four-profile limits in the Rivals sections below and in AGENTS.md.

## Rivals battle flow (November 10, 2026)

The four `features.rivalsUpdated()` profiles get v7 battle-start, opening placement,
Bench placement, substitution/promotion, knockout, point and match-result scenes.
`dynasty-pocket-battle.js` retains a separate visual snapshot: attack HP changes after
its scene, defeated slots remain through their knockout, and score dots update after
points fly to the rail. The rules engine, recorded moves, rewards and legacy matches
remain unchanged. Slot UIDs distinguish duplicate athletes; opponent hidden cards stay
private. Skip, reduced motion, visibility/profile changes and existing CPU pacing apply.
After a new Solo victory, a compact prompt offers Next level or Leave battles; game 30
shows Ladder complete without an invalid next level. Tutorial and live wins do not get
this Solo prompt. Backgrounded result scenes reconcile on return.
Verify `check-pocket-battle-flow.cjs` (optional `--shots`), Pocket presentation/browser,
rules/integration, CPU pacing, tutorial/browser (also `--phone`), legacy table,
title-screen, rollout, preview/access and stylesheet scope in `tools/dynasty`.

## Recap newspaper covers (November 11, 2026)

On Evan's existing owner profile only (`data.isOwner()`, current AGENTS.md scope), the Matchup Recap tab
shows each week's Wrap as a compact newspaper front page: The Gridiron masthead, edition/week/year,
bold headline and tiny decorative print columns. Evan's follow-up asked for two covers visible together;
the cover's supporting stories and scores now live only in the full recap. The whole cover is a keyboard-accessible
link to the existing full Wrap; season selection, ordering, scores and recap text are unchanged.
`views/rivals.js` `recapFrontPage()` and `.rv-paper` in `css/views/rivals.css` own the presentation.
Profile changes replace covers with the existing cards immediately. Other profiles retain the existing
recap cards. Verify `node tools/matchup/check-tabs.cjs --shots=output/recap-front-page` for phone/tablet
layouts, profile changes, keyboard opening, complete recap text, season browsing and tab navigation.

## Matchup tab header tabs (November 11, 2026)

Evan, with a screenshot of the Scores tab's NFL · League buttons: "Use the header tabs design for the matchup section.
There should be a tab for matchup of the week, press conferences, and a recap section for each week." Everyone gets it.
`views/rivals.js` puts three of Pick'em's scoreboard buttons (`.pk-lg`, shared in `css/views/pickem.css`; glyph over a
pixel word) under the Matchup title: MOTW (the vote, past Matchups of the Week and head to head, as before), Press (the
whole Press Room embedded through `views/press.js` `embed()`: featured presser, questions, Ask the loser, archive, How to
post and a Post button; its live list and players run only while the tab shows; an archive row features in place and
stays on #/matchup) and Recap (every week's Wrap of a season newest first: label, headline, dek, three recap items,
faces, Read the Wrap; season chips when several seasons have games). The old Press Room card and Last week card are
gone from MOTW. The tab is remembered per phone (`gg-matchup-mode`); arrow keys/Home/End move between tabs; the compact
bar names the Press and Recap tabs and keeps the rivalry's share for MOTW. Links: `#/matchup?s=press` opens Press,
`?s=wrap|last|recap` Recap, the rest MOTW. `#/press` still opens the standalone Press Room. Verify
`node tools/matchup/check-tabs.cjs` (optional `--shots=<dir>`), the press checks and `check-live-browser.cjs`.

## Press Room: the app's own video player (November 12, 2026)

Evan, with a screenshot of Drive's player: "There's too much on the screen when the video plays. Add a pause and play
button with a slider that moves throughout the video." Drive's embedded player can't be restyled, so the pressers now
live in the app: `video/press/<week>-<who>-v1.mp4` (made from the Drive originals with ffmpeg: H.264 high, 540 px wide
upright, 960 px for the one landscape video, CRF 27 capped at 1.1 Mbps, AAC 96k, `+faststart`; 88 MB for weeks 2–8)
with a same-named `.jpg` poster (a frame at 3 s). A seeded presser's `file` (`core/press.js` `FILE_RE`, seed only) wins
over `drive` and `vid`, which stay as the record. `views/press.js` `playFile` builds a plain `<video playsinline>` with one
bar: a round play/pause button and a range slider whose fill follows the playhead (rAF while playing) and seeks when
dragged. The bar fades 2.6 s into playback and stays while paused; tapping the picture plays/pauses and brings it back.
No fullscreen, speed, captions or "Open in…" link (`openOf` is null for files); a load error says so with Drive's link.
The service worker leaves `.mp4` alone, so GitHub Pages serves byte ranges for seeking. A new video: download the Drive
file, encode it the same way, add the poster and the seed's `file`; a changed video gets a new version number.
The kit check "Press Room: Drive first…" covers `file`; the seed-file check validates it.
League › Media's Happy Meals use the same player (Nov 12 2026, Evan: "apply this to the videos in the media archive in
the league tab and find out why mitch's video isn't playing"): each `data/media.json` entry's `file`
(`video/media/hm-<who>-v1.mp4` + `.jpg`, same encode, never upscaled, so the 124–320 px phone clips stay small; 155 MB for
all 11) goes through `core/media.js` `mealsOf` and, since Nov 24 2026, the Media Room's own player; `FILE_RE` allows video/press/ and
video/media/. Mitch's (IMG_1894) and Jayton's (IMG_7211) Happy Meals were shared with Evan alone, so Drive asked everyone
else to sign in; with his OK both are now "anyone with the link can view" like the rest. The Media kit check requires a
valid `file` on every entry.
Name tags (Nov 12 2026, Evan: "Just put the persons name above their happy meal video. Use the same tags that are everywhere
else in the app"): `clipHTML`'s `tag` (the entry's manager ids) puts the presser cards' manager tag (`.c-press-mgr`: the
colored initials avatar, your own ringed, then the name; two avatars stacked and "Jackson & Jacob" for the shared one) above
the video in place of the "X's Happy Meal" title. The Happy Meals are a grid (`.md-grid` in `hall.css`: two columns, three
from 600 px, cells bottom-aligned so wrapped names don't stagger the videos); a playing one takes the whole row. (Retired with
League › Media on Nov 24 2026: `clipHTML` and `.md-*` are gone; the Media Room, top of this file, shows the Happy Meals.)

## Press Room: ask the manager (November 11, 2026)

Retired November 18, 2026 (above): the Ask section and sending are gone; this describes the history.

Evan: "Add a section in the press conference where league members can submit questions to the manager." Everyone sees
it. `views/press.js` `askHTML` adds "Ask {loser}" under the missing-presser prompt for the latest finished week whose
Matchup of the Week loser hasn't faced the media (`missingWeek` plus the prompt's loser lookup; never a tie, an unknown
loser or a no-show week). Any league member (`data.me()`, `press.canSend()`) except the loser sends up to
`SQ_PER_WEEK` (3) questions from `openAsk`'s sheet and taps his own to change or delete them; the loser sees "the
league's questions for your week N press conference" with no Ask; app users, guests and unselected phones read them.
A profile change closes the sheet without sending. Each question rides on its asker's own board doc as `prs`
(`{at, w: {weekKey: [{id, q, t}]}}`, `core/press.js` `sendQuestion`/`unsendQuestion`; the asker is the doc's member by
`daily.boardKey`, freshest copy per member: `sentOnBoard`), so no Firestore rules change; dev hosts keep them in
`gg-dev-press-sent`. `questionsFor` lists them after the seeded and Evan-added ones, so once the presser is posted
they show under its "Questions from the press" and count in the archive; posting closes the week (`sendClosed`: no
new, changed or deleted questions). `press.__dev.loser(key, r)` fakes a week's loser for the checks. The kit check
"Press Room: questions members send the manager…" covers it; verify `node tools/press/check-ask.cjs` and
`check-questions.cjs`.

## Press Room no-show slots (November 10, 2026)

Evan, with a screenshot of the archive: "Add an empty slot for Corbin's no show." `data/pressers.json` `noShows`
(`[{key, who}]`, parsed by `core/press.js` `seedNoShows`, read through `noShows(byKey)`) lists Matchup of the Week losers
who never faced the media; Corbin, 2026 week 7 (lost 114.28–124.42 to Dresden, the week's MOTW vote). `views/press.js`
`archHTML` slots each into its season by week as a non-interactive row (`noShowHTML`): a dashed vacant thumbnail with a
struck-through mic and NO SHOW, a greyed avatar, "Lost … · Did not attend"; the season header counts it apart
("6 press conferences · 1 no-show"). Everyone sees it. The slot disappears once that week has a presser (seeded or
posted). The seed-file kit check validates `noShows` (fields, a real loss that week, one per week).

## Press Room vacancy (November 9, 2026)

Evan reported two vacant weeks and Corbin missing his presser. On Evan's profile only (`data.isOwner()`),
`views/press.js` `vacancyHTML()` adds a dusty empty podium, cobwebs and a Corbin no-show notice above the
archive and in Matchup's Press Room preview. Existing videos, posting and questions remain available.
The dated notice clears after any presser posted since the report or one for 2026 week 7 or later (seeded or posted;
Jayton's week 8 presser, seeded Nov 10 2026, retires it);
it stays hidden during loading/errors and updates on profile changes. No saves or database rules change.
Verified phone/tablet layouts, profile switches, posting retirement and `tools/press/check-questions.cjs`.

## Rivals battles play the jukebox (November 10, 2026)

Evan: "Drop the in-game music and continue playing jukebox songs during the battles" (the Rivals group). The battle
playlist (`BATTLE_SONGS`, `BATTLE`, `selectBattleTrack`, the Battle themes section and its 24 `audio/rivals` files) is
gone. Menus and battles share one jukebox shuffle in `core/dynasty-music.js`: entering or leaving a battle carries on
with the song playing, same file and place, with no pause, fade or new download. A song's end, Skip, Shuffle and the
rotation work the same in a battle as in the menus; a song picked in a battle stays on afterwards. The router hides
one view a moment before the next shows, so for `HANDOFF_MS` (1.5 s) after the last visible view hides the song counts
as still shown (`handOff()`); leaving Rivals, hiding the app or a profile change still stop it. Coming back to Rivals
still fades the song up. `attachMusic()`/`attach()` no longer take a 'battle' kind. Old settings' battle-theme IDs in
`excluded` are ignored. Saves, levels, effects and the never-twice shuffle are unchanged. `check-music.cjs` and
`check-jukebox.cjs` cover it (all four profiles). This supersedes the battle-playlist notes below.

## Rivals jukebox (November 9, 2026)

The four Rivals profiles get the sports-game jukebox in Menu / Battle options → Settings: blue-and-gold
song rows, independent inclusion checkboxes, tap-to-play, now playing, All/None and Skip. A tapped excluded
song joins the rotation and starts playing; toggling another song never plays that row. Disabling the current
song advances to an enabled one. Empty playlists stay silent, one menu song loops, and small playlists avoid
immediate repeats even when their possible shuffle orders have been exhausted. (Nov 10 2026: battles
play this same jukebox; the Battle themes section is gone.)
The optional `excluded` ID list lives in the existing `gg-rivals-music:<profileKey>:v1` settings. Old settings
enable all songs and retain mute/volume. Cross-tab changes reconcile inclusion; profile changes stop playback
and close the sheet. Game saves, audio gain, effects and on-demand music caching remain unchanged.
Scrolling the song list (Nov 10 2026, Evan: "When I try to scroll on the jukebox, it moves the whole screen"): `ui.js`
`openSheet` lets a scrolled list inside a sheet body keep its swipes; only at that list's top does a downward swipe drag
the sheet. Every sheet with an inner scroller gets this.
Verify `check-jukebox.cjs`, `check-music.cjs`, `check-music-cache.cjs --browser`, `check-sfx.cjs`, title-screen,
rollout, preview/access and stylesheet-scope checks in `tools/dynasty`.

## Case scoreboard controls (November 9, 2026)

Keep the shelf cases large. A sibling button sits underneath each case for Evan, using the shelf's
existing bottom space: Scoreboard flips to the board and Front cover flips back. Remove the
new-puzzles/game countdown beneath his cases; the flip control is the only normal footer content. Hide the scoreboard
and its control until someone has played (a board entry or this profile's completed game).
The button hangs 36px under the case, so `games.js` `room()` reserves `CASE_CONTROL_ROOM` (22px) under the shelf
whenever his cases have it (Nov 9 2026, Evan: "The button to flip the case is behind the lay logo", on a 430 x 932
iPhone home-screen app); `check-case-flip.cjs` also covers 430 x 932 and 393 x 852 with the notch and home-bar insets.
The button is a small translucent pill with a larger touch target, leaving the cover visible.
Keepfall retains its printed back with a Back cover button. November 9 follow-up: remove
the Scoreboard control from Gridiron Rivals. Rivals retains its original printed case back,
with no scoreboard or bottom flip button; its in-game Rankings remain unchanged. No new scoring
or save data.
Verify `check-case-flip.cjs`, home-browser and Rivals preview/access before publishing.

## Rivals first-play tutorial (November 8, 2026)

The four `features.rivalsUpdated()` profiles enter practice after Tap to Start until they
complete or skip it. `core/dynasty-tutorial.js` supplies a disposable v7 practice duel at
`/puzzles/dynasty/battle/tutorial`, rendered by the real Pocket battle view. Its ten guided
actions teach the opening Active/Bench, manual Energy, Supporters, attacks, development,
knockout points and retreat. No menu tour. The scripted twenty-card loaner deal and coach
never read or overwrite a Solo/live match, grant cards, pay rewards or change ladder progress.
The existing save carries optional `tutorial: {v: 1, result: 'completed' | 'skipped'}` per
stable profile key, locally and through its normal cloud sync. Replay lives in How to play;
skipping a replay does not downgrade a completed receipt. An interrupted practice starts
fresh next time. Profile changes and hidden views stop the practice coach, as with Solo.
Verify `check-tutorial.cjs`, `check-tutorial-browser.cjs` (also `--phone` for small-screen
touch and normal motion), Pocket rules/integration/browser, title-screen, scope and access.

## Rivals deck Energy availability (November 7, 2026)

For the four Rivals profiles, the deck builder shows all eight selectable Energy Zone types above the cards.
`core/dynasty-pocket-cards.js` `energyDeck()` tests whether owned matching/Colorless Bases, their available
development forms and reusable supports can form a legal 20-card deck. It respects canonical copy limits and
exact development predecessors without granting cards. Insufficient types remain visible, dark and disabled.
An unsupported choice already in a saved deck stays intact and may be removed, but cannot be selected anew.
Auto-build uses the chosen 1–3 Energy types; changing a checkbox alone never replaces cards or writes a save.
Colorless cards can use any Energy; Colorless and Dragon remain card types rather than new Energy generators.
Verify `check-deck-energy-browser.cjs`, `check-pocket-cards.cjs`, deck-shelf-browser, Pocket integration/browser,
title-screen, preview/access and scope. Browser checks cover all four profiles, sparse inventory, phone/tablet
layouts, rejected unavailable toggles, incomplete drafts, chosen Auto-build and save/reload.

## Rivals visual deck editing (November 7, 2026)

The four `features.rivalsUpdated()` profiles see the actual printed cards in deck details and the editor
(`views/dynasty-pocket-decks.js`). Identical IDs share a tile with a top-left copy tag. A plus slot shows the
number of missing cards out of 20 and opens the collection picker. Move handles support touch/mouse dragging,
tap-then-target and keyboard arrows; duplicate groups move together. Reordering changes only the draft's
existing ordered IDs until Save. Closing or switching profile discards edits. Rental decks stay fixed; ownership,
canonical copy limits, Energy choices, saved matches and collection progress stay unchanged.
Verify `check-visual-decks.cjs`, deck-shelf-browser, Pocket browser/integration, title-screen, preview/access and
scope checks. Visual checks cover phone/tablet layouts, copy tags, empty slots, touch/keyboard, save/reload and cancellation.

## Rivals binder image loading (November 7, 2026)

The four-profile `features.rivalsUpdated()` binder loads each rendered 60-card page's portraits and Energy artwork
eagerly, before scrolling reaches it (`views/dynasty.js` `stackHTML`). Keep `content-visibility` for offscreen paint
savings, append pagination and cached card nodes. Unopened pages remain on demand. Preserve the NFL-to-ESPN and
jersey-number fallbacks. Verify `node tools/dynasty/check-card-images.cjs` for delayed images, fast scrolling,
pagination, cached panes, filtering, unchanged saves and all four profiles (`--baseline` reproduces the pre-fix delay).

## Rivals player headlines and Energy calling cards (November 7, 2026)

The four `features.rivalsUpdated()` profiles see larger, condensed player names at the top of
their cards and illustrated Energy banners directly below. `views/dynasty-energy.js` maps ten
Energy types to versioned, on-demand `img/rivals/energy-banners/*-v1.webp` artwork; legacy Energy
symbols keep their original names and map to matching artwork. The calling-card images are
decorative, with SVG symbols plus a solid-color fallback. November 8 follow-up: banners omit
visible text and are about 20% slimmer, giving the freed height to the player portrait. Full Energy
names remain in the card's accessible label, symbol tooltip and details.
Names wrap in full; HP, rarity finishes, portraits, printed rules and 63:88 proportions remain.
Collection, details, reveals and the current battle use the shared `cardHTML()` face. No rules,
saves, privileges or profile access change. Artwork prompts are in `tools/dynasty/energy-banners-prompts.txt`.
Verify energy-faces, card-layout, binder-energy, Pocket browser/touch/framing/presentation,
title-screen, scope, preview and access before release.

## Rivals deck boxes and Energy card colors (November 7, 2026)

The four `features.rivalsUpdated()` profiles see the Pokémon-inspired My decks shelf in
`views/dynasty-pocket-decks.js`: numbered Energy-colored tiles, dimensional deck boxes with
printed player covers and Energy logos, a saved-deck count, Edit/Done and deck-building help.
The starter rental, 30 custom slots, chosen Energy Zones and 20-card rules stay unchanged.
Browsing and toggling Edit never write saves; editing, selecting and deleting keep existing actions.
Shelf numbers have their own row above the deck box, with space for its raised lid, so both digits
remain visible on phones and tablets. Verify the deck-shelf browser and stylesheet scope checks.

Player faces carry `.pk-energy-card` only for the shared Rivals group. Their paper, name, attack,
weakness and footer panels use the printed Energy color; a large outlined logo and full Energy
name sit on a darker band. Rarity still controls the foil rim and portrait artwork. Colors derive
from the same `dynasty-energy.js` palette as Energy symbols, including old saved-match symbols.
Support cards keep their existing type colors. Verify `check-energy-faces.cjs`, binder-energy,
card-layout, Pocket deck/browser/framing/presentation, title-screen, scope and preview/access checks.

## Rivals battle card framing (November 7, 2026)

The four `features.rivalsUpdated()` profiles get larger v7 Active cards and larger printed attack
names, damage and effects on the table. `dynasty-pocket.css` budgets the usable screen height
between both lineups, the hand and turn controls, preserving 63:88 card proportions. Active HP
sits beside the card; the compact opponent hand and resource piles stay inside the side gutters.
View all and the hand count sit beside End turn, with the existing full-width choice buttons
during a required replacement. The options menu still offers View your hand. Notches, home
indicators and crowded fans keep their space; a turned phone uses the existing portrait lock's
dimensions. Legacy matches, rules, saves and access are unchanged.
Verify `check-pocket-framing.cjs` (dense boards, long hands, phone/tablet sizes and safe areas),
Pocket touch at 320/390, browser/presentation, felt/choices, title-screen, scope and preview/access.

## Rivals binder sorting (November 7, 2026)

The four `features.rivalsUpdated()` profiles default to Overall, highest rating first. Energy type,
Team, Position and Rarity are independent sort options for the whole binder. Energy type groups
by the printed Energy (`PC.card(id).types[0]`); each other grouping uses its selected field, with
Overall as the tie-breaker. Trainers follow players. Search, filters and Show more preserve the
selected order, group counts, copy stacks and existing sort preference. Five labeled sort buttons
wrap on phones to retain their touch targets. No permanent Energy grouping or secondary headings.
Duplicate-count badges remain outside paint containment: the shared Collection binder applies
`content-visibility` to the card inside each stack, keeping its count visible above the frame on Safari.
The player face has a named Energy band with a larger symbol between its header and portrait,
shared by binder, details, reveals and battles. Legacy matches keep their saved Energy semantics;
other profiles retain their existing presentation. No collection or gameplay save changes.
Verify `check-binder-energy.cjs`, title-screen, scope and preview/access for binder sorting changes.
Card-face changes also need card-layout and Pocket browser/touch/presentation checks.

## Rivals Energy logos (November 7, 2026)

The four `features.rivalsUpdated()` profiles see distinct SVG marks for Grass, Fire, Water,
Lightning, Psychic, Fighting, Darkness, Metal and Colorless in place of initials.
`views/dynasty-energy.js` shares the marks across printed cards, attack/retreat costs, attached
Energy, previews, Energy Zones and drag ghosts. Full type names remain accessible; shapes
distinguish types without relying on color. Legacy football Play Call symbols, game rules,
saves and access stay unchanged. The shared SVG module is precached for offline play.
Verify card-layout, Pocket browser/touch/presentation, title-screen, scope and preview/access checks.

## Rivals ability cards (November 7, 2026)

For the four profiles enabled by `features.rivalsUpdated()`, support cards use solid colors by type:
blue Items, purple Coaches/Supporters, bronze Tools and green Stadiums. `trainerHTML()` shares the
printed effect, full name and play-limit footer across collection, reveal and battle faces; deck-builder
support details use that same face. `.pk-ability-card` in `dynasty-rarity.css` keeps descriptions visible
at small sizes and disables rarity artwork, sparkles and foil interaction for these cards only.
Current v7 support wording lives in `dynasty-pocket-cards.js`; legacy faces retain `B.trainerText()`
and the saved match's energy variant. Rules, card IDs, saves and individual privileges are unchanged.
Verify the card-layout, scope, start-browser, preview/access and Pocket catalog/rules/integration checks.

## Rivals card draws (November 7, 2026)

Evan, with a screenshot: "When cards are drawn, they should have an animation and sound effects. Preview the card briefly
before moving it to the players hand" (the Rivals group). In the v7 battle each of your `draw`/`search` events plays a
`draw` scene in `dynasty-pocket-presentation.js`: the card leaves your deck face down, turns over at center (a shine and a
glow in its rarity's colour, "You drew …" pill), holds about 0.7 s, then flies into its place in the fan (read when it
leaves, since the hand is redrawn after the scene starts) and lands with a brief glow; 1.6 s, back-to-back draws share a
scene side by side. Until it lands, the drawn card waits hidden in the fan (`is-incoming`, `presentation.sync()` after
each table render). The opponent's draws slide face down from their deck to their hand (0.7 s); their IDs are dropped
when queued and never reach the page. Cues `deal` (swoosh off the deck), `flip` (snap and chimes) and `card` (landing) in
`core/dynasty-sfx.js`. Tap anywhere or Skip lands it at once; reduced motion, hiding and profile changes clear it as the
other scenes. Presentation only: no rules or save changes. `check-pocket-presentation.cjs` and `check-sfx.cjs` cover it.

## Rivals live battles (November 7, 2026)

Evan: "There should be a list of league members with an active status green dot means they are in the app. A request
sent to them should show up as a push notification on their screen. If they are actively playing return man it will
show up when they are done. This is meant to be a live matchup so both players need to be active for the game to play
out" (the Rivals group). Live battle (Rivals home and Battle tab, `views/rivals-live-lobby.js`) lists the other three
Rivals players: green dot in the app (seen within 100 s and on screen), amber playing Return Man or in a live battle,
grey away. Challenge needs them in the app; it lasts ten minutes. The challenge drops in from the top of any screen
(`views/rivals-live-notice.js`, Accept/Decline) and waits while a Return Man run is under way (`core/busy.js`, which
`views/return.js` registers: modes catch/run/paused) or you're in a live battle. Accepting opens the battle on both
phones (`/puzzles/dynasty/battle/lv…`, the v7 screen fed by `core/rivals-live-match.js`). Both must stay in the app:
when one leaves (off screen, or no beat for 40 s) the other's table pauses with "X left the app"; after two minutes
they may Claim the win. Concede, Rematch. Live battles use the v7 rules and each manager's active deck, pay nothing and
never touch the Solo ladder, trophies or collection.
Sync: no new Firestore rules. Each phone writes only its own board doc's `rlv` field (`core/rivals-live.js`: presence
`k/on/at/b`, sent challenge `i`, answer `r`, its side of the battle `m` with moves `[[n, move]]`), with heartbeats every
45 s (15 s in a battle) and at most one write in flight. The game is `dynasty-pocket.js` replay from the challenge id as
seed with both sides' moves merged by `n` (opening lineups at n = seat). Presence ages use when this phone heard a beat,
never the other phone's clock. Only the four Rivals profiles publish anything. It is not a server push: a phone that
is closed or in the background gets nothing (live play needs both in the app anyway). Verify
`node tools/dynasty/check-live.cjs` (two real browsers on a stand-in board) plus the pocket browser/presentation checks.

## Rivals casino felt (November 7, 2026)

The v7 battle is a single textured felt table with a padded dark rail and brass trim. The existing finish's
`color` fills the table on your turn and its paired `away` color on the opponent's turn, selected from the same
`state` used by the prompt and legal actions (including replacement choices). Choosing your opening lineup and
completed matches use your felt. `dynasty-pocket-battle.js` sets `data-turn` and `data-finish`; `dynasty-pocket.css` paints the table.
Both score badges remain stacked, and End turn stays below the hand. Controls use light text against the felt.
Required promotion/switch choices temporarily replace End turn in that footer, keeping both the score and menu clear.
Battle options → Table finish previews both turn colors. Existing profile-scoped `s.table.finish`, unlock progress,
pack/coin privileges and game saves stay intact: Clubhouse is free; Midnight Club needs 3 solo wins, Royal Box
challenge 10, Red Zone 5 opened packs, and Champions Club 20. No new grants or save migrations.
Verify `check-felt.cjs`, `check-felt-choices.cjs`, Pocket browser, legacy table, title-screen, access/preview and stylesheet scope checks.

## Rivals CPU pacing (November 7, 2026)

The four `features.rivalsUpdated()` profiles get a two-second beat between CPU actions in
current and saved legacy Solo matches. `core/dynasty-solo.js` `watchPlayback()` binds the
visible battle to its match and stable profile; CPU play waits for scenes, previews, hand
inspection, open/closing sheets and backgrounded views. Leaving the battle stops unseen
moves; resuming waits a full beat instead of catching up. Opponent result scenes remain
for at least 2.8 seconds and still support Skip. Reduced motion retains the slower CPU
timing without introducing animations. Rules, seeded decisions, save versions and rewards
are unchanged. Verify `check-cpu-pacing.cjs`, `check-pocket-integration.cjs`, Pocket browser/
presentation and legacy table checks, plus preview/access and stylesheet scope checks.

## Rivals scoreboard placement (November 7, 2026)

Evan, with a screenshot: "The user's scoreboard is hidden behind the cards in the players hand" (the Rivals group). In the
v7 battle your `.rp-manager.is-mine` (name and three knockout-point dots) is a compact two-line tab on the left edge at
60.5% of the arena, between the Stadium and the menu button, clear of the Bench and the fanned hand. The opponent's bar
stays top right. November 7 follow-up: both scoreboards use the same stacked name, spacing and 13px dots, with mirrored
edge corners. End turn now sits in a bottom footer below the fanned hand, alongside space reserved for the sound controls.
Confirm lineup and completed-match actions share that footer. The arena reserves the hand's overhang and footer height;
Bench targets remain at least 44px wide on small phones. Rules and saves are unchanged. `check-pocket-browser.cjs`
asserts both scoreboards are fully uncovered at 320 and 390 widths; also verify `check-pocket-touch.cjs` at both widths.

## Rivals card preview, attack banner, coin toss and Sleep (November 7, 2026)

Evan, with a gameplay video: "the card preview with attack options should match the attached video. Include an attack
animation like the attached with an animation and the name of the attack. Match the coin flip in the attached video.
Sleep should be an option for attacks and the opponent can only wake up if they flip heads" (the Rivals group).
Preview: tapping an athlete on the v7 table opens `.rp-preview` (`views/dynasty-pocket-preview.js`): the printed card
rises, tilted, over the lower table with live HP, Energy and status badges; on your turn your Active's attacks are
glowing banners laid over its printed attacks (cost, name, effect, damage; disabled ones grey with what's missing:
"Needs 1 more Energy", "Asleep"), and a Retreat bar sits on the footer (one Bench target retreats, more opens a chooser).
The banners start under the player's picture and never cover it (Evan: "Move the attacks down so it doesn't cut off the
player picture"); when they need more room they hang below the card, Retreat (with the attached Energy beside it) under
them, and the card rises by that amount (`--rp-pv-below`) so everything stays on screen.
A pressed banner flashes white and the move goes through the battle's `send()`. Tapping outside, Escape or Details
(the old card sheet, keyboard/accessible route) sets it down. Hand cards keep their sheet. The battle builds the model
from `B.legalActions`; the preview decides nothing. Presentation waits while it is open.
Scenes (`dynasty-pocket-presentation.js`): an attack lifts the attacker's printed card to center while a diagonal
banner in its type colour sweeps across with the attack's name and athlete, then it returns, lunges, and the defender
shakes under the damage number (1.8 s, 2.45 s with damage); v7 no longer uses the stadium athletes there (legacy still
does). A new condition shows a white pill ("X is now Asleep"), the card tinted with drifting Z's and a zZ badge.
Coins are tossed toward the camera and spin end over end (rAF, seeded result only), the table tint following the face
showing (warm heads, cool tails), under a "Checkup — Asleep" pill; the landed result names the outcome. Our own coin
faces (football heads, GR tails). Skip/Escape, reduced motion and cleanup as before; nothing resolves moves.
Rules: printed revision `G.rev` inside v7. New solo matches save `rev: 2`; a record without one replays as revision 1
with its original attacks (`attacksV1`) and Sleep clearing, so in-progress matches never change. Revision 2 prints
Sleep attacks (Justin Jefferson's Double Move, C, 10; the Psychic profile's Hard Count, Psychic, 10, replacing Read the
Field) and Sleep ends only on a heads Checkup flip: development and moving to the Bench no longer wake an athlete.
Existing attack indexes stay put. The CPU (level 9+) sleeps an awake defender it can't knock out. Checkup flips carry the
athlete's `id`; heads adds a `wake` event. `B.attacksOf(G, id)`, `C.printed(id, rev)` and `printedCard(id, rev)` give
a match's own attacks. Verify `check-pocket-rules.cjs` (heads-only Sleep, revision 1 replay), `check-pocket-presentation.cjs`
(preview banners/retreat/set down, attack banner, Sleep pill, coin, a real Sleep attack on all four profiles) and
`check-pocket-browser.cjs`, plus the other Rivals checks.

## Rivals rarity scale and NFL headshots (November 7, 2026)

Evan: "adjust the rarity of the cards. Epic is players with ratings 85-89. Legendary is 90-95. Mythic is 96-99. Use the
players official nfl headshots for common and epic cards". `core/dynasty.js` `SCALE` is Epic 85, Legendary 90, Mythic 96
(Common 84 or less); rarity is still by OVR alone, so 80-84 players are now Common (1,404 Common, 116 Epic, 173 Legendary,
47 Mythic players). Pack odds, prices, collections, saves and battle stats are unchanged. Common and Epic cards wear the
player's official NFL.com headshot (`players[key][4]` = `n:<id>` or `n:private/<id>`), with ESPN's id in `players[key][8]`
as the image fallback (`views/dynasty.js` `portraitOf().alt`, `imgFallback`); only Legendary, Mythic and Legend cards wear
action photos (`D.actionRarity`). `tools/dynasty/nfl_heads.py` rewrites only those headshot fields from nflverse (roster
first, then players.csv) and never touches ratings. The kit checks "the cards…" and "action photos…" cover it.

## Rivals hold preview and support flash (November 7, 2026)

Evan, with a gameplay video: "when a user presses and holds onto cards in their hand, there should be a preview of the
card that shows a detailed view of the attacks" and "When an ability card is played, create a flashing animation"
(the Rivals group). Holding a hand card in the v7 battle shows `.rp-hold-preview`, the card's full printed face
(attacks, HP, weakness, retreat), large above the lifted fan; sliding swaps it, and dragging, release, cancel, Escape,
hiding and profile changes remove it (`dynasty-pocket-hand.js`, visual duplicate only, aria-hidden). Each resolved
`support` event (Item, Supporter, Tool, Stadium, yours or the opponent's) plays `.rp-play-flash` in
`dynasty-pocket-presentation.js`: the printed card rises to center, flashes white, bursts into a glowing frame with
sparkles and the `power` cue (1.75 s). Skip/Escape, reduced motion, sheet queueing and cleanup follow the other scenes;
it never resolves moves or changes saves. `check-pocket-touch.cjs` and `check-pocket-presentation.cjs` cover both.

## Rivals Energy drag (November 7, 2026)

Evan: "players should be able to drag and drop the energy onto a card on the table. I don't want to click on the
energy slot and chose the card, it should always be dragged." In the v7 battle the Energy Zone's orb is dragged onto
one of your highlighted athletes (`dynasty-pocket-hand.js` energy gesture; `dynasty-pocket-battle.js` `energyTargets`/
`dropEnergy` send the engine's legal `{a:'energy', on}` move). A pointer tap on the zone only shows a hint toast; card
details no longer offer Attach Energy. Keyboard Enter on the zone keeps the accessible chooser sheet. Invalid drops,
cancelled pointers, hiding, leaving and profile changes attach nothing. Rules, saves and replay are unchanged.
`check-pocket-touch.cjs` (390/320) and `check-pocket-browser.cjs` cover tap, invalid/cancelled/valid drags and keyboard.

## Rivals battle presentation restoration (November 6, 2026)

The v7 battle now uses the approved `img/rivals/card-back-v1.webp` for opening face-down players,
the opponent's hand and both decks. Legacy battle backs use the same artwork. The new arena had
introduced placeholder backs and omitted the existing stadium scenes; `views/dynasty-pocket-presentation.js`
now queues public attack, coin, development and support events for all four `features.rivalsUpdated()` profiles.
It shares `dynasty-battle-athlete.js` with legacy scenes and only displays already-resolved results.
Never resolve a move, reroll a coin, expose hidden draws/searches, or change a save from presentation.
Wait for open and closing sheets; Skip/Escape restores the table. Reduced motion omits the scenes,
and hiding, leaving or switching profiles clears the queue. Loading a saved match never replays old events.
Verify `node tools/dynasty/check-pocket-presentation.cjs`, the pocket browser/integration/rules checks,
legacy table, preview/access, title-screen and stylesheet scope checks before release.

## Rivals card gestures (November 6, 2026)

The v7 table now uses the full collection card faces through `dynasty-pocket-card.js`, with
explicit versioned stats for rental/development forms. Tap a card to center its printed face
and inspect attacks. Hold to lift, slide across the fanned hand to preview, and drag onto
highlighted legal targets. `dynasty-pocket-hand.js` owns pointer capture/cleanup only;
`dynasty-pocket-battle.js` resolves drops through the existing engine legality checks.
Setup placement stays provisional until confirmed. Invalid drops, cancelled pointers, leaving
the route, hiding the page and profile changes never play cards. Keep keyboard actions and
View all available. Run `check-pocket-touch.cjs` at 390 and 320 widths, plus pocket browser,
rules/integration, preview and scope checks. New modules belong in the service-worker cache.

## Rivals portrait arena (November 6, 2026)

The v7 battle view follows Evan's attached gameplay layout: opponent hand and three-slot Bench
above two centered Active athletes, your three-slot Bench and fanned hand below, with deck/discard
piles, Energy Zones and three knockout-point markers around the edges. Cards still use Rivals art.
Drag Energy onto an eligible athlete, View all to inspect a crowded hand, and the circular
Battle options menu for the log, table finish, audio settings and concession. Presentation only:
keep the v7 rules, replay/save format, collection and four-profile access boundary unchanged.
Verify `check-pocket-browser.cjs` for phone geometry and actual play, plus scope and preview checks.

## Rivals card-duel rules (November 6, 2026)

The attached gameplay brief is now the baseline for new Rivals solo battles; its full text is
`docs/rivals/gameplay-brief.txt`. This supersedes the older 40-card table, automatic lineup Energy,
position type matchups, team chemistry, Energy-spending signatures and one-point-for-every-player
rules for NEW matches. `features.rivalsUpdated()` remains the four-profile rollout boundary.
Friend battles remain paused. Existing v1–v6 logs use their original engine, presentation and rewards.

New games save v7 and explicit Energy Zone choices in the existing solo record. The deterministic
`core/dynasty-pocket.js` enforces 20 cards, canonical two-copy limits, one Active/three Bench,
manual Energy, Base/Breakout/Prime development, Items/Supporters/Tools/Stadiums, printed Weakness,
retreat, Checkup and knockout points (regular 1, ex 2, Mega ex 3). Attacks retain Energy unless
their printed effect discards it. Empty decks do not lose; no emergency reserve recruitment or turn cap.
Card stats in `dynasty-pocket-cards.js` are fictional balance designs independent of ratings,
rarity, positions and team. Existing collection cards provide Base designs; matching development
and support playbook cards are explicitly reusable rentals, not permanent collection grants.
A fixed, labeled 20-card development rental lets managers try the rules without owning those cards.
New loadouts live in additive `s.pocket`; `s.table`, old decks, collection, balances, claims and
progress are retained. Boss reward schedule and permanent receipts remain unchanged.

`views/dynasty-pocket-battle.js` renders only v7 records; `dynasty-pocket-decks.js` owns the new
builder and guide. Preserve profile-scoped audio/preferences, artwork credits and table finishes.
Validate `check-pocket-cards.cjs`, `check-pocket-rules.cjs`, `check-pocket-browser.cjs` and
`node --experimental-vm-modules tools/dynasty/check-pocket-integration.cjs`, plus legacy rules,
preview/access, scope, audio and collection checks. Collections and packs retain their existing
economy; trading/sharing and live multiplayer are not added by this gameplay change.

## Standing Rivals updates (November 5, 2026)

Evan explicitly authorized the updated Rivals game and all future Rivals updates for Evan (`evan`),
Jayton Hull (`jayton`), Ryan Stewart (`ryan-stewart`, Ryan S), and Ryan Younggreen
(`ryan-younggreen`, Ryan Y). Use `features.rivalsUpdated()` for Rivals gameplay/presentation,
including Home, card table, deck shelf, boss ladder, pack art/reveals, music and sound effects.
This supersedes Rivals-specific owner-only pilot restrictions. Keep other apps, owner/admin tools,
and individual pack/coin privileges unchanged. Preserve saves and old match versions. Audio
preferences belong to each stable profile key; Evan's existing audio preferences remain intact.
Future Rivals changes go to this four-account group by default unless Evan specifies otherwise.

This standing rollout overrides historical Rivals owner-pilot descriptions below. Existing solo
and friend matches retain their saved rules and rewards; only new solo matches use the shared
v6 table/boss features. No saves, collections, balances, or daily claims are reset. Music and effects
settings use `gg-rivals-{music|sfx}:<profileKey>:v1`, preserving Evan's original m_evan keys.
Verify `check-rollout.cjs`, audio, table, ladder, deck, reveal, start, access, preview and scope checks.

New solo games and friend challenges save `roundEnergy: 2`. After drawing one card if available,
each player in that side’s lineup gets the active player’s energy type. QB/WR/TE generate Pass,
RB/OL Run, DL/LB Blitz, CB/S Coverage, and K Kick. On a knockout, draw once and wait for the
replacement to set the type. Switching after the grant affects future turns. A special ability
or an attached Energy Surge or Speed Cleats doubles its player’s grant to two. Energy Surge also
gives two of the front player’s energy immediately. Speed Cleats attaches to the active player.
Upgrades follow the player through switches and enter the discard pile on replacement or knockout.
Records with `roundEnergy: 1` replay the earlier individual matching grants. Older records keep
their original rules.


## Rivals friend battles paused (November 6, 2026)

Evan: "Remove the multiplayer battles while we figure out the gameplay." `features.rivalsVersus()` returns false, which
hides every friend-battle entry point for the Rivals group: the Challenge a friend mode, the ladder's Versus switch, the
Home banner's "Solo & Versus" (now "Solo ladder"), battles-waiting notices and dots, the Daily Games case's YOUR MOVE
sticker, the Decks shelf's friend match deck, and the guide's Versus lines. `matchesOf()` returns no matches, the
challenge/accept/decline/cancel/claim handlers do nothing, and a link to a non-solo battle route shows "Friend battles
are paused". Saved friend matches (`dyb`), friend decks, trophies and Rankings are untouched; `core/dynasty-match.js` is
unchanged. Turning the switch back on restores everything as it was (note the 72-hour claim-win idle clock keeps running
while paused). Solo is unaffected. `check-start-browser.cjs`, `check-deck-shelf-browser.cjs` and the kit check assert it.

## Rivals sound effects (November 5, 2026)

Owner-only under AGENTS.md: `data.isOwner()` enables the original generated Foley/stingers in
`core/dynasty-sfx.js`. No external audio assets or game-save changes. Hub, battle and pack scene clients
share one effects context with cached buffers, six-voice limit, short repeat cooldown and output limiter.
Card actions, foil tearing, resolved coin/attack results (including misses and knockouts), rarity reveals,
and fresh match outcomes have distinct cues. Never replay events when opening a saved battle.
Effects start after a trusted gesture; hide/exit, backgrounding and profile changes cancel active/pending
sounds. Pack skip/close uses its existing animation clock and cancels stale cues. Missing audio support
must not block gameplay. Music stays separately controlled. Menu/ Battle options → Settings adds
an effects toggle and volume slider, saved only in `gg-rivals-sfx:m_evan:v1`.
Verify `node tools/dynasty/check-sfx.cjs`, `check-music.cjs`, `check-music-cache.cjs --browser`,
`check-table.cjs`, `check-reveal.cjs`, `check-start-browser.cjs`, rules, decks and scope checks.
The music-only regression explicitly mutes effects to isolate the music context lifecycle.

## Rivals music (November 5, 2026)

Owner-only under AGENTS.md: `data.isOwner()` enables Evan's uploaded Sundress MP3 by A$AP Rocky
(`audio/rivals/sundress-v1.mp3`, original file, November 5). It replaces the synthesized Fourth Quarter theme.
`core/dynasty-music.js` owns one looping media element with Web Audio volume for the hub and battle views; it starts only after
a gesture, pauses when the view or document is hidden, and stops immediately on profile changes. Menu → Settings
and Battle options → Settings include a named jukebox, play/pause/restart, music-level and song-position sliders.
The bottom-right speaker in the hub and battle uses the same saved on/off preference; its icon and accessible
label stay in sync with Settings. Muting on the title screen does not start playback or dismiss the title.
Hold the speaker for 300 ms to reveal the volume bar above it. Drag right/up to raise volume or left/down
to lower it; release/cancel hides the bar and keeps the speaker. A hold never also toggles mute. Arrow keys
adjust by five percent while focused. Route/profile changes and backgrounding cancel the gesture.
The chevron beside the speaker opens a bottom-right song panel with title, artist, a jukebox logo and Skip (Nov 9 2026,
Evan: no song list there, "Instead their should be a logo to enter the jukebox"): the logo closes the panel and opens
Settings' jukebox, where songs are picked and the rotation is set.
The jukebox sheet (Nov 9 2026, Evan): the song playing on top, then a Play/Pause button beside the music volume slider,
then the song list taking the rest of the screen; no song-position slider, Restart or Skip there (Skip stays in the pop-up).
Later the same day (Evan): the Sound effects section, the "Your rotation" heading (count, SHUFFLE label), its hint and the
songs' All/None are gone, and the status line shows only problems (no songs, no audio, a failed song). A shuffle button
beside Play/Pause (`music.reshuffle()`) deals a fresh pass that doesn't open with the song playing (in a battle, the battle
playlist from a new random spot).
Sound (Nov 9 2026, Evan: "Create a section in the settings with music and sound effect sliders. Call this the section
sound"; he picked Rivals' Menu): Menu has Jukebox (was Settings: the songs, play/pause, shuffle) and Sound
(`views/dynasty-music.js` `soundSheet`): a Music slider (level only, never starts or stops a song) and a Sound effects
slider (0 turns effects off, above 0 back on, the saved level kept). Battle options (v7) and the legacy battle menu offer
both. `check-sfx.cjs` covers the Sound sheet.
The corner speaker mutes both (Nov 9 2026, Evan: "The mute button in the bottom right should turn off the music and sound
effects"): it shows on while either is on; muting turns both off, unmuting both back on (a zero level returns to its default).
Every song is listed for album covers in `docs/rivals/jukebox-songs.md`.
Album covers (Nov 9 2026, Evan sent them): `img/rivals/covers/<id>-v1.webp`, 320 px square WebP cropped from his images;
`COVERS` in `core/dynasty-music.js` lists the songs that have one (38 of 39: Timeless and the battle themes have none). They
show in the jukebox rows, beside the song playing and as the lock-screen artwork; a song without one keeps the drawn cover. Skip advances
through `TRACKS` (restarts the current song when there is only one) and preserves mute/volume. Opening the
panel alone does not start audio. Outside tap, Escape, volume hold and route/profile changes close it.
Phone buttons remain device media volume; the music slider controls only the in-game gain. Request the optional
Audio Session `playback` type and publish Media Session song metadata, play/pause and seek controls; restore the
prior session type and remove native handlers on hide, exit or profile change. Unsupported system APIs must not
break playback. `TRACKS` holds uploaded tracks; saved on/off, level and selected track use `gg-rivals-music:m_evan:v1`, separate from
game progress. The track downloads only when played and caches on demand, with proper byte-range responses
for offline playback. Other profiles keep their existing silent game and menus and never request the MP3.
Verify `node tools/dynasty/check-music.cjs`, `node tools/dynasty/check-music-cache.cjs --browser`, the title-screen browser
check and the stylesheet scope check.

Jukebox and battle music (November 5, 2026, Evan sent YouTube links: "insert songs into rivals game", "add these songs
after", and for the first of his list "use this one for music while in battles, music should start at random times in the
song", then a second list: "import these songs as well"). `TRACKS` holds 39 songs in his lists' order after Sundress (Nov 9 2026: eight more, "insert songs into rivals": Hunger on Hillside,
Lifestyle, The Basement, Forget It, Gorgeous, Banking On Me, Survival of the Fittest, No Option; his Ballin' link was already in)
(`audio/rivals/<id>-v1.mp3`, 160 kbps MP3 made with yt-dlp);
the menus loop the picked song, the song panel's Skip moves to the next one, and the Settings list scrolls (opening at the
playing song). Battles play the same jukebox song (Nov 10 2026, above; the battle playlist is retired). A new source's
start is set before its metadata loads (`jump()`), so it never plays from 0 first. To add a song: put
`<id>-v1.mp3` in audio/rivals and a `song()` line in `TRACKS`; changed audio gets a new version number.
`check-music.cjs` covers the 39-song jukebox and the battle carrying the song on.

Battle playlist (November 7, 2026; retired November 10, 2026): battles played six game/broadcast menu themes
(`BATTLE_SONGS`) instead of the jukebox. Evan dropped it ("Drop the in-game music and continue playing jukebox songs during
the battles"): its code and files are removed and battles play the jukebox (top of this file).

Levels (November 5, 2026, Evan: "Reduce the volume of the background music. The sound effects should be more noticeable.
Do not deafen the music when a sound effect is used"). Effects never lower the music (no ducking). Each track's `song()`
line carries its measured loudness (integrated LUFS, `ffmpeg -af ebur128`); `level` brings it down to -16 LUFS and
`MUSIC_LEVEL` (.7) lowers all music, so the music gain is slider × .7 × level (loud hip-hop masters about -11 dB). Effects' gain is slider × `EFFECTS_LEVEL` (2, was .65: about +10 dB) into their
limiter; the quiet tap (`select`) tone is louder too. Saved sliders and defaults (music 8, effects 55) are unchanged. A new
song needs its LUFS in its `song()` line. `check-sfx.cjs` asserts the music holds steady under overlapping effects and the
effects gain; `check-music.cjs` the battle's gain (the song's own level).

Shuffle (November 6, 2026, Evan: "Shuffle the music in rivals. The music should never follow the same play through twice";
the Rivals group). The menus no longer loop one song: they play the jukebox in a shuffled pass, each song's end (or Skip)
moving to the next, then a fresh pass. Battles carry on with the same pass (Nov 10 2026). `playThrough()` in
`core/dynasty-music.js` deals each pass: never an order in the profile's recent history (`gg-rivals-shuffle:<profileKey>:v1`,
the last 64 orders, written only for Rivals profiles; separate from music settings and saves), never opening
with what just played, with a fallback that turns the order round if `Math.random` repeats itself. Entering Rivals or
switching profile deals a new jukebox pass that does not open with the saved (last played) song; picking a song starts a
new pass from it; another tab's storage event syncs only on/off and level. The saved `track` is the song playing.
A decode error in a track's last two seconds counts as its end (`sundress-v1.mp3` has a damaged last frame that Chromium's
Symphonia MP3 decoder rejects), so the shuffle carries on. `check-music.cjs` asserts whole passes, new orders (also with a
stubbed `Math.random`), song-end advance, battle Skip and that other profiles save no shuffle.

## Rivals deck shelf (November 5, 2026)

The owner shelf now includes 16 additional recipes: eight position groups and eight attribute themes (Gunslinger
QBs, Dual Threat QBs, Bell Cow RBs, Deep Threats, Route Technicians, YAC Specialists, Lockdown Defenders and Sack
Attack). `core/dynasty.js` `deckThemes()` exposes them only through `tableOpen()` / `data.isOwner()`.
`themedDeck()` filters by position and the card's named attributes, ranks matching cards by those attributes,
and uses only owned cards plus the reusable playbook. Dual Threat limits legacy legends to selected mobile QBs
because their old attributes were derived from overall rating. Every new recipe needs 40 total cards, at least
12 matching player cards and six different players; it never fills gaps with off-theme players. Browsing does
not mutate a save. The detail sheet shows the qualifying ratings and missing-card counts. Saving/selecting uses
the existing deck slots. Attribute/position themes introduce no new battle bonuses; NFL team chemistry stays
unchanged. The deck-shelf checks cover all 48 recipes, trait thresholds, sparse/single-copy collections, save,
select, reload, solo matches, phone layouts and owner/profile boundaries.

Owner-only under the current AGENTS.md rule (`data.isOwner()`): Decks shows a Build New slot and up to 30 saved
40-card solo decks, followed by NFL team recipes. The original solo deck is retained; reading the shelf never
changes a save. The first explicit save stores `table.decks [{id, name, ids}]` and `table.active`, with `table.deck`
kept in sync for compatibility. Drafts can be saved but cannot be selected for battle. Existing friend decks,
collections, balances, table finishes and in-progress matches remain intact. Quick-sell protects the maximum copies
used in any saved deck. Non-owner profiles keep their existing deck screen and rules.

A deck with at least 12 player cards, at least 6 distinct players, and every player from one team qualifies for
chemistry. New owner solo matches snapshot `chemistry: {v: 1, team}` into the existing match record. Starting with
that side's second turn, a successful attack adds 5 damage only while a different teammate is benched. This bonus
does not stack, grant energy, or rescue a failed All or Nothing attack. Preview and resolution share the calculation.
Old matches and friend matches omit the option and replay unchanged; the base table rules remain v6.

Implementation: `views/dynasty-decks.js`, `css/views/dynasty-decks.css`, `core/dynasty-table.js` and the existing
Dynasty save/battle/solo modules. Verify `check-deck-shelf.cjs`, `check-deck-shelf-browser.cjs`, `check-rivals-rules.cjs`,
`check-rivals-decks.cjs`, `check-table.cjs`, `check-start-browser.cjs` and `check-scope.cjs` in `tools/dynasty`.

## All new changes are for every user

Standing owner instruction (October 25, 2026, Evan: "Push all changes to every user. This is the standard from here on
out unless I say otherwise"): every new change ships to everyone (league members, app users, guests and unselected
profiles), not behind the owner gate. It replaces the October 21, 2026 rule that kept new changes on Evan's profile
only. Ship a change to his profile alone only when he says so for that change. The Lay's player matching (Kyren vs Kyle
Williams) and the Live tab, first released to him alone on Oct 25, went to everyone the same day.
Verify behavior on Evan's profile and on another member's (and a visitor's where it matters) before deploying.
`data.isOwner()` / `data.OWNER === 'evan'` still identifies only Evan, for his own privileges (e.g. editing anyone's
Lay leg) and anything he asks to keep his; never match a typed display name.

V3.0 exception (October 22, 2026): Evan explicitly requested all completed updates be released to every user.
Keepfall, the new Return Man presentation/course, game cases, and navigation motion are now shared features.
Keep the scoreboard and picture visibility rules below as they stand (scoreboards, pictures and Keepfall opened to everyone on Oct 24, 2026).
V3 game scoring starts from a clean slate, and Keepfall starts with normal resources, without testing currency.
Do not restore legacy score or Keepfall save fields into the v3 save namespaces.

## Return Man art direction

November 7 wardrobe follow-up (every Return Man profile): Customize has Skins, Team jerseys and
Rides tabs. The seven original outfits gain stitched panels, collars, stripes and themed markings;
32 NFL home-inspired jerseys cost 200 Return Man coins each (`core/return-team-kits.js`). Existing
outfit IDs, ownership, balances and per-day receipts stay in the same v1 local profile save.
The optional `number` field defaults to `22` on old saves. `setNumber()` saves a free choice of
0–99 or `00`; `kitFor()` passes it to previews, the 3D runner and canvas fallback. Invalid input or
storage failure never changes the saved number or spends coins. Profile switches close the shop.
Player previews use inline SVG with intrinsic dimensions and painted shadows, without SVG CSS
filters inside the scrolling dialog. `return-jersey-art.js` shares the gameplay uniform prints;
number changes repaint textures without creating new model variants. Keep cache growth bounded.
Verify Customize wallet/integration checks, visible artwork at phone widths, jersey purchase and
number reload/profile boundaries, plus the existing Return Man motion/intro/performance checks.

November 7 difficulty follow-up (everyone): the opening football field has training benches, hurdles, slide bars
and divots, with no team buses or train cars. Enhanced stadium vehicle picks replace `teambus` with `bench`;
incoming trains still begin only after leaving the 500-yard stadium. `speedAt(z, hard, enhanced)` applies
`ENHANCED_PACE` (1.22) to gameplay speed. Obstacle spacing uses the original pace so reaction time is shorter.
Coin jump arcs, clearance, jetpack trails and stumble timing account for the faster motion; legacy course and
reward fixtures retain their earlier pace. Scores, saves, daily attempts and coin prices are not reset.

November 7, 2026 scenery, Customize and rides (shared with every Return Man player):
`return-neighborhoods.js` adds deterministic, batched roadside scenes in all nine places, with matching canvas
fallbacks and a clear run corridor. The desert has continuous western storefronts, saloon signs, cacti, mining
props and layered canyon cliffs. Keep the 500-yard zone length, existing model fallbacks and scene budgets.

Customize opens from the title and finished-day cards. `core/return-customize.js` owns seven skin palettes and
two free rides, with purchases and equipment saved under `gg-return-customize:<stable profile key>:v1`.
The unselected visitor has a separate device-local slot. Daily-run pickups credit a cumulative per-day receipt
once; practice never earns currency. Profile changes invalidate the active wallet receipt and close Customize.
These coins do not spend Keepfall Gold, import old device-wide score history, change daily attempts or reset saves.
The screen says its wallet is saved on this device. Failed storage writes must not grant or charge purchases.

Double tap, the ride button or R summons the equipped scooter/hoverboard: 12 seconds, one absorbed collision,
then a 20-second recharge. Rides preserve jump/slide/roof behavior and give no scoring multiplier. Jetpacks stow
them; all ride timers pause with simulation. `return-rides.js` owns 3D/canvas props; `return-3d.js` caches skin
models and warms ride shaders before Play. Verify `check-neighborhoods.cjs`, `check-customize.cjs`,
`check-customize-integration.cjs` and `check-rides.cjs`, plus the existing Return Man checks below.
The bottom-right ride indicator is a compact 44px icon-only button: teal when available, gold while riding,
muted while unavailable, with a tiny recharge/duration bar. Keep its status in the accessible label, without visible text.

November 5, 2026 shared rollout (Evan: "Make all the new return man changes available to all players"):
the complete November 4–5 pilot is now available to members, app users, named guests and unselected players.
`core/features.js` `returnManUpdated()` controls Return Man alone, independently of owner privileges and other
app pilots. The view passes it to the optional fifth `startRun` argument; legacy course fixtures remain separate.
Do not restore profile gates to this shared experience. Existing saves, daily limits and reward eligibility remain.

Everyone gets the longer, bouncier stride, incoming trains and eight-second jetpack. Incoming trains start only
after leaving the opening football field (November 5 follow-up); the stadium keeps its regular obstacles.
Flight is belly down, headfirst, with barrel rolls for lane changes. Each pickup creates a fresh sky course and coin trails; birds,
balloons, drones and debris leave an open route. A sky hit triggers descent; painkillers protect. Moving bus/train
roofs are solid landing and running surfaces (`surfaceAt`). Keepfall's first-run reward eligibility and daily caps
remain. All active boosts give 2x yards, never stacking above 2x; salts' extra lives last only during their boost.
A first stumble starts a four-second pursuit, followed by a visible retreat. A new unprotected hit while the
chaser is still visible ends the run; only his leaving the screen clears the pursuit. Painkillers, stored salts,
flight clearance, roof landings and duplicate-contact handling keep their protection. The chaser uses the
runner's run clip, stride rate, bounce and lean.

November 5 rollout completion (Evan: "Make sure all changes for return man are active for all user accounts"):
the salts follow-up now applies to everyone. Unused salts expire when their speed boost ends and disappear from
the HUD. Protection during the active boost stays intact. Gameplay and help text have no remaining owner-only
rules. `check-motion.cjs` covers every registered member and app user, guests and unselected players, including
expiry, repeat pickups, active/expired collisions, HUD removal and pause/resume.

The stadium-tunnel title waits for Play, including Practice. `return-intro.js` times the 2.6-second punt,
two-handed catch and camera orbit into the chase camera. Simulation and scoring freeze until handoff.
Pause/resume preserves the shot; reduced motion uses a shorter catch with a fixed camera. Canvas fallback remains.
`D3.prepare` preloads player, pickup and jetpack shaders under the title. Callouts use transform/opacity without
layout flushes; the HUD and beer effect avoid full-scene blur. `check-performance.cjs` verifies no new shader
compilation or forced layout reads during pickups/stumbles; software-GPU timings are diagnostic.
No obstacle hint arrows or train/flight instruction banners appear during gameplay. November 8, 2026: all power-up
pickups (painkillers, beer, salts and jetpack) have no text popup for any Return Man player. Boost effects, HUD,
haptics, start-screen help and screen-reader announcements remain.

Every scenery lasts 500 physical yards (`zoneLength`), including the opening stadium, which never
recurs. Touchdowns remain every 100 physical yards; render tiles and markings stay at 100 for bounded batch sizes.
Gates, sky/light blends, model preloading, zone events and vehicle boundary clearance use the scenery length.
All nine places use the colorful low-poly art, batched living details, contact/sun shadows, shader wind and ambient
motion. `return-style.js` owns palettes, `return-scenery.js` roadside detail, and `return-life.js` living motion;
its clock pauses with play and freezes for reduced motion. `return-air-world.js` owns sky hazards/fallback flight.
Preserve City bus art, its loading-failure fallback, and shared assets across profile changes.

Before publishing, run `node tools/return/check-motion.cjs`, `check-intro.cjs`, `check-performance.cjs`,
`check-environments.cjs`, `check-city-bus.cjs` and `check-city-cache.cjs` in tools/return. Motion checks shared
courses across profiles, no stadium trains, and movement against the deployed owner pilot (c90656a); environment
checks compare all nine shared scenes with that art, including guests, account transitions, reduced motion and canvas fallback.
Intro checks exercise actual Play, preloading, camera/catch and text-free pickups across profiles.

November 5 replay reset (everyone, explicitly requested): November 5 is Return Man day 17. `RETURN_REPLAY` in
`score-release.js` redirects only that day's cloud result from `scoresV3.rm2.17` to `scoresV3.rm2.17r1` and projects
it back to day 17 for all board/reward consumers. Old clients can only write the retired slot, so stale scores cannot
return or overwrite a replacement score. `return.js` migrates `gg-v3-ret1` to `gg-v3-ret2` once, retaining every
other day and removing day 17's results/live attempt; the original store remains archived. One new counted attempt
is allowed, with the normal cross-device lock afterward. Other games, identities and resource saves stay intact.
The original Toreadors midfield artwork is restored for everyone in 3D and canvas. The stadium still never recurs.
`node tools/return/check-reset.cjs` checks all-profile migration, posting, old-client writes and cross-device limits;
the environment check verifies the logo and its shared loading across profile changes.

The player (November 4, 2026, Evan: a cartoony runner, Subway Surfers' style; shipped to everyone):
`models/return-runner-v1.glb`, from KayKit's Adventurers (Kay Lousberg, CC0): the Barbarian's body for both players, the
Knight's head on the returner and the Barbarian's on the linebacker, made into one by `tools/return/runner-model.mjs`
(bones renamed to Mixamo's, with a Spine1 and a Neck put in; the kit's faces moved to swatches the view repaints). His
clips come from Evan's Endless Runner pack via `tools/return/runner-anims.mjs`. `views/return-3d.js` dresses each side:
kit colours, helmet, shoulder pads, numbers, the ball in his right glove. A changed model gets a new version number.
The kit check "the cartoon runner…" (`js/core/checks-return.js`) covers the model.

Unity-pack scenery (October 25, 2026, Evan: "use the assets to create new and improved sceneries in the game"):
eight places (all but the stadium) also use models from his packs in D:\Unity\My project\Assets (Western, Desert,
Winter, Tropical Beach/Island, Sci-Fi City, Spaceships, Environment, Playground, Currency).
`tools/return/scenery-models.json` picks them and sizes them; `tools/return/scenery-models.mjs` (with
`unity-assets.mjs`: FBX/OBJ/PNG/PSD/.mat readers, no Unity needed) bakes each face's colour and writes
`models/return/<place>-v1.glb` (give changed output a new version number). `return-models.js` loads a place's GLB as
the run nears it and places the models (roadside, extras, and the in-lane kinds it re-skins inside their exact
collision boxes); without them the world falls back to its procedural shapes.

## Scoreboards show everyone

Standing rule from the league's owner (October 24, 2026: "Everyone should be visible on the scoreboards and Keepfall.
No longer shall names be hidden from league members"). It replaces the October 2026 rule that showed only members and
Ryan D to the league:

- **Everyone appears on every phone's scoreboards**: league members, every app user (Ryan Dow "Ryan D", Ryan Stewart
  "Ryan S", Ryan Younggreen "Ryan Y" (Nov 5 2026), anyone added later) and every guest (tagged Guest). Pick'em standings and Keepfall's Visit list too.
- Rows that belong to no one (old test rows) stay hidden, except on the phone that posted them; the duplicate rows in
  `daily.js` `HIDDEN` stay hidden.
- **Profile pictures follow it too**: everyone's picture shows on every phone (the owner, Oct 24 2026).
- **Keepfall's pay ranks against everyone on the board** (the owner, Oct 24 2026): the place paid is the place shown,
  so a guest or an app user above a member lowers what that place pays. A row that is no one's never counts.

How it's enforced, and what to keep doing:

- `js/core/daily.js` `boardShows()` decides what each phone sees; `boardFilter()` applies it to every board doc when
  the snapshot arrives. `LB.raw` and `LB.players` are the filtered board; `LB.all` is every doc.
- Every scoreboard (Daily Puzzles, 17-0, the Two-Minute Drill, Kick It and Return Man, today and week, the
  finished-game cards on the Daily Games list in `js/views/games.js`, and any new game) must read `daily.LB.raw` /
  `daily.LB.players`, never `LB.all`.
- The owner is `js/core/data.js` `OWNER` (`isOwner()`). Visibility no longer depends on it; keep it for his other
  privileges and don't give it to anyone else unless the owner says so.
- App users live in `js/core/data.js` `USERS`; none is set apart from the others (Ryan Dow's old `league: true` is gone).
- The kit check "an app user (Ryan Dow) has a login…" (`js/core/checks.js`) covers the visibility; Keepfall's
  "from the new pay on, Ale for his place…" (`js/core/checks-realm.js`) covers the pay ranking.
- The Pick'em standings (week and season tables, and the leader line built from them) show every row on every phone
  (`js/core/week.js` `finishRows()`). The kit check "Standings show everyone to everyone…" (`js/core/checks-pickem.js`)
  covers it.
- Keepfall (formerly "The Keep" and "The Realm"; `js/views/realm.js`, `js/core/realm.js`) is the owner's alone (October 2026): its
  Daily Games case and links are on his phones only, it raids the computer's realms (and other players', below), and no one else's scores,
  names or realms appear in it. Exception (Oct 23 2026, the owner: "Users should be able to view other players bases"):
  Visit (`js/views/realm-visit.js`, `core/realm.js` `visitable()`) lets anyone look round other players' realms, read-only
  (raiding them is Attack's, below), by the scoreboard rule above (since Oct 24 2026: everyone's realm to everyone). The kit check
  "Keepfall: visiting…" covers it. Don't open it to anyone else unless the owner says so. The kit check "Keepfall: the
  owner's alone…" (`js/core/checks-realm.js`) covers it. Its words (Oct 22 2026): the main building is the Castle,
  the second currency is Ale (Breweries, Cellars); internal ids stay keep/grain/farm/granary and the route #/realm.
- Profile pictures (`js/core/avatars.js` `pictureShows()`): everyone's shows to everyone, a member's, an app user's and a
  guest's. The kit check "pictures: …" covers it.
- Gridiron Dynasty (Oct 27 2026, the owner's card game after Madden's Ultimate Team and MLB The Show: `js/core/dynasty.js`,
  `js/views/dynasty.js`, cards from `tools/dynasty/build.py` → `data/dynasty.json`; its battles, Pokémon TCG Pocket's rules
  with the cards, multiplayer only, in turns like chess: `js/core/dynasty-battle.js` the rules, `js/core/dynasty-match.js`
  the matches, `js/views/dynasty-battle.js` the screen; its look and play match Pocket's app, Oct 28 2026: "I want the
  gameplay and theme/design to match the Pokémon app": Pocket's light theme in `css/views/dynasty.css`, the Energy Zone with
  the next energy, Items, pack points; Solo against the computer, Oct 29 2026: `js/core/dynasty-solo.js`, kept on the
  phone, paid once through `paySolo`, never trophies; Pocket's title screen on entering, Oct 29 2026: "Create a start
  screen when entering the dynasty", `views/dynasty.js` `startHTML`, the logo, Tap to Start (no drifting cards since Nov 2 2026, Evan: "Remove the cards from the start screen"), with the
  five tabs at the foot incl. the Menu (≡), the header's pack and coin counters, the Packs stage and the Battle banner
  after his Pocket screenshots; verify `node tools/dynasty/check-start-browser.cjs` before Dynasty visual releases (and `node tools/dynasty/check-scope.cjs`: its
  stylesheets share the pk- prefix with the Pick'em and must stay scoped to the Dynasty's roots);
  a pack's cards revealed by rarity, Oct 29 2026: "The more rare the player, the more exciting the animation",
  `views/dynasty-open.js` `REVEAL`/`revealOf`, ◆ dealt to ♛ with the crown, rays, flash, sparks and confetti, verify
  `node tools/dynasty/check-reveal.cjs`):
  Evan's, Ryan Stewart's and Jayton's (Jayton added November 5, 2026 by the owner).
  `js/core/features.js` `DYNASTY` / `dynastyOpen()` / `dynastyKey()` hold it, by
  the member ids (`evan`, `jayton`) and Ryan Stewart's app-user id (`ryan-stewart`), never a typed name: the Daily Games case (`games.js`
  ONLY), the routes, `mayPlay()` (saving), who can be challenged and the board all go by them. Don't open it to anyone
  else unless he says so.
  Each profile's save rides on its board doc as `dy1[profileKey]`, its side of each battle as `dyb[profileKey][matchId]`;
  its Dynasty board, who can be challenged and the other side of a battle read `daily.LB.raw` (`others()`, `list()`),
  never `LB.all` (that only finds your own saved copies, as Keepfall does). Its coins come from the Daily Games' results
  on your board docs (`earnedOf`). The kit checks "Gridiron Dynasty…" (`js/core/checks-dynasty.js`) cover it.

Jayton's admin and Rivals access (November 5, 2026): the owner requested Jayton become an admin and receive
Rivals access with unlimited coins. `core/lay.js` `ADMINS` includes his existing member id `jayton`, allowing
him to enter, edit or remove any member's leg even after closing. `features.coinsUnlimited('m_jayton')`
gives his Rivals wallet unlimited spending; Infinity is computed for display, never saved, and purchases leave
his existing credits/spending intact. Evan and Ryan Stewart keep their existing unlimited packs. Owner-only
tools and Rivals pilots still use `data.isOwner()`; Jayton is not an owner. Verify `node tools/dynasty/check-access.cjs`.

## Keepfall asset refresh: preserve current progress

Keepfall daily attack limit (November 5, 2026; owner-profile pilot per AGENTS.md):
`core/realm.js` `dailyAttackLimited()` uses `data.isOwner()`. One attack total per local calendar day,
across computer and player realms. The first valid troop or hero deployment spends the attempt;
scouting and leaving before deployment are free. Quitting, losing or reloading after deployment counts.
Existing `bt` raid-day entries persist immediately and merge across saved copies of the same profile;
no new save schema or progress reset. A battle crossing midnight counts on the day it started.
Other profiles retain their existing attack behavior. Run `node tools/realm/check-daily-attacks.cjs`
and `node tools/realm/check-pvp.cjs` for the limit, persistence, profile boundaries and raid flow.

Evan approved upgrading the existing Keepfall in phases using the Unity assets
in D:\Unity\My project\Assets. Preserve every player's current progress.
Art imports must keep existing building IDs, footprints, levels, balances,
training queues/timers, armies, heroes, hatchery species/colors, trophies and
raid history. Keep the current gg-v3-fr1 profile keys, fr3 remote records and
gridiron-hub-v3 reset marker. A graphics release must never start a new season
or reset a realm. Any later schema change needs a versioned, repeatable migration
with a preserved original save and tests for members, app users and guests.

No computer raids (Nov 1 2026, Evan: "Remove cpu raids in Keepfall game mode"): the computer's realms never raid a
player's realm. `core/realm-battle.js` `defend()` plays nothing and the screen never calls it (no "While you were away");
players still attack the computer's realms, the example raids stay (nothing taken), and raids already on a realm's record
(df) stay in the Chronicle with their replays. `playRaids` is the old engine, for the checks alone. The kit check
"Keepfall: no computer raids…" covers it.

Player raids (Nov 5 2026, Evan: "Players should have the option to attack other player's bases in Keepfall, not just cpu
bases"; he chose everyone): Attack lists "Players' realms" above the computer's (`core/realm.js` `playerTargets`, by the
scoreboard rule via `visitable`); Scout and Attack take `p:<profile key>` (`isPvp`, `playerRealm`). A phone writes only its
own board doc, so a raid is posted, not delivered: the raider's `rd` record (vs `p:<key>`, `ls`/`lb` what it took from
storage and from each mine/brewery pile, `by`/`bw` house and name, its replay) rides on the raider's save
(`finishPlayerRaid`); the raided realm takes it off itself on its next sync (`takeIncoming` -> `takeRaid`, into `df`, with
a toast and the Chronicle's Watch), each once (`pw[raider]`, the newest taken), a forged take capped at `LOOT_CAP`. A raider
sees posted raids already taken off. Both Castles at 3+, theirs at most a level above yours and `PVP_BELOW` (2) below,
one raid a day each (`bt`), a `PVP_TRUCE_H` (12h) truce after a lost star; loot is `lootOf`'s, the coffers never raided.
The computer's realms still never raid anyone. The kit check "Keepfall: raiding other players…" covers it; verify
`node tools/realm/check-pvp.cjs` (Attack list, Scout, a raid, the defender's take, toast and Chronicle in a real browser).

Keepfall is fully 3D (Evan, Oct 25 2026: "this game should be all 3d from here on out"): terrain and scenery
(views/realm-world.js), every building (realm-buildings.js, models/realm/world-v1 + buildings-v1), walls, soldiers,
villagers, guards, heroes and dragons are models. Never bring back building/army pictures or the painted landscape;
a missing model falls back to realm-models.js plain 3D geometry. Converters: tools/realm/convert-world.mjs and
convert-western.mjs. Reworked designs (Evan, Oct 26 2026: "The low level buildings need more detail. They are too small
and hard to tell what they are"): views/realm-lowlevel.js rebuilds the low stages (and the later ones that would
otherwise look smaller) from those models' own materials and meshes, each filling its lot round a landmark (mine wheel,
copper kettle, gold dome, cask door, pavilion, dragon horns, cauldron gantry; the Barracks' tower over a drill yard).
realm-buildings.js swaps them in only when that stage's imported model loaded, so the plain-3D fallback still stands. Verify tools/realm/check-buildings-browser.cjs, check-world.cjs, check-ui-3d.cjs and
check-spread.cjs before Keepfall visual releases.

The country round the lot (Evan, Oct 26 2026: "They should not overlap unless it is natural looking") is laid
out through realm-world.js roomOf(): every piece has a footprint (FOOT, from the world-v1 manifest) and goes only
where it has room; only natural meetings are allowed (tree crowns, undergrowth under trees and against walls, fence
rails, the ruined keep's walls). A new scenery model needs its FOOT entry; check-world.cjs asserts no faults.

## Rivals refresh (October 30, 2026)

The owner approved the card-game redesign after asking for easier navigation, better cards and more enjoyable play.
The visible name is Gridiron Rivals; keep the existing `dynasty` routes, collection IDs, save keys and access boundary.
Four labeled tabs (Play, Cards, Decks, Packs) replace the five icon-only tabs; Menu is in the header. Keep the title
screen and pack-opening flow. Collectible cards use clear portraits and names; original scans stay in card details.
Matches show readable game pieces and inline attacks. Rules v3: signature attacks spend one matching energy and Juke
reduces signature damage by 30. Preserve v1/v2/v3 saved matches and unversioned defaults.
Air Raid and Ground Control presets only use owned cards; no collection reset or free-card grant.
Rarity finishes follow the owner's card references: type-tinted silver Common, violet/cyan Epic,
illuminated gold Legendary, and prismatic cosmic Mythic (Rare retired Nov 2 2026). Keep the name/HP header and framed artwork readable.
`dynasty-rarity.css` and `img/rivals/` own the materials; `dynasty-foil.js` adds reflections in details and reveals.
Collection previews stay still, with reduced-motion support. Verify `check-card-layout.cjs`.
Mythic foil (Nov 1 2026, Evan, with a holographic foil picture: "Use the attached for a background picture for the special
cards, the highest rarity only"): Mythic cards alone wear `img/rivals/mythic-holo-v1.webp` behind the player in place of the
tinted plasma (team mark, nickname and streaks stay on top) and as the card face behind the frame (`dynasty-rarity.css`).
Battle pieces keep their light faces.
Epic purple (Nov 2 2026, Evan, with a purple brushwork picture: "Use the purple background for cards with an epic rarity in
rivals"): Epic cards wear `img/rivals/epic-purple-v1.webp` the same way, behind the player in place of the tinted plasma and
as the card face behind the frame, rules on opaque lilac panels (`dynasty-rarity.css`).
Legendary gold (Nov 2 2026, Evan, with a gold-leaf picture: "Use the gold for legendary"): Legendary cards wear
`img/rivals/legendary-gold-v1.webp` the same way, name and rules on ivory panels.
One card a player (Nov 2 2026, Evan: "There should be no two cards for the same player. A player needs to fall into one of the
following categories: common (79 overall or less. Use the current card design), epic (80-89), legendary (90-95), mythic (96+)";
he chose each player's best card): `core/dynasty.js` `setData` keeps each player's highest-OVR card in `CARDS`, the rest go in
`ALIAS` (old id -> kept id) but stay in `BY_ID` so old battles replay; `rarityOf(ovr)` alone sets the rarity (`SCALE`), Rare is
retired, and the mark (so the reveal) is the rarity's (◆ / ◆◆◆ / ◆◆◆◆ / ★, ♛ Legends). `fold()` (run by `clean()` and `mine()`,
repeatable) turns a save's retired copies into copies of the kept card (collection, deck, new marks, latest pulls; the deck is
rebuilt only if that makes it illegal); this phone keeps the save as it was once in `gg-dy1-<key>-premerge`. Packs' 'live' pool is
every active player (any series but Legends). Battles: rules v5 (`B.RULES_VERSION`) make every player card a Basic (`stageOf`,
`basicIn(id, v)`; nothing evolves); v1-v4 matches keep their Gameday/Prime upgrades. The kit check "Gridiron Rivals: one card a
player keeps every save whole…" covers the fold.
Frames by rarity (Nov 2 2026, Evan: "the common player cards should be bland with no effects, and the legendary should be glowing
with gradients and sparkles"): `dynasty-rarity.css` (end): Common flat matte; Epic a violet glow and three sparkles; Legendary a gold
halo, a conic gold ring and six sparkles; Mythic a rainbow ring (`--ring-a`), a prismatic halo and eight sparkles. They move only
up close or on the reveal, never in the binder or with reduced motion.
Team backgrounds (October 30, 2026): the owner replaced hometown photos with electric sports-poster graphics,
inspired by his Ravens/Vikings examples. Every franchise uses its own local logo, team colors, nickname, plasma
texture and angled accents (`views/dynasty-team-scenes.js`, `img/rivals/team-graphics-v2/`).
Use the card's team, including historical series, in collectible faces, team Stadiums and battle cards.
Rarity still controls the frame/foil; portraits and readable game panels stay separate. Keep unknown-team and
failed-portrait fallbacks. Artwork loads/caches on demand. The Rivals Menu links the artwork credits page;
logo provenance is in `sources.json` and the generated texture prompt in `tools/dynasty/team-graphics-prompt.txt`.
Verify `node tools/dynasty/check-team-scenes.cjs` with card-layout and existing Dynasty checks.
Card-table battles (Oct 30 2026, the owner: "The gameplay is far too confusing. I want it to include the cards that are
in play laid out and the available cards in your hand are spread out at the bottom. Clicking on each card will show the
attacks and allow the player to choose which one or put the card back down. Energy is automatically added to the cards
each round"; everyone who has Rivals gets it): `views/dynasty-battle.js` lays both lineups out as cards on the felt and
fans the whole hand along the foot (sized by screen height so felt, hand and bar fit a phone). Tapping any card opens
its details sheet (Nov 5 2026, Evan: "Clicking a card in the rivals gameplay should bring up a detailed screen similar to
[Card details]. Remove the other screen entirely containing the start with him and put back options"; everyone):
`focusSheetHTML`/`syncFocus` in `views/dynasty-battle.js`, the white `pk-sheet db-focus`: the collectible card, its
HP/energy on the table, then what it can do now (your active player's plays as buttons with cost, damage and what's still
missing, Send in / Switch out, a hand card's play, setup's lineup choices; a lineup is suggested), then its battle side
(`battleHTML`). No lifted-card overlay, no Put back: closing the sheet (X, swipe, Back) sets the card down; a move closes
it; it refreshes in place as the match changes. Hand
indexes stay the cards' identity, so duplicates stay apart.
Card preview (Nov 6 2026, Evan, with a Pokémon TCG Pocket screenshot: "When a card is selected in game, this should be the
preview screen for the player to decide whether to use one of their attacks, retreat and switch with another card, or do
nothing (click outside of the card which sets it back down)"; the Rivals group): the white details sheet became
`previewHTML`, a transparent full-height `pk-sheet db-focus db-preview` over a dimmed table: the card enlarged, an HP/energy
tab above it, your active player's plays as glowing banners covering its printed attacks (cost, name, damage, effect or what's
missing; disabled ones grey), a Retreat bar with its cost (one bench player: switches; more: choose), a bench player's Send in,
a hand card's play, setup's lineup choices. A tap anywhere outside the card and its buttons, Escape, a swipe or Back sets it
down; Details opens the old card sheet (`detail`, `battleHTML`) over it. `check-rivals-battle.cjs` covers it. New matches (solo and friend) use rules v4
(`B.RULES_VERSION`): the turn's energy attaches itself as the turn starts (`autoEnergy`: the active player while it
helps his signature play, else the bench player it brings nearest his; after a knockout, the one sent in). A v1-v3
match keeps attaching by hand (Give energy on the lifted card).
Deck piles (Nov 6 2026, Evan, with a Pokémon TCG Pocket screenshot: "place the rest of the players deck face down on the
table"; the Rivals group via `tableOpen()`): `views/dynasty-battle.js` `deckPileHTML` lays each side's remaining deck on the
felt as a stack of the printed back (`card-back-v1.webp`), yours right of your active player, theirs left of theirs, its edges
thinning as it runs down and its count on a chip. Yours opens the deck sheet (contents, never the order) and replaces the old
"in deck" button; theirs is a count only. Display only: no rules or save changes. `check-table.cjs` covers counts and the sheet.
Solo is a 30-game ladder against the computer (Oct 30 2026, the owner: "focused on games against the cpu getting
increasingly difficult. The beginning stage should be very easily ... around 15-20 games in there is a noticeable
difference, where strategy must be applied to win"): `core/dynasty-solo.js` `STAGES` g1-g30 in six tiers, each won
game unlocking the next (progress is the save's Solo wins, `s.so.g<n>`). Early decks are low-rated and weak to your
deck's main type and the computer slips; from game 16 (Pro) decks counter your main type and the computer plays
Trainers, switches and hunts knockouts (`skillOf`); Legends from 22. A win pays `D.ladderPay(n)` (double the first
time, packs every fifth game). Keep the twelve earlier opponents readable so an old battle still finishes.
Resolved play events drive the skippable stadium scenes; animations never submit moves or resolve damage.
Queue opponent scenes while a details sheet is open; clear presentation on profile changes or leaving the battle.
The shared card reverse is the owner's printed back (Nov 1 2026, Evan: "Use the attached for the back of the cards"):
navy frame, blue/teal shards, the football, mirrored GRIDIRON RIVALS wordmarks (`img/rivals/card-back-v1.webp`, built from
`tools/dynasty/src/card-back-source.png` by `tools/dynasty/card_back.py`; a changed back gets a new version).
The case's booklet matches the pastel start screen, floating cards and yellow/blue logo (`dynasty-book-v4`);
the disc matches the cover (Oct 31 2026, Evan: "Change the disc to match the design of the front"): the cover's
holographic foil rim and gold bevel, its royal-blue rayed face, its gold logo and glowing football, Trading Card Game
round the foot, the clear hole unchanged (`dynasty-disc-v4`, built from the cover by `tools/dynasty/disc_v4.py`).
Foil packs (Oct 31 2026, Evan, with mock-ups of the case's cover as foil packs: "Make 3 standard packs, the ones that cost
more will have a brighter, more detailed design"): the Standard, Team and Premium Packs (`views/dynasty-packs.js` FOIL) wear a
crinkled holographic wrapper round a framed card window, the cover's logo at its head, a swirl of light round the cover's
football (`views/dynasty-art-foil.js` helpers; designs in `dynasty-art-std/team/prem.js`, viewBox 0 0 86 114). Brighter and
richer by price: Standard calm silver foil and a dark frame; Team brighter foil, gold frame, rings and rays; Premium rainbow
foil that shifts, neon frame and glow, stacked cards, sparkles. `tools/dynasty/pack_art.py` builds `img/rivals/packs/`
(foil, ball, logo-<kind>) from the cover. Gameday, Legends and the Starter Pack keep their designs. Prices and odds unchanged.
Copies stack in the binder (Nov 2 2026, Evan: "If a user has more than one player card, should stack in the cards screen
with a number in the corner showing how many total"): `views/dynasty.js` `stackHTML`, the printed back peeking out behind
(one layer for two copies, two for more) and a ×N badge at the top-left (`dynasty-rivals-hub.css` `.pk-stack`, which keeps
content-visibility so the binder stays fast). Collections pay more packs (same day: "Completing collections rewards the user
with more packs"): `core/dynasty.js` `BONUS` joins every set's reward; a set claimed earlier got its bonus once (`kit4`, `topUp`).
Three packs on sale (Nov 2 2026, Evan: "There should only be 3 available packs. The standard daily packs that can be purchased
for coins and one free pack a day. A team pack that allows a specific team but is less items. And an epic pack that can be
earned through solo games, rewards, and a premium coin cost. A pack should never have the same item twice"): `PACK_ORDER` is
std, team, prem. Standard (1,000 coins, the daily free pack) 5 cards; Team (1,200) 3 cards of the team picked; the Epic Pack
(id `prem`, 5,000) every card Epic or better, also from Solo ladder milestones and collection rewards. Gameday and Legends
are `retired`: never sold or opened, and `clean()`/`addPacks` turn one held into Epic Packs (`RETIRED`). `drawPack` never repeats
a card or a player in one pack. The kit check "three packs on sale…" covers it.
Player pages (Nov 2 2026, Evan, with MLB The Show's player screens: "Remove the real cards section. Expand on the players
stats. Take inspiration from the attached mlb the show stats page"): a card up close shows no real cards; under it
`views/dynasty-stats.js` `pageHTML` draws the player's page: position, number badge and name in his team's colours, a bio grid
(rarity, series, experience, height, weight, age, college, draft), and tabs: Attributes (the card's ratings as tall bars on
0/50/99, coloured by tier, and his ranks at his position this season), Stats (this season and last, the position's full
table) and Games (his last five). Bio and tables come from `data/dynasty-stats-v1.json`, built by `tools/dynasty/stats.py` from
nflverse (rebuild it alone as the weeks go by; it never touches `data/dynasty.json`'s ratings). The kit check "a card up close
is the player's page…" covers it.
Card details retain standard 63:88 proportions; printed attacks and stats use compact spacing and smaller damage
numbers while keeping rarity frames, team scenery, portrait credits and small-card behavior intact.
Verify the existing Dynasty checks plus `check-rivals-rules.cjs`, `check-rivals-decks.cjs` and `check-rivals-battle.cjs`
(the kit check "Gridiron Rivals Solo ladder…" covers the ladder's decks, moves, unlocking and pay).
Action photos (Oct 31 2026, Evan: "Leave the headshot pictures for the common cards. For rare or higher, the photo should be
an action photo of the player with a background color to match the team", then "Where can we find live action pictures of
the players that would be used for trading cards? There should be a clean cutout of the player in game. Remove any headshot
of the legend players. All cards aside from the common 'basic' cards should have an action photo of them in their playing
days"): every Rare, Epic, Legendary and Mythic card, and every Legend's card, wears the player cut out in game, only him, on
the card's own team colours and graphic (`js/core/dynasty-action.js` ACTION, `img/dynasty/action/<key>-v3.webp` with
alpha, head `a:<key>`, class `is-action`). The photo is his own trading card's (the CardSight scans in `img/dynasty/real`:
newest base card, else his first card that is a game photo; `CARD_SKIP` leaves out painted, portrait and comic inserts,
`CARD` picks another), upscaled 4x (OpenCV EDSR) and cut out with rembg's BiRefNet portrait model plus Segment Anything so
teammates and opponents go; else a freely licensed Commons photo of him in uniform (`PICK`/`CROP`, credited with author,
licence and page, which the licences require; `COMMONS_FIRST` prefers it). Quality first (Nov 1 2026, Evan: "Ensure good
quality pictures are being used. The card scans might be too fuzzy"): the scans are only 160 x 225, so where a sharp (800+
px) Commons game photo of him alone in an NFL uniform exists it goes in `COMMONS_FIRST` (chosen by eye side by side with
the card's cut-out); the rest stay on their card's photo until larger CardSight scans arrive. Card details name the trading card a photo
comes from. Common cards keep their headshot; no Legend wears a headshot or Wikipedia lead photo (those are retired:
`dynasty-legends.js` PHOTO is no longer worn), a Legend without an action photo shows his number. Rebuild with
`tools/dynasty/action_photos.py build` (about 45 s a player on the CPU; `crops` for Commons framing), check the cut-outs
by eye, and give changed output a new `VERSION` (sw.js keeps pictures across releases). Sharper cut-outs need larger scans
from the owner's CardSight downloader. Cleaner cut-outs (Nov 1 2026, Evan: "There are some where the cropped image looks
weird or has other players in it"): Commons' `(cropped)` files are infobox crops, so prefer the whole original or a deeper
search of the photographers' game series (All-Pro Reels, Erik Drost); never a Legend's retired lead photo. A redone player gets
his own version in `REDO` (only he is rebuilt); `ALONE` skips Segment Anything where he is the only figure; `SAM_HINT` (box,
points on him and on the other, areas to clear) separates an overlapping teammate; `YEAR` fixes a photo's year; `CLEAR`
outlines what a card scan leaves on a cut-out (frame, lettering, another player) and a card's own band; `INK` paints an
autograph out by its ink's hue (Gale Sayers). `tools/dynasty/action_sweep.py` is the deeper search: `plan`/`names`/`sheets`
go through the game and camp categories of each player's teams' seasons (All-Pro Reels shoots every Washington game, Erik
Drost the Browns), the named photos first, then every game's thumbnails on numbered sheets to scan by jersey number; `view`
draws the tenths grid CROP and SAM_HINT fractions are read off; `flickr` lists each player's freely licensed Flickr photos
(`FLICKR_API_KEY` in the environment; `PICK` takes `flickr:<photo id>`, credited with the owner, licence and photo page).
Run the sweep on the owner's PC: a cloud session's shared address gets "retry in 10 minutes" from Commons' picture host
(upload.wikimedia.org) after a few dozen thumbnails, and Flickr's hosts are outside its network policy. Never run two
Commons fetchers at once there. The kit checks "Gridiron Rivals: no Legend wears a headshot…" and "Gridiron Rivals:
action photos…" cover it.

## Press Room questions (November 5, 2026)

Retired November 18, 2026 (above): adding is gone; his questions already added still show, read only.

Evan asked: "Add a section in the press room for me to manually add questions in and tie them to the manager that
asked." Under the featured week's "Questions from the press" (`js/views/press.js` `qsHTML`), Evan's phone
(`press.canAddQuestions()` = `data.isOwner()`) always shows the section with Add a question; the sheet (`openQuestion`)
picks the week, who asked (any member) and the question (plus an optional note). His own questions open that sheet
again to change or delete. Everyone sees them after the week's seeded questions (`press.questionsFor`); no one else can
add or change them. They ride on his board doc as `prq` (`{at, w: {weekKey: [{id, by, q, note?}]}}`, `core/press.js`
`saveQuestion`/`removeQuestion`, the freshest copy among his docs by `boardKey`: `addedOnBoard`), so no Firestore rules
change; dev hosts keep them in localStorage. The kit check "Press Room: questions added in the app…" covers it; verify
`node tools/press/check-questions.cjs`.

## Live league scores (October 30, 2026)

The owner asked for live scores in the app; everyone gets them. They live on the Scores tab (Oct 30 2026, the owner: "The
live league matchups should go in the scores tab and can be toggled between with the nfl matchups in the same fashion as
the pick em screen"): under its title, Pick'em's scoreboard buttons switch NFL and League (`js/views/live.js`, the
choice remembered as `gg-live-mode`); League (`js/views/live-league.js`) is this week's matchups, each side's live score
once its players kick off, and a game's sheet both lineups slot by slot. The top performers sit on League under the matchups (Nov 1 2026, the owner: "Move the top performers to the league
section of the scores tab"); NFL keeps the games and waiver wire, ESPN's feed runs on both, and a game box opens League's top
performers for that game. Matchup no longer lists "This week's games" (Oct 30
2026, the owner: "Remove this from the matchups tab"). `js/core/fantasy-live.js`
scores Yahoo's starters (`seasons[].rosters` slots, with `week`; BN/IR sit) from ESPN's box scores (`core/gameday.js`
`parseBox`, which also reads kickers, defenses and two-point conversions) in the league's own scoring. It is unofficial:
Yahoo's final (the sync) replaces it. Each side's projected total sits under its score (Oct 30 2026, the owner: "Add total
point projections"): Yahoo gives only the team's projection (schedule `pa`/`pb`, not moved by results), so
`fantasy-live.js` shares it among the starters (position and `data/nfl-players.json` relevance, `gameday.rankOf`) and
counts points scored plus each share for the time left in his game; before kickoff it is Yahoo's number. The shares go by
each player's own projection (Oct 31 2026, the owner: "The predictions in the app don't match the yahoo app. Update this more
often"): Yahoo's API has no player projections, so the sync stores Sleeper's (`seasons[].proj`, scaled to Yahoo's total in
`fantasy-live.js`), the sync runs hourly and every 15 minutes in game windows, the League screen refetches the league file
every 3 minutes, and Yahoo's own win chance (`wa`) shows while nothing has scored since its sync (`quietSince`). Each side's chance to win sits beside its score, green for the favourite and red
for the other (Oct 31 2026, the owner: "Add a percentage to the win probability for each matchup. Use green and red"):
`fantasy-live.js` `winChance()`, the projected margin against what's left to score; hidden once a game is over. The Yahoo sync also runs as each game-day window kicks off so the lineups are the
locked ones. The week's Matchup of the Week leads League's list in its own gold card (Oct 31 2026, the owner: "Be sure to highlight
the matchup of the week"): the league's vote (`week.leader`, as the Matchup tab), "Leading the vote" until kickoff locks it;
no card while nobody has voted. Verify `node tools/matchup/check-live-browser.cjs` and the kit check "Live league scores…".

## Home screen (October 30, 2026)

The owner asked: "Make the games tab the main home page of the app. The top should have a bold writing of today's date
and the bottom should be a grid style of all the different tabs. Kinda like how the apps are on my homepage." Everyone
gets it. Daily Games' root (`js/views/puzzles.js`) titles itself with today's date (weekday over month and day, `fitDate`
keeps it on one line) and ends with `appsHTML()`: every other tab as an app icon (`data-go-tab`, opened by `app.js`'s
`slideTo`; `updateBadges` lights their dots). While it shows, `html.is-home` hides the tab bar (`css/views/puzzles.css`);
every other screen keeps the bar. The apps wear the bar's theme, no colours of their own (Oct 30 2026, the owner: "Remove the
colors from the apps and use the navigation bar theme"; this replaced the coloured app squares in the bar too, so the bar is
plain outline/filled glyphs again, a house for Daily Games). Leaving and coming home the icons fly between the grid and the
bar. The shell owns this handoff (`core/home-navigation.js`): start after the destination loads, alongside the 240ms page
slide, then reconcile `html.is-home` and remove stand-ins when the visible route commits. Use only transform/opacity on
moving surfaces, without backdrop blur; reduced motion and clipped grids skip the flight. Hidden view mount/unmount
must not change the global bar. Rapid taps replace pending destinations; resize/backgrounding clears the transition.
A new tab needs its entry in `APPS` and its icon in the bar. Verify `node tools/puzzles/check-home-browser.cjs` and
`node tools/puzzles/check-home-transition.cjs` (slow loads, rapid taps, cancellation, resize, reduced motion and Back).

## Deploying

Rivals Home pilot (November 4, 2026, current AGENTS.md scope): `data.isOwner()` enables the new Home screen
and five labeled destinations for Evan only. `views/dynasty.js` keeps other profiles' Play-first hub and four tabs;
`css/views/dynasty-home.css` scopes its chrome to `.rh-home-enabled` and its home layout to `.is-home`.
The angled football banner leads to Battle, with Packs, Collection, My decks and How to play below; saved matches
and collection rewards use existing state and actions. No collection, balance, deck or battle schema changes.
The generated artwork is `img/rivals/home-battle-v1.webp`; its prompt is in `tools/dynasty/home-art.txt`.
`check-start-browser.cjs` covers phone/tablet sizes, reduced motion, keyboard access, navigation without save changes,
live profile switching and the existing game flows; `check-scope.cjs` includes the new stylesheet.

- Standing owner instruction (October 21, 2026): after completing and verifying requested changes,
  automatically commit and push them through the deployment process below. Evan will give feedback
  on each published update; do not wait for a separate push/deploy confirmation. Include only the
  completed task's changes, preserving unrelated work in progress. Ship to every user (the rule above).
- Work on branch `claude/17-0-game-mode`, then fast-forward `main` (the live site).
- Bump `CACHE` in `sw.js` on every deploy.


## Rivals owner table pilot (November 4, 2026)

Under the current AGENTS.md scope, `data.isOwner()` enables the hold/drag card table and cosmetics on Evan's
existing profile only. Other profiles keep the deployed presentation and v5 games. New owner solo matches
explicitly save rules v6; friend matches remain v5 and old v1-v5 records keep their exact rules and replay.
`core/dynasty-table.js` builds a separate 40-card solo deck from owned cards plus eight reusable match-playbook
Items (never added to the collection or pack pools). At least six players, at most two copies. `s.table` on the
existing save stores the deck, chosen finish and successful pack-open count; no balances or collection are reset.
Every defeated player counts once, including Legends; three KOs wins. An empty bench recruits a player from the
hand/deck, then the player chooses the promotion. A 100-turn stalemate is a draw. All or Nothing is an additional
heads-or-fail attack; the two existing attacks, automatic energy and signature costs remain.
`views/dynasty-table-touch.js` owns pointer holds, legal drops, hand scrolling and cancellation. Tap/keyboard
alternatives remain. Opponent face-up cards can be inspected; their hand and draw order remain hidden. Coin
presentation reveals already-resolved seeded results and never rerolls. Table finishes unlock from solo wins,
challenge 10, and five/twenty successful pack openings; equipment lives on the same profile save. Inspect the
Decks tab's Solo table panel or the finish button on the table. Use `node tools/dynasty/check-table.cjs` for pure
rules, offline real-touch browser interactions, full-match simulations, save round trips and profile boundaries;
keep the existing rules, decks, scope, start and reveal checks passing before deployment.

## Rivals solo boss ladder (November 5, 2026)

Current AGENTS.md scope: `data.isOwner()` / `dynasty.bossLadderOpen()` enables the card-led Solo ladder as
Evan's Battle landing screen. Ryan keeps the deployed Play hub and original Solo list/decks/rewards.
Keep `g1`–`g30`, existing wins and in-progress matches. A win unlocks the next stage; old cleared stages stay replayable.
`core/dynasty.js` `SOLO_BOSSES` selects Epic+ cards at 5, 10, 15, 20, 25 and 30. New owner boss matches save
`boss: {v: 2, card}` in their existing `gg-dys-<profile>` record. Their 40-card CPU deck contains two copies;
a stored opening seed deals the boss and its recorded setup fields that card. Rules v6 and replay stay unchanged.
November 5 follow-up: normal rows are compact numbered battles; only the six boss rows show player cards.
New boss rewards alternate: one Standard Pack at 5, one Epic Pack at 15/25, and the featured Epic-or-better player
at 10/20/30. `soloBossReward` is the shared schedule. v2 pays one prize instead of the old pack bonus plus a card;
coins and progression remain unchanged. Pending v1 boss saves retain their original card/pack rewards.
Only a winning, verified boss match earns its prize. Optional `bossRewards[stage]` receipts on the existing
Dynasty save prevent repeat grants, including after opening a pack, selling a card or aging beyond the recent-match
ledger. Existing receipts (including v1 card rewards on now-pack stages) stay claimed. Old fifth-stage matches
retain their original rewards; cleared stages without a receipt can be replayed for their new boss prize.
No automatic grants, balance resets, deck changes or progress reset during loading.
`css/views/dynasty-ladder.css` scopes the presentation; the existing card artwork is reused. Run
`node tools/dynasty/check-ladder.cjs` covers all six bosses, deck legality, real pack/card victories, v1/v2 saved
rewards, receipt round trips, unlocking, compact phone/tablet layouts, resume and profile boundaries, alongside
the existing rules/decks/scope/start/reveal/table checks.

## Rivals league preview (November 5, 2026)

Evan authorized the Gridiron Rivals case for every league member. Only Evan (`evan`), Jayton Hull
(`jayton`), Ryan Stewart (`ryan-stewart`) and Ryan Younggreen (`ryan-younggreen`) may play.
Other league members see a Coming Soon sticker and cannot open the game. Unselected profiles,
ordinary guests and other app users retain their previous shelf. `features.dynastyOpen()` and
`dynastyKey()` govern routes, saves and opponents; `gamesFor()` separately governs case visibility.
Profile changes close the case and cancel pending launches. This uses the existing local profile
selection, not verified per-person authentication. Preserve owner tools, pack/coin privileges and saves.
Verify `node --experimental-vm-modules tools/dynasty/check-preview.cjs` and the existing access checks.

## Rivals pack studio (November 7, 2026)

The four-profile `features.rivalsUpdated()` pack shelf shows four top available player cards above each pack,
ranked by OVR from the actual active pack pools (`views/dynasty-pack-preview.js`). These are possible pulls;
Team previews span teams until the existing purchase team picker. Browsing never changes odds, saves or balances.
The noninteractive preview cards move with the looping shelf; its duplicate copies stay hidden from screen readers.
Short landscape screens place the preview beside the pack. `img/rivals/pack-studio-v1.svg` supplies the original
red, silver and charcoal broadcast-studio backdrop; all styles stay inside the Rivals pack shop.
Verify `check-pack-preview.cjs`, `check-start-browser.cjs`, `check-preview.cjs`, `check-access.cjs`, `check-rollout.cjs`
and `check-scope.cjs` in `tools/dynasty`. The start check covers phone/tablet/landscape, keyboard/touch, reduced
motion, all four profiles and unchanged individual pack/coin privileges.

Pack update: Standard and Starter cap at Epic (including Standard trainers); Team caps at Legendary. Mythic pulls are exclusive to Epic packs. Removed odds flow to the highest allowed tier. Preview groups rotate through the top 12 eligible players per stable profile on each Packs visit, stored separately from gameplay saves. Existing collections are unchanged.

