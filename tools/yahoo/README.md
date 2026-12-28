# Yahoo sync

`.github/workflows/yahoo-sync.yml` runs `sync.py` every hour, and every 15 minutes through the game-day windows
(Thursday night, Sunday, Sunday night, Monday night), and on every push to `main` (GitHub often starts scheduled
runs late or skips them), so the lineups the app scores live are the ones that locked and
Yahoo's projections and win chances stay close to Yahoo's app. It copies the league's final scores, next
games, team names and Yahoo's projections for the current week into `data/league.json`, along with every
team's roster, each rostered player's projection for the week (Sleeper's free projections: Yahoo's API projects only
the team's total, and the app shares that total out by them), the league's scoring settings, Yahoo's own points for
the players whose games are over (the app shows them in place of its count from ESPN) and the season's pickups, drops and trades, then commits
and publishes it (only when something changed). The app picks up
the new file on its next refresh, and standings, power rankings, playoff odds and the Matchup tab all
follow from it; the Live tab's owners and waiver wire go by the rosters, and the Draft tab lists the trades.

## One-time setup

1. **Make a Yahoo app.** Go to https://developer.yahoo.com/apps/create/ while signed in to the Yahoo
   account that's in the league.
   - Application name: `Gridiron Gangbang`
   - Homepage URL: `https://evanappenzeller-ui.github.io/gridiron-gangbang`
   - Redirect URI: `https://evanappenzeller-ui.github.io/gridiron-gangbang/yahoo.html`
   - OAuth client type: **Confidential Client**
   - API permissions: **Fantasy Sports - Read**
   Create it, and keep the **Client ID** and **Client Secret** it shows.
2. **Save the keys in GitHub.** In the repo, go to Settings > Secrets and variables > Actions > New
   repository secret. Add `YAHOO_CLIENT_ID` and `YAHOO_CLIENT_SECRET`.
3. **Get the sign-in link.** Go to Actions > Yahoo sync > Run workflow and leave the code blank. When the
   run finishes, open it: the summary has a Yahoo link.
4. **Connect.** Open the link and tap Agree. Yahoo sends you to the app's `yahoo.html` page, which shows
   the code with a Copy button. Run the workflow again with the code pasted in. It saves the login and
   syncs straight away. Yahoo's codes expire within minutes, so do this step promptly.

Since mid-2026 Yahoo only serves the Fantasy API to apps it has approved. Until an app is approved, every
request is refused with "This application is not authorized". Apply, or confirm the app's Client ID, at
https://sports.yahoo.com/developer/access/. While approval is pending, the runs pass with a "Waiting on
Yahoo" note and start syncing on their own once it comes through.

If the Yahoo app's redirect URI is ever something else, add a repository **variable** (not a secret),
`YAHOO_REDIRECT_URI`, with exactly the same value.

If the account has more than one NFL league and none is named like the league in `league.json`, add a
repository variable `YAHOO_LEAGUE_ID` with the number from the league's Yahoo address (`.../f1/123456`).

## Files

- `sync.py`: the sync. The top of the file explains its commands (`link`, `connect`, `sync`).
- `check-sync.py`: runs the sync against a stand-in Yahoo on a copy of the league file (rosters, moves,
  a second run changing nothing, Yahoo refusing the moves). Run it after changing `sync.py`.
- `check-points.py`: the scoring settings and player points against stand-ins for Yahoo and ESPN.
- `token.enc`: the Yahoo login, encrypted with the client secret. Delete it and reconnect to start over.
- `teams.json`: which Yahoo team is which manager, matched automatically once a season. Edit it if a
  match is ever wrong.
