# WC3 Map Guides

Complete player guides for Warcraft III custom maps. Every guide is generated straight from the map file, so it covers classes, items, drop tables, bosses and maps without anything copied out by hand.

**🌐 Live site: https://ludwigthron.github.io/wc3mapguides/**

## Guides

| Guide | Map version | Authors | Link |
|---|---|---|---|
| **Cyber RPG** | 7.906 F13 | Rabbit & Soulsangdi, ported by devoltz | [Open guide →](https://ludwigthron.github.io/wc3mapguides/cyber-rpg/) |

## What's in a guide

Taking Cyber RPG as the example:

- **Classes & skills**: every job line, with job-change routes, required items and skills
- **Items, recipes and set items**: search and filter by grade and type, plus an item comparison
- **Drop tables**: base odds for each monster, and exact loot odds for treasure chests
- **Interactive map**: spawn points with realm and Act filters, and shareable deep links
- **Bosses**: world, raid and Dimension bosses, with party loot and damage profiles
- **Systems**: Fame and class points, pets and eggs, cards, the sponsor shop, awakenings, seasons and more
- **Changelog**: an automatic diff between map versions, next to the porter's patch notes

Every popup has its own link (`#item/<id>`, `#unit/<id>`, `#ability/<id>`), so you can share exactly what you are looking at.

## How it works

Each guide is a static site: a small `index.html`, plus a `data.json` that holds everything extracted from the map, one icon sprite and a few images. A build script reads the map's MPQ archive (object data, strings and the JASS script) and works out drop rolls, job-change graphs, loot tables and so on from the code itself. Nothing is entered by hand.

```
index.html          landing page (the GUIDES list)
cyber-rpg/          Cyber RPG guide
  index.html
  data.json
  icons.webp
  preview.jpg, minimap.jpg, terrain.jpg, favicon.png
  .nojekyll
```

## Updating a guide

1. Rebuild the guide from the new map version.
2. Replace the files in its folder (for example `cyber-rpg/`) with the new build.
3. Bump `version` and `updated` for that guide in the `GUIDES` list in the root `index.html`.

## Previewing locally

The guides load `data.json` with `fetch`, so they need a web server; opening the HTML file directly won't work:

```bash
python -m http.server 8000
```

Then open http://localhost:8000/.

## Credits

All map content (names, text, icons and art) belongs to the original map authors. These guides are fan-made and not affiliated with them or with Blizzard Entertainment.
