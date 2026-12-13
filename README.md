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

When you click **Save** in the CMS, it commits the change to GitHub. A GitHub Action
(`.github/workflows/deploy-hostinger.yml`) then runs `npm run build` and uploads the result to
Hostinger over FTP. The change is live about a minute later.

Videos are YouTube or Vimeo links (recommended: free, fast, no storage limits). You can also upload
small `.mp4` files directly.

## 1. Put the site online (Hostinger)

Works with any Hostinger web hosting plan (Premium, Business, Cloud).

1. **Add the domain in Hostinger:** hPanel → **Websites** → **Add website** → **Empty PHP/HTML website**
   (no WordPress or Website Builder) → `michalpopowicz.com`.
2. **Get the FTP details:** hPanel → your website → **Files → FTP Accounts**. Note the **FTP IP /
   hostname**, the **username**, and set or reset the **password**.
3. **Give them to GitHub:** in this repository → **Settings → Secrets and variables → Actions → New
   repository secret**. Add three secrets:
   - `FTP_SERVER`: the FTP hostname or IP
   - `FTP_USERNAME`: the FTP username
   - `FTP_PASSWORD`: the FTP password
4. **Deploy:** in this repository go to **Actions → Deploy to Hostinger → Run workflow**. Wait for
   the green tick, then check the site on Hostinger's temporary/preview address or your domain.
5. **Point the domain at Hostinger:** if the domain is registered elsewhere, change its nameservers
   to Hostinger's (`ns1.dns-parking.com`, `ns2.dns-parking.com`; hPanel shows the exact values), or
   set the A record to the IP shown in hPanel. Remove the old records that point to Framer.
   Then enable **SSL** in hPanel → **Security → SSL** (free).
6. Once the new site is live on your domain, cancel the Framer subscription.

Notes:

- The files are uploaded into `public_html/`. If Hostinger tells you to upload elsewhere, add a
  repository **variable** (Settings → Secrets and variables → Actions → *Variables*)
  `FTP_SERVER_DIR` with that folder, ending in `/`.
- `public/.htaccess` forces HTTPS, redirects `michalpopowicz.com` to `www.michalpopowicz.com` (like
  the old site), sets the 404 page and enables caching. If you prefer the address without `www`,
  change those lines and `siteUrl` in **Site settings**.
- Don't edit files directly in Hostinger's File Manager: the next deploy overwrites them. Change
  content in the CMS instead.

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
