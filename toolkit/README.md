# Cyber RPG Guide — Update Toolkit

Builds and updates the whole guide site from a Cyber RPG release: the site code, the database (items, units,
abilities, drops, recipes, job changes, Digimon, boxes, Fame / class-point / base-stat / Gold Bar sources, portals,
shops, monster locations), icons, text archive and changelog. It also writes a report of what changed and what to review.

## What's new in 1.1

- **Boxes.** Box of Time, Jewel Box, War Supplies and every other "use for a random reward" item. Each lists its
  contents with chances and the bosses that drop it (`data/boxes.json`, the *Boxes* page and item pages).
- **Farming tables.** Every place the script gives Fame, class points (Demigod Power, Honor, Devotion, Data), base
  stats, Gold Bars or Season Points, with the range it works in (`data/gains.json`).
- **Portals.** Every walk-in entrance with its requirements per realm, where it leads, what's inside and the refusal
  messages (`data/portals.json`).
- **Locations.** Monsters, NPCs, shops and portals are described relative to the teleport towns plus the Guild Union
  ("far north-east of Nature Village"). This also powers *Drop Table by Area* and *Shops by Town*.
- **No Known Source page.** Heroes and items nothing in the script gives.
- **Boss pages** now list their reward rolls, and items show a Fame price where the shop charges Fame.
- **The site itself ships with the toolkit** (`site_template/`), so a lost or broken site can be rebuilt from scratch.
- **Fix:** script strings now use the dev map's own `war3map.wts`. 1.0 mixed in release-map string numbers, which
  could show the wrong text for some messages and hidden-hero names.

## Requirements

- Python 3.9+
- Pillow: `pip install -r requirements.txt`

## Site files: who owns what

| Files | Owner | On every run |
|---|---|---|
| `index.html`, `css/`, `js/`, `img/noicon.svg`, `img/favicon.svg`, `README.md` | toolkit (`site_template/`) | overwritten |
| `data/`, `icons/`, `img/minimap.webp` | toolkit (extracted) | regenerated |
| `guide/*.html` | **you** | copied only if missing; `--refresh-guides` overwrites them with the template versions |

To change the site's look or code, edit `site_template/` (not the copy in `docs/`), otherwise the next run undoes it.
To change guide text, edit `docs/guide/*.html` directly.

To build a brand-new site, point `--site` at an empty folder.

## Recommended repository layout

```
your-repo/
├── docs/            ← the guide site (contents of cyber-rpg-guide.zip); GitHub Pages serves this folder
├── toolkit/         ← this folder
└── .gitignore       ← keeps map files out of git (see below)
```

In GitHub: **Settings → Pages → Deploy from a branch → `main` / `/docs`**.

> Do **not** commit the map files. They are ~450 MB (GitHub rejects files over 100 MB), and the dev build is
> devoltz's private source. Keep them outside the repo or in a git-ignored folder like `maps/`.

## Updating for a new release

You need two files from the **same version**:

| File | Why |
|---|---|
| **Release map** (`.w3x`) | Names, stats, tooltips, icons, minimap. Must be the SLK-optimized release build. |
| **Dev map** (`.w3x`) **or** its `war3map.j` | Readable script: drops, rewards, recipes, job changes, bosses. The release script is obfuscated and cannot be used. |
| *(optional)* devoltz's `releases/` folder | Release notes for the Changelog page. |

Files renamed to `.txt` work too.

```bash
cd toolkit
python update.py \
  --map  "../maps/Cyber_RPG_7.907_Reforged.w3x" \
  --dev  "../maps/Cyber_RPG_7.907_Reforged_dev.w3x" \
  --releases "../maps/cyber port/releases" \
  --site ../docs
```

It takes about 30 seconds. Then:

1. **Read `update_report.md`** (see below).
2. **Preview locally:** `cd ../docs && python -m http.server` → open http://localhost:8000.
3. **Update hand-written guide pages** if the report or release notes call for it (`docs/guide/*.html`).
4. **Commit and push.** GitHub Pages republishes within a minute or two.

### Options

| Option | Use |
|---|---|
| `--dev war3map.j --dev-version "7.907 F2"` | Use a plain script file; give its version, because a `.j` file can't report one. |
| `--skip-icons` | Reuse existing icons (faster when you are re-running after a fix). |
| `--refresh-guides` | Replace `guide/*.html` with the toolkit's versions (your edits are lost). |
| `--report path.md` | Where to write the report (default `./update_report.md`). |
| `--rules path.json` | Alternative rules file (default `config/rules.json`). |

## What is automatic and what is not

**Automatic** (overwritten on every run):
- everything in `docs/data/`
- `docs/icons/`
- `docs/img/minimap.webp`
- the version label on the home page and in the footer
- the "Notes are available up to …" line on the Changelog page
- the world-map coordinate bounds in `js/app.js` (in case the map is resized)

**Manual:** the guide pages in `docs/guide/*.html`. The report helps you find what to change:

