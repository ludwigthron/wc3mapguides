# Cyber RPG Guide

A static guide and database for the Warcraft III map **Cyber RPG 7.906** (English port by devoltz).

## Publish on GitHub Pages
1. Push this folder's contents to a repo, either at the root or in `/docs`.
2. Go to Settings → Pages → Deploy from branch → choose the branch and folder.

There is no build step. Local preview: `python -m http.server` and then open http://localhost:8000. Opening `index.html` directly will not work, because `fetch` needs a web server.

Data lives in `data/*.json`, the guide text in `guide/*.html`, and the icons in `icons/`.
