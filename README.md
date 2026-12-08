# AKB Producer

A browser-based AKB Producer management and story game.

## Run locally

Serve this directory over HTTP (ES modules do not run reliably from `file://`). For example:

```sh
npx serve .
```

Then open the local URL in a modern browser.

## GitHub Pages

The `main` branch deploys through the workflow in `.github/workflows/pages.yml`. The game uses relative asset paths so it can run at a project URL.

## Data and assets

The game stores player progress in the browser. The repository does not include local saves, generated playtest reports, or handoff files.