| Report section | What to do |
|---|---|
| **Health checks** | ⚠ means part of the script could not be read. Don't publish until it's resolved (see below). |
| **Version mismatch banner** | The release and dev files are different versions. Fine for a quick update; drop rates may be off. |
| **Guide references to removed items/units** | Fix or remove the `data-i="…"` / `data-u="…"` tags in the named page. |
| **Commands no guide page mentions** | New player-facing commands → add to `guide/commands.html`. Aliases and test commands can be ignored, or added to `command_ignore_regex` in `config/rules.json`. |
| **Commands the map no longer registers** | Remove them from the guide. |
| **What changed since the last build** | Added, removed and renamed items, units and abilities. Use it to spot new content worth a guide section. |

Also re-check numbers written into guide pages (Fame gates, sponsor table, Season Point thresholds, awakening
requirements) against devoltz's release notes. The toolkit cannot detect changes to prose.

## When something breaks

The toolkit reads the script by recognising the function names the map uses. If a release renames or
restructures them, the matching health check fails:

| Failing check | Script pattern it relies on | Where to adjust |
|---|---|---|
| `drop_calls_parsed` | `call CDrop…(chance, 'item', 'unit', …)`, `HellDraDrop…` | `DROP_CALL` in `cyberguide/script.py` |
| `recipes` | `call MixItem000N__MixItemK(…, 'result')` | `RECIPE` in `cyberguide/script.py` |
| `job_routes` | `RABBIT_HeroJobChange`, `JobChangeNNNN___…`, `SoliderChange8000…`, `BanGodChange…` | `JOB_HELPER` in `cyberguide/script.py`, `job_change_labels` in `config/rules.json` |
| `digimon_steps` | `call RegisterDigi(…)` | `DIGI` in `cyberguide/script.py` |
| `raid_groups` | `set RaidBossItemK = N` | `Script.raid_groups()` |
| `act_bosses_found` | `CDrop04__Act{n}BossItemCreate` | `act_boss_reward_function`, `act_count` in `config/rules.json` |
| `placed_units` | `CreateNeutralHostile` / `CreateUnitsForPlayerN` | `Script.placements()` |
| `boxes` | `if ( GetItemTypeId(GetManipulatedItem()) == 'X' )` blocks inside a use-item trigger | `extras.boxes()` |
| `gains` | Lumber adjustments, `udg_Hero_Skill`, `udg_Hero_Gold`, `nSeasonPoint`, `ModifyHeroStat` | `GAIN` in `cyberguide/extras.py` |
| `portals` | `TriggerRegisterEnterRectSimple` + `SetUnitPosition(… gg_rct_X)` | `extras.portals()` |
| `towns` | teleport dialog buttons (`udg_DalogB`) → destination rects | `extras.towns()`, `extra_landmarks` in rules |
| "not SLK-optimized" error | `Units\*.slk` inside the map | Ask for the SLK-optimized release build |

Most things that need routine tweaks are in **`config/rules.json`**, with no code changes needed:

| Setting | Controls |
|---|---|
| `class_names` | Hero class names (by point value) |
| `function_labels` | Readable names for reward sources, e.g. "Sponsor reward" |
| `job_change_labels`, `demigod_awakening`, `titan_change` | Job-change steps |
| `boss_name_regex` | Which units count as bosses |
| `text_exclude_regex` | Text kept out of the archive (save-code and password internals) |
| `command_ignore_regex` | Test/dev commands left out of the report |
| `extra_landmarks` | Extra named places for location text (centre of the listed units) |
| `portal_words` | Word replacements that make trigger names readable ("Don" → "Dungeon") |

Gifts hard-coded for specific player accounts (`PlayerBaseName == "…"`) are left out of drops and farming tables.

If you're stuck, send the new files and the report to Copilot (or whoever maintains this), along with this toolkit.

## Limitations

- Supports JASS maps (`war3map.j`), not Lua maps.
- The release map must be SLK-optimized, which is how Cyber RPG is currently shipped.
- Reads MPQ format 1 archives (all Warcraft III maps).
- Standard Blizzard icons that aren't embedded in the map have no image; the site shows a placeholder.
- Hidden-quest and job conditions are translated from code automatically. A few may read technically.
- The save-code system and password commands are intentionally not extracted.

## Files

```
update.py               command-line entry point
config/rules.json       editable labels and patterns
cyberguide/mpq.py       MPQ archive reader (+ pkware.py decompression)
cyberguide/formats.py   SLK / INI / WTS / w3i / w3e parsers
cyberguide/objects.py   units, items, abilities from object data
cyberguide/script.py    script analysis (drops, recipes, jobs, Digimon, bosses, placements)
cyberguide/sources.py   turns script conditions into readable "how to obtain" text
cyberguide/export.py    writes data/*.json in the format js/app.js expects
cyberguide/assets.py    icons and minimap
cyberguide/texts.py     text archive
cyberguide/changelog.py release notes → changelog.json
cyberguide/sitepatch.py version labels, map bounds
cyberguide/report.py    health checks, diff, guide checks
```
