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
(`.github/workflows/build.yml`) runs `npm run build` and publishes the finished site to the
**`deploy`** branch. Hostinger is connected to that branch and pulls each new version automatically,
so the change is live about a minute later.

Videos are YouTube or Vimeo links (recommended: free, fast, no storage limits). You can also upload
small `.mp4` files directly.

## 1. Hosting (Hostinger)

The site runs on Hostinger web hosting, with Git auto-deployment from the `deploy` branch of this
repository (hPanel → website → **Advanced → Git**).

- Never edit the `deploy` branch by hand: it is rebuilt from `main` on every push.
- Don't edit files in Hostinger's File Manager either: the next deploy overwrites them. Change
  content in the CMS instead.
- `public/.htaccess` forces HTTPS, redirects `michalpopowicz.com` to `www.michalpopowicz.com` (like
  the old site), sets the 404 page and enables caching.
- **Domain:** michalpopowicz.com is registered outside Hostinger. Point it at Hostinger at your
  registrar: either change the nameservers to `ns1.dns-parking.com` and `ns2.dns-parking.com`, or set the
  `A` record of `@` and `www` to the IP shown in hPanel. Remove the old records that point to Framer,
  then enable free SSL in hPanel → **Security → SSL**. Cancel Framer once the site loads on your domain.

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
| Change a hero video / showreel | **Pages** → page → **Hero** → paste a YouTube/Vimeo link, or upload the `.mp4` (fastest) |
| Replace a photo | Click the image field → upload a new one |
| Change prices | **Pages** → Film wizerunkowy / YouTube → **Pricing** |
| Phone, e-mail, menu, client logos | **Site settings** |

**Showreel controls:** uploaded showreels play muted by default, with pause/play and sound on/off
buttons in the corner. The sound button appears only when the video has a sound track.

**Fastest showreels:** a video uploaded as an `.mp4` file plays from your own server and starts
almost instantly, while Vimeo/YouTube players take a few seconds to load. Download the original from
Vimeo (Vimeo → video → Download) and upload it in the **…or upload the showreel file** field. On
publish, GitHub automatically re-encodes it for the web (1080p, fast start), so the upload can be the
original export (up to ~90 MB).

In **Projects**, each project shows its video thumbnail (switch to the grid view for big
thumbnails), and the preview panel next to the editor has a link that opens the video.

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
