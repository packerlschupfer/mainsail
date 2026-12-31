# Mainsail — Prusa Core One (Klipper) fork

Custom build of Mainsail for a Prusa Core One running Klipper, maintained by
**packerlschupfer**. This file documents what diverges from upstream so the fork stays
maintainable.

- **upstream:** `mainsail-crew/mainsail` (base branch `develop`)
- **origin:** `packerlschupfer/mainsail`
- **working branch:** `core-one`

## What this fork adds / changes (vs upstream)

| Area                                   | File(s)                                                                                                                                      | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Soft Abort button                      | `src/components/TheTopbar.vue`                                                                                                               | Topbar button (beside E-Stop, `warning`) emitting `machine.soft_abort` over the socket — out-of-band graceful abort (interrupts blocking PRINT_START heat/soak/mesh). Not a gcode macro.                                                                                                                                                                                                                                                                                                                                                 |
| Build Sheet panel                      | `src/components/panels/BuildSheetPanel.vue`                                                                                                  | Data-driven panel for the FW `[sheets]` extra (`printer.sheets`): button per sheet → `SET_SHEET NAME=`, active highlighted w/ Z offset, `SHEET_SAVE_Z`.                                                                                                                                                                                                                                                                                                                                                                                  |
| Fans panel                             | `src/components/panels/FansPanel.vue`                                                                                                        | All fans in one card (reuses `MiscellaneousSlider`); chamber `temperature_fan` gets Max/Min cap sliders driving `CHAMBER_FAN MAX=/MIN=` (reads `maxspeed`/`minspeed` vars). Min slider appears only once `minspeed` exists. Bounds enforce min≤max.                                                                                                                                                                                                                                                                                      |
| Print Mode panel                       | `src/components/panels/SafePrintPanel.vue`                                                                                                   | Live ON/OFF switch for the FW `SAFE_PRINT_MODE` toggle (reads `save_variables.variables.safe_print_mode`, emits `SAFE_PRINT_MODE VALUE=1/0`). ON forces `PHASE_STEP=0 OFFBED=0` on every PRINT_START. Gated on the save_variable existing.                                                                                                                                                                                                                                                                                               |
| Safe-Print topbar badge                | `src/components/TheTopbar.vue`                                                                                                               | Always-visible warning `v-chip` shown **only when** `save_variables.variables.safe_print_mode == 1` — the flag silently forces the legacy step/dir path and once cost a 5.5h print because nothing prominent surfaced it. Tooltip explains; click routes to the dashboard (Print Mode panel). Invisible in the normal OFF state.                                                                                                                                                                                                         |
| Filament Material panel + topbar badge | `src/components/panels/FilamentMaterialPanel.vue`, `src/components/TheTopbar.vue`                                                            | Material picker, load/unload/change, driven by the `filaments` printer object.                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Klippy CPU/RSS chart                   | `src/components/panels/Machine/SystemPanelKlippy.vue`, `src/store/server/klippyStats.ts`                                                     | Machine > System Loads, from Moonraker's `klippy_stats` (core-one fork). Outages are gaps, never 0.                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Misc panel de-dupe                     | `src/components/panels/MiscellaneousPanel.vue`                                                                                               | Filters fan types out of the Miscellaneous panel (fans now live in the Fans panel).                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Panel registration                     | `src/store/variables.ts`, `src/pages/Dashboard.vue`, `src/components/mixins/dashboard.ts`, `src/store/gui/getters.ts`, `src/locales/en.json` | `build-sheet` + `fans` + `safe-print` registered in `allDashboardPanels`, mapped in Dashboard.vue, icons in dashboard mixin, gated in `getAllPossiblePanels`, i18n strings.                                                                                                                                                                                                                                                                                                                                                              |
| Numeric input UX                       | `src/components/inputs/MiscellaneousSlider.vue`, `src/components/inputs/NumberInput.vue`                                                     | Unified commit model on both shared numeric inputs (fan/output % AND Machine/Extruder/PA/etc.): **Tab & Enter commit**, **click-away resets** (cancel a mistype), **Arrow Up/Down step + apply live** (debounced). A `tabCommitting` flag stops the post-Tab blur from clobbering the just-committed value. Original blur-commit was submitted upstream (PR #2554 / issue #2555) but **declined** (maintainer wanted blur=cancel, Tab=commit — except Tab didn't actually commit in their code); this is that intended model, fork-only. |
| PWA update mode                        | `vite.config.ts`, `src/components/TheServiceWorker.vue`                                                                                      | `registerType: 'prompt'` (was `autoUpdate`) so the old SW serves the full old app until the user clicks Update → clean reload (fixes stale-cache "viewer/heightmap won't open" after a deploy). +60s `registration.update()` poll.                                                                                                                                                                                                                                                                                                       |
| Release identity                       | `src/plugins/build-release_info.ts`                                                                                                          | `project_owner: 'packerlschupfer'` — **required**: Moonraker's web updater treats `release_info.json` owner as authoritative and overrides the configured `repo:`. Without it update_manager tracks upstream and would clobber this build.                                                                                                                                                                                                                                                                                               |

> Not in this repo: macro grouping/ordering, `hiddenMacros`, and the **ASA temperature preset**
> are Mainsail _runtime_ config stored in the Moonraker `mainsail` DB namespace (not fork code).
> Backups live in `~/Documents/ai/mainsail/backups/`.

## Versioning & release

**Policy (2026-11-14): a new version suffix, tag and release for every roll. A published tag is never moved.**
`2.20.0-core-one.1`, then `.2`, `.3`, …; a new upstream base restarts at `.1`. (Until 2026-11-14 a single tag was
force-moved per roll; `v2.19.0-core-one.1` is the last build of that scheme.)

tag == release title == `release_info.json` version, all with the leading `v`: Moonraker's web updater compares them for
equality. Never delete old releases, rollback downloads them by tag.

```
# set the version in package.json and in package-lock.json (2 places)
npm ci && npm run lint && npx vitest run && npm run build    # -> dist/mainsail.zip
unzip -t dist/mainsail.zip
T=v2.20.0-core-one.1
git tag "$T" && git push origin core-one "$T"
gh release create "$T" dist/mainsail.zip --repo packerlschupfer/mainsail --title "$T" --latest --notes "..."
```

The zip must be named `mainsail.zip` and be the only asset. Afterwards, compare the published sha256 with the local build.

## Deploy

Moonraker's updater (`[update_manager mainsail]`, `type: web`) deploys: the Update button in Mainsail. Automatic refresh is
off on the printer, so trigger `POST /machine/update/refresh?name=mainsail` after publishing. Moonraker refuses updates while
printing or paused. Confirm a deploy by hashing the served `assets/index-*.js` against the copy in the zip.

## Maintenance

- **Merge upstream release tags** (don't rebase), and take upstream's package files wholesale except for the version.
- **A clean merge is not a working merge.** The fork's own files never conflict, so upstream API changes break them silently
  (v2.20.0 removed `$socket.emit()` and renamed the getters). Grep them against removed APIs, then click every fork control.
- Node engine: see `package.json`.
