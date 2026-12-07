# Keepfall expansion

Keepfall is a medieval fantasy village game in Gridiron Hub. This owner-profile preview borrows patterns from [Clash of Clans' published game systems](https://support.supercell.com/clash-of-clans/en/game/index.html) while keeping Keepfall's names, art, economy, and rules. It brings in no Supercell assets, code, or account integration.

## Play the first expansion

| Pattern | Keepfall implementation | Where to try it |
| --- | --- | --- |
| Single-player map | **The Border March**: five distinct, progressively unlocked raid maps. Loaner troops, best stars and destruction, and free replays. No gold, ale, glory, daily raid attempts, army, or raid history are spent or changed. | Keepfall → Attack |
| Quick Train | Three editable army presets. Top up the army after accounting for ready and queued troops; review the entire cost before submitting. Unit unlocks, capacity, existing training time, and ale costs still apply. Presets are stored on this device. | Keepfall → Army → Quick Train |
| Layout editor | Save, preview, and restore three village arrangements. Only positions change. A newer building stays where it is; if it blocks a saved layout, applying the layout is refused before anything moves. | Your buildings → Base layouts |
| Achievements and event challenges | **Deeds & Contracts**: four tiers across each of four permanent achievements, plus two weekly raid contracts that rotate Monday at 00:00 UTC. Claim honorary badges without moving any resources. | Keepfall → Chronicle |

New layouts, deeds, and expeditions are additive to the existing realm record. Existing realms are not reset and the current balances, army, upgrades, dragon choices, and raid history remain in place. Ordinary raids and shared Keepfall remain as they were for every other profile. The owner preview uses existing profile selection; it does not introduce verified account authentication.

## Remaining systems

These are explicit follow-on gaps, not completed features.

1. **Troop research and hero loadouts.** Version combat and replay snapshots before unit levels, hero gear, pets/companions, activated abilities, or spells can affect raids. Keep old replays on their original rules and give the owner a migration-free test army first.
2. **Warbands and wars.** Add verified membership and roles, server-side permissions and results, then friendly challenges, donations, war opt-in, war layouts, practice/preparation, attack allowances, war results, and seasonal leagues. Avoid giving multiple clients authority to award the same loot.
3. **Second settlement and shared stronghold.** Use separate state, resources, and unlocks for an outpost. A shared stronghold needs an atomic contribution ledger and persistent district damage before group raid weekends are safe.
4. **Long-term progression.** Add ranked tiers, attack/defense logs and protection controls that build on existing raid behavior, a season track, limited-time events, and an earned-only trader and items. Do not introduce purchases or re-enable computer attacks on player villages as part of this pass.

See [Builder Base](https://support.supercell.com/clash-of-clans/en/articles/builder-base-the-basics-2.html), [Clan Capital](https://support.supercell.com/clash-of-clans/en/articles/what-is-the-clan-capital-3.html), and [Clan Games](https://support.supercell.com/clash-of-clans/en/articles/clan-games.html) for the design references.
