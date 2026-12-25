# ThrowTop Site Reference

> For AI agents: read this file before editing the site. It is the project map,
> not a full design document. Keep it short and update it when the structure or
> release flow changes.

## Project Overview

This is the static website for `throwtop.dev`, hosted on GitHub Pages.

The site is intentionally small:

- A profile/sidebar with social links.
- Project cards, with screenshots for the featured ones.
- Blog posts.
- CS2 settings.
- PC/setup details.

The site also serves a personal PowerShell backup script. It is specific to the
owner's PC and is deliberately not listed on the site. The command is:

```powershell
irm throwtop.dev/backup | iex
```

Do not introduce alternate public backup URLs unless explicitly requested.
Breaking changes are acceptable when they keep the project cleaner.

## Project Layout

- `index.html` is the Vite HTML entrypoint. Keep it minimal.
- `src/data.js` contains editable site content: profile, links, projects, posts, settings, setup specs, and schema data.
- `blog/<slug>/index.html` is one static HTML page per post. `vite.config.js` picks them up automatically.
- `src/prerender-plugin.js` fills `<!--home-->`, `<!--header-->` and `<!--footer-->` in the HTML at build time, from `src/home.js` and `src/chrome.js`. These run in Node, so no DOM access there.
- `src/post.js` loads the styles and the optional background on posts and the 404 page.
- `src/idle-loop.js` runs both animated backgrounds and stops them after about 12 seconds without input.
- `src/highlight-plugin.js` highlights post code blocks with Shiki at build time. Write `<pre data-lang="c" data-mark="4">` with raw, unescaped code inside; `data-mark` (optional) highlights lines. Languages are `c` and `disasm`; add more to `langs` there.
- `ja11/index.html` and `src/ja11/` are the JA11 DAC equalizer at `/ja11`, with its own `ja11.css`. `core.js` is the protocol and maths; run `bun test src/ja11` after changing it. Protocol notes: `C:\custom\research\ja11\NOTES.md`.
- `beam/index.html` and `src/beam/` are the browser-to-browser file sender at `/beam`. `core.js` is the code and encryption (`bun test src/beam`), `link.js` the WebRTC connection and its protocol, `save.js` where files go. Files never pass a server. There is no relay on purpose (owner): show why it failed instead.
- `worker/` is the Cloudflare Worker that introduces the two browsers, on the route `throwtop.dev/beam/signal/*`. It has its own `package.json` and is not part of the site build. It has to stay on the free plan (owner). `bun run dev` there serves it to the site's dev and preview servers; `bun run deploy` publishes it, only when the owner asks.
- `404.html` is the not-found page GitHub Pages serves.
- `src/brand-icons.js` holds the inline SVG paths for the social links.
- `src/magnet-field.js` is the WebGL compass-needle background. A post opts in with `<canvas class="magnet-field" data-magnet-field>`.
- `src/main.js` owns the homepage's interactive behavior, including copy
  buttons and the Canvas 2D background.
- `src/styles.css` imports Tailwind v4 with `@import "tailwindcss"` and contains custom CSS. Fonts are self-hosted from the `@fontsource` packages: Barlow Semi Condensed for headings, Cascadia Code for labels.
- `public/` contains static files copied directly into the built site, including `CNAME`, `.nojekyll`, and images.
- `backup.ps1` is the readable source for the PowerShell backup script.
- `scripts/release-scripts.mjs` copies `backup.ps1` to `dist/backup`.
- `vite.config.js` registers `@tailwindcss/vite`.
- `.github/workflows/deploy.yml` builds the site and deploys `dist` with the official GitHub Pages actions.

Do not edit generated `dist/` output by hand.

## Build and Deploy

Local development:

```powershell
bun run dev
```

Production build:

```powershell
bun run build
```

The production build:

1. Runs Vite.
2. Compiles Tailwind v4 through the Vite plugin into minified hashed CSS.
3. Minifies and hashes JavaScript.
4. Copies `backup.ps1` to `dist/backup`.

GitHub Actions deploys on pushes to `main` using `.github/workflows/deploy.yml`.
The workflow uses current official action majors for checkout, Bun setup, Pages
configuration, artifact upload, and deployment. The repository Pages setting must
use GitHub Actions as the source for this to publish `dist`.

## Backup Script Release Flow

`backup.ps1` is the source of truth. It exists so the script opens naturally as a
PowerShell file in editors.

`dist/backup` is the published extensionless path. It must remain extensionless
because the public command is:

```powershell
irm throwtop.dev/backup | iex
```

After changing `backup.ps1`, run:

```powershell
bun run release:scripts
```

or run the full build:

```powershell
bun run build
```

Verify the script parses before committing script changes:

```powershell
pwsh -NoProfile -Command "[scriptblock]::Create((Get-Content -Raw .\backup.ps1)) | Out-Null"
```

## Editing Rules

- Keep the visual style close to the current site unless asked for redesign.
- Add or edit content in `src/data.js` when possible.
- Keep `index.html` as a small shell for Vite.
- Keep custom styling in `src/styles.css`.
- Do not add `tailwind.config.js` or PostCSS config unless a real Tailwind
  feature requires it. This project uses Tailwind v4's Vite plugin path.
- Avoid useless comments.
- Use ASCII in code and docs unless the existing content requires otherwise.
- Do not add legacy compatibility shims or root build-output workarounds.
- Do not support old deployment modes. Fix the deployment mode instead.
- Do not add new public script URLs unless requested.
- Do not touch `ra` unless the task specifically asks for it.

## Common Tasks

Add a project:

1. Edit `projects` in `src/data.js`.
2. Use `href` for a link card, or `image` plus `links` for a featured card. Screenshots go in `public/projects/`, post images in `public/blog/<slug>/`.
3. Run `bun run build`.

Add a blog post:

1. Copy an existing `blog/<slug>/index.html`, then change the title, meta tags and article.
2. Add it to `posts` in `src/data.js`.
3. Run `bun run build`.

Update setup or CS2 settings:

1. Edit `setup` or `cs2Settings` in `src/data.js`.
2. Run `bun run build`.

Update the backup script:

1. Edit `backup.ps1`.
2. Run the PowerShell parse check.
3. Run `bun run build`.
4. Confirm `backup.ps1` and `dist/backup` match.

## Current Caveats

- GitHub Pages must be set to GitHub Actions deployment. Do not add root
  publishing compatibility files to support legacy Pages mode.
- `ra` had an existing local modification before the Vite migration work. Treat
  it as unrelated unless explicitly asked.
