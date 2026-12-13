# michalpopowicz.com

Portfolio website of Michał Popowicz, rebuilt from the Framer site as a fast static website with a
built-in CMS, so it can be hosted for free anywhere.

- **No monthly fees.** It's plain HTML/CSS. Hosting it on Cloudflare Pages, Netlify or GitHub Pages is free.
- **CMS at `/admin`.** Edit texts, swap videos and images, and add or remove projects in the browser.
- **Your content lives in this repository** as plain JSON files in `content/`. Nothing is locked into a vendor.

## How it works

```
content/            ← all text & settings (edited by the CMS)
  settings.json     ← phone, e-mail, menu, footer, client logos
  pages/*.json      ← one file per page (home, wizerunek, motion, youtube, kontakt, …)
  works/*.json      ← one file per portfolio project → /works/<file-name>
public/
  uploads/          ← images & videos uploaded through the CMS
  admin/            ← the CMS (Sveltia CMS) and its config.yml
src/
  build.mjs         ← turns content/ into HTML in dist/
  styles.css, main.js
```

When you click **Save** in the CMS, it commits the change to GitHub. Your host notices the commit,
runs `npm run build` and publishes the new version, usually within a minute.

Videos are YouTube or Vimeo links (recommended: free, fast, no storage limits). You can also upload
small `.mp4` files directly.

## 1. Put the site online (Cloudflare Pages, free)

1. Sign up at <https://dash.cloudflare.com> → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Pick this GitHub repository.
3. Build settings:
   - Framework preset: **None**
   - Build command: `npm run build`
   - Build output directory: `dist`
4. Click **Save and Deploy**. You'll get a `*.pages.dev` address to check everything.
5. **Custom domain:** in the project → **Custom domains** → add `www.michalpopowicz.com` (and
   `michalpopowicz.com`). Follow the DNS instructions; Cloudflare shows exactly which records to set
   at your domain registrar. Remove the old records that point to Framer.
6. Once the new site is live on your domain, you can cancel the Framer subscription.

> Prefer Netlify? "Add new site → Import from Git", choose this repo. `netlify.toml` already contains
> the build settings.

## 2. Edit content with the CMS

Open `https://www.michalpopowicz.com/admin/` (or `https://<project>.pages.dev/admin/`).

**First sign-in (one time):**

1. On GitHub go to **Settings → Developer settings → Personal access tokens → Fine-grained tokens →
   Generate new token**.
2. Name: `Website CMS`. Expiration: whatever you like (e.g. 1 year).
   Repository access: **Only select repositories** → this repository.
   Permissions → Repository permissions → **Contents: Read and write**.
3. Generate it and copy the token.
4. In the CMS choose **Sign In Using Access Token** and paste it. The browser remembers it.

**Everyday edits:**

| I want to… | Go to |
|---|---|
| Add a new project/video | **Projects** → **New** → fill title, paste YouTube link, tick where it should appear → **Save** |
| Change the order of projects | Edit the **Order** number (lower = earlier) |
| Hide a project | Tick **Hidden (draft)**, or untick where it appears |
| Change a hero video | **Pages** → page → **Hero** → **Video** (paste a YouTube/Vimeo link) |
| Replace a photo | Click the image field → upload a new one |
| Change prices | **Pages** → Film wizerunkowy / YouTube → **Pricing** |
| Phone, e-mail, menu, client logos | **Site settings** |

Text fields support simple formatting: `**bold**`, `*italic*`, `[link](https://…)`, an empty line
for a new paragraph, and lines starting with `- ` for bullet lists.

## Run locally (optional)

Requires [Node.js](https://nodejs.org) 18+. There are no dependencies to install.

```bash
npm run dev     # preview at http://localhost:4321 (rebuilds on refresh)
npm run build   # build into dist/
```

To edit content locally without GitHub, open `http://localhost:4321/admin/` in Chrome or Edge and
choose **Work with Local Repository**.
