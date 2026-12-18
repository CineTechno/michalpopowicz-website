// Static site generator for michalpopowicz.com.
// Reads JSON from content/, renders HTML into dist/. No dependencies.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = path.join(ROOT, 'content');
const DIST = path.join(ROOT, 'dist');

const readJSON = (p) => JSON.parse(fs.readFileSync(path.join(CONTENT, p), 'utf8'));

// ---------- helpers ----------

const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Inline markdown: **bold**, *italic*, [text](url), <br>, <mark>.
function inline(s = '') {
  return esc(s)
    .replace(/&lt;br\s*\/?&gt;/g, '<br>')
    .replace(/&lt;(\/?)mark&gt;/g, '<$1mark>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
}

// Block markdown: paragraphs separated by blank lines, "- " bullet lists.
function md(s = '') {
  return String(s)
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.split('\n');
      if (lines.every((l) => /^\s*[-*]\s+/.test(l))) {
        return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*]\s+/, ''))}</li>`).join('')}</ul>`;
      }
      return `<p>${lines.map(inline).join('<br>')}</p>`;
    })
    .join('\n');
}

// Turn a YouTube / Vimeo URL (or an uploaded file) into something we can embed.
function parseVideo(url = '') {
  url = String(url).trim();
  if (!url) return null;
  let m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (m) return { type: 'youtube', id: m[1] };
  m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (m) return { type: 'vimeo', id: m[1] };
  if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) return { type: 'file', src: url };
  return null;
}

const ytThumb = (id) => `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;

// Still frames for Vimeo videos (shown instantly while the player loads), fetched once per build.
const vimeoPosters = new Map();
async function loadVimeoPoster(url) {
  const v = parseVideo(url);
  if (v?.type !== 'vimeo' || vimeoPosters.has(v.id)) return;
  try {
    const res = await fetch(`https://vimeo.com/api/oembed.json?url=https://vimeo.com/${v.id}&width=1920`, { signal: AbortSignal.timeout(8000) });
    vimeoPosters.set(v.id, res.ok ? (await res.json()).thumbnail_url || '' : '');
  } catch {
    vimeoPosters.set(v.id, ''); // offline build: no poster, the video still works
  }
}

// Click-to-play video: shows a thumbnail, loads the player only when clicked.
// `sizes` tells the browser how wide the thumbnail is shown, so small cards get a small image.
function videoPlayer(url, { thumbnail = '', title = '', sizes = '(max-width: 860px) 100vw, 50vw' } = {}) {
  const v = parseVideo(url);
  if (!v) return thumbnail ? `<img class="media-img" src="${esc(thumbnail)}" alt="${esc(title)}" loading="lazy">` : '';
  if (v.type === 'file') {
    return `<video class="media-file" src="${esc(v.src)}" ${thumbnail ? `poster="${esc(thumbnail)}"` : ''} controls playsinline preload="metadata"></video>`;
  }
  const embed =
    v.type === 'youtube'
      ? `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0&iv_load_policy=3`
      : `https://player.vimeo.com/video/${v.id}?autoplay=1`;
  const thumb = thumbnail || (v.type === 'youtube' ? ytThumb(v.id) : vimeoPosters.get(v.id) || '');
  // maxresdefault doesn't exist for every video; YouTube then serves a 120px grey placeholder.
  const hq = v.type === 'youtube' ? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` : '';
  const auto = hq && !thumbnail;
  const fallback = auto ? ` onload="if(this.naturalWidth<=120){this.srcset='';this.src='${hq}'}" onerror="this.onerror=null;this.srcset='';this.src='${hq}'"` : '';
  const srcset = auto ? ` srcset="${hq} 480w, ${esc(thumb)} 1280w" sizes="${esc(sizes)}"` : '';
  return `<button type="button" class="lite-video" data-embed="${esc(embed)}" data-host="${v.type}" aria-label="Odtwórz wideo${title ? `: ${esc(title)}` : ''}">
    ${thumb ? `<img src="${esc(thumb)}"${srcset} alt="" loading="lazy" decoding="async"${fallback}>` : ''}
    <span class="play" aria-hidden="true"><svg viewBox="0 0 68 48"><path d="M66.5 7.7a8.5 8.5 0 0 0-6-6C55.2.3 34 .3 34 .3s-21.2 0-26.5 1.4a8.5 8.5 0 0 0-6 6C.1 13 .1 24 .1 24s0 11 1.4 16.3a8.5 8.5 0 0 0 6 6c5.3 1.4 26.5 1.4 26.5 1.4s21.2 0 26.5-1.4a8.5 8.5 0 0 0 6-6C67.9 35 67.9 24 67.9 24s0-11-1.4-16.3z" fill="#212121" fill-opacity=".85"/><path d="M45 24 27 14v20" fill="#fff"/></svg></span>
  </button>`;
}

// Muted, looping background video (hero sections / showreels).
// A still frame is shown immediately; the player fades in once it is actually playing (see main.js).
function backgroundVideo(url, image = '') {
  const v = parseVideo(url);
  if (!v) return image ? `<img class="bg-media" src="${esc(image)}" alt="" fetchpriority="high">` : '';
  const poster = image || (v.type === 'vimeo' ? vimeoPosters.get(v.id) : v.type === 'youtube' ? ytThumb(v.id) : '');
  const posterImg = poster ? `<img class="bg-media bg-poster" src="${esc(poster)}" alt="" fetchpriority="high">` : '';
  if (v.type === 'vimeo') {
    return `${posterImg}<iframe class="bg-media bg-player" data-player="vimeo" src="https://player.vimeo.com/video/${v.id}?background=1&autoplay=1&loop=1&muted=1&autopause=0&dnt=1" allow="autoplay; fullscreen" title="Wideo w tle"></iframe>`;
  }
  if (v.type === 'youtube') {
    return `${posterImg}<iframe class="bg-media bg-player" data-player="youtube" src="https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&mute=1&loop=1&playlist=${v.id}&controls=0&rel=0&playsinline=1&modestbranding=1" allow="autoplay" title="Wideo w tle"></iframe>`;
  }
  // Self-hosted file: fastest option. The browser starts playing while it downloads.
  // Starts muted (browsers only autoplay muted video); visitors can pause it and turn the sound on.
  return `<video class="bg-media showreel" src="${esc(v.src)}" ${poster ? `poster="${esc(poster)}"` : ''} autoplay muted loop playsinline preload="auto"></video>
  <div class="video-controls">
    <button type="button" class="vc-btn vc-play" aria-label="Zatrzymaj wideo">${pauseIcon}${playIcon}</button>
    ${hasAudio(v.src) ? `<button type="button" class="vc-btn vc-sound" aria-label="Włącz dźwięk">${mutedIcon}${soundIcon}</button>` : ''}
  </div>`;
}

// Whether an uploaded video has a sound track (the sound button is only shown when it does).
// Needs ffprobe; without it we assume there is sound.
const audioCache = new Map();
function hasAudio(src) {
  if (!src.startsWith('/uploads/')) return true;
  if (!audioCache.has(src)) {
    let result = true;
    try {
      const out = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', path.join(ROOT, 'public', decodeURIComponent(src))], { encoding: 'utf8' });
      result = out.trim() !== '';
    } catch {
      // ffprobe missing or file unreadable
    }
    audioCache.set(src, result);
  }
  return audioCache.get(src);
}

const svg = (cls, d) => `<svg class="${cls}" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">${d}</svg>`;
const pauseIcon = svg('i-pause', '<path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor"/>');
const playIcon = svg('i-play', '<path d="M8 5v14l11-7z" fill="currentColor"/>');
const mutedIcon = svg('i-muted', '<path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="m16 9 5 6m0-6-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>');
const soundIcon = svg('i-sound', '<path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>');

const arrowIcon = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const phoneIcon = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const mailIcon = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="m22 7-10 6L2 7" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
const pinIcon = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="10" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
const checkIcon = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// ---------- data ----------

const settings = readJSON('settings.json');
const pages = Object.fromEntries(
  fs.readdirSync(path.join(CONTENT, 'pages')).filter((f) => f.endsWith('.json')).map((f) => [f.replace(/\.json$/, ''), readJSON(`pages/${f}`)])
);
const works = fs
  .readdirSync(path.join(CONTENT, 'works'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({ slug: f.replace(/\.json$/, ''), ...readJSON(`works/${f}`) }))
  .filter((w) => !w.draft)
  .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.title.localeCompare(b.title, 'pl'));

const workUrl = (w) => `/works/${encodeURIComponent(w.slug)}`;

// ---------- shared partials ----------

const telHref = () => `tel:${String(settings.phone).replace(/[^\d+]/g, '')}`;

function ctaButtons() {
  return `<div class="cta-row">
    <a class="btn btn-red" href="${esc(settings.ctaUrl)}">${esc(settings.ctaLabel)}</a>
    ${settings.phone ? `<a class="btn btn-grey" href="${telHref()}">${phoneIcon}${esc(settings.phoneLabel || 'Telefon')}</a>` : ''}
  </div>`;
}

function bullets(list = []) {
  return list.length ? `<ul class="bullets">${list.map((b) => `<li>${inline(b)}</li>`).join('')}</ul>` : '';
}

function header(current) {
  const link = (item) => {
    const active = item.url && (item.url === current || (item.url !== '/' && current.startsWith(item.url)));
    if (item.children?.length) {
      return `<li class="has-sub">
        <button type="button" class="nav-link sub-toggle" aria-expanded="false">${esc(item.label)}<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2"/></svg></button>
        <ul class="sub">${item.children.map((c) => `<li><a href="${esc(c.url)}">${esc(c.label)}</a></li>`).join('')}</ul>
      </li>`;
    }
    return `<li><a class="nav-link${active ? ' active' : ''}" href="${esc(item.url)}">${esc(item.label)}</a></li>`;
  };
  return `<header class="site-header">
    <a class="logo" href="/" aria-label="Strona główna"><img src="${esc(settings.logo)}" alt="MP" width="38" height="30"></a>
    <button type="button" class="menu-toggle" aria-expanded="false" aria-controls="site-nav" aria-label="Menu"><span></span><span></span></button>
    <nav id="site-nav" class="site-nav">
      <ul>${settings.nav.map(link).join('')}</ul>
      <a class="btn btn-red nav-cta" href="${esc(settings.ctaUrl)}">${esc(settings.ctaLabel)}</a>
    </nav>
  </header>`;
}

function footer() {
  return `<footer class="site-footer">
    <div class="footer-inner">
      <a class="logo" href="/"><img src="${esc(settings.logo)}" alt="MP" width="38" height="30"></a>
      <div class="footer-cols">
        ${settings.footerColumns
          .map(
            (col) => `<div><p class="footer-title">${esc(col.title)}</p><ul>${col.links
              .map((l) => `<li><a href="${esc(l.url)}">${esc(l.label)}</a></li>`)
              .join('')}</ul></div>`
          )
          .join('')}
        <div><p class="footer-title">Kontakt</p><ul>
          ${settings.phone ? `<li><a href="${telHref()}">${esc(settings.phone)}</a></li>` : ''}
          ${settings.email ? `<li><a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a></li>` : ''}
          ${settings.city ? `<li>${esc(settings.city)}</li>` : ''}
        </ul></div>
      </div>
    </div>
    <p class="copyright">© ${new Date().getFullYear()} Michał Popowicz</p>
  </footer>`;
}

// Changes whenever the file changes, so browsers fetch the new version instead of a cached one.
const assetVersions = new Map();
function assetVersion(file) {
  if (!assetVersions.has(file)) {
    assetVersions.set(file, crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, 'src', file))).digest('hex').slice(0, 8));
  }
  return assetVersions.get(file);
}

function layout({ title, description, url, body, bodyClass = '' }) {
  const fullTitle = title ? `${title} | Michał Popowicz` : settings.siteTitle;
  const desc = description || settings.siteDescription;
  const canonical = settings.siteUrl ? settings.siteUrl.replace(/\/$/, '') + (url === '/' ? '/' : url) : '';
  return `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="build" content="${esc((process.env.GITHUB_SHA || 'local').slice(0, 7))}">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(desc)}">
${settings.ogImage ? `<meta property="og:image" content="${esc((settings.siteUrl || '') + settings.ogImage)}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${body.includes('player.vimeo.com') ? `<link rel="preconnect" href="https://player.vimeo.com">
<link rel="preconnect" href="https://i.vimeocdn.com">
<link rel="preconnect" href="https://f.vimeocdn.com">
<link rel="preconnect" href="https://vod-adaptive-ak.vimeocdn.com">` : ''}
${body.includes('i.ytimg.com') ? '<link rel="preconnect" href="https://i.ytimg.com">' : ''}
<link href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@500;600;700;800&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css?v=${assetVersion('styles.css')}">
<script src="/main.js?v=${assetVersion('main.js')}" defer></script>
</head>
<body class="${bodyClass}">
${header(url)}
<main>
${body}
</main>
${footer()}
</body>
</html>`;
}

// Works grid: rows of 3, 2, 3, then 4 per row (like the original Framer layout).
function worksGrid(list) {
  const pattern = [3, 2, 3, 4];
  const rows = [];
  let i = 0;
  let r = 0;
  while (i < list.length) {
    const size = pattern[Math.min(r, pattern.length - 1)];
    rows.push(list.slice(i, i + size));
    i += size;
    r++;
  }
  return `<div class="works-grid">${rows
    .map(
      (row) => `<div class="works-row cols-${row.length}">${row
        .map(
          (w) => `<article class="work-card">
            <h3 class="work-card-title"><a href="${workUrl(w)}">${esc(w.title)}</a></h3>
            <div class="work-card-media">${videoPlayer(w.videoFile || w.video, { thumbnail: w.thumbnail, title: w.title, sizes: `(max-width: 860px) 100vw, ${Math.round(100 / row.length)}vw` })}</div>
            <a class="work-card-link" href="${workUrl(w)}" aria-label="Zobacz projekt: ${esc(w.title)}">${arrowIcon}</a>
          </article>`
        )
        .join('')}</div>`
    )
    .join('')}</div>`;
}

function worksSection(title, list, extraClass = '') {
  if (!list.length) return '';
  return `<section class="section works-section ${extraClass}">
    <h2 class="display-xl center">${esc(title)}</h2>
    ${worksGrid(list)}
  </section>`;
}

const featuredWorks = () => works.filter((w) => w.featured);

function hero(h, { split = true } = {}) {
  const video = h.videoFile || h.video;
  const media = video || h.image ? `<div class="hero-media">${video ? backgroundVideo(video, h.image) : `<img src="${esc(h.image)}" alt="">`}</div>` : '';
  const titleHtml = h.titleImage
    ? `<h1 class="display-l hero-title with-logo">${esc(h.title)} <img src="${esc(h.titleImage)}" alt="YouTube" height="52"></h1>`
    : `<h1 class="display-l hero-title">${esc(h.title)}</h1>`;
  return `<section class="hero section-red${split && media ? ' hero-split' : ''}">
    <div class="container hero-inner">
      <div class="hero-copy">
        ${titleHtml}
        <div class="lead">${md(h.text)}</div>
        ${bullets(h.bullets)}
        ${ctaButtons()}
      </div>
      ${media}
    </div>
  </section>`;
}

function featureCards(title, features, { alternateMedia = false } = {}) {
  return `<section class="section section-black">
    <div class="container">
      <h2 class="display-m center">${esc(title)}</h2>
      <div class="features${alternateMedia ? ' features-alt' : ''}">
        ${features
          .map((f, i) => {
            const card = `<div class="feature-card">
              <div class="feature-head">${f.icon ? `<img src="${esc(f.icon)}" alt="" width="96" height="96" loading="lazy">` : ''}<h3>${esc(f.title)}</h3></div>
              <div class="feature-text">${md(f.text)}</div>
            </div>`;
            if (alternateMedia && f.video) {
              const media = `<div class="feature-media">${videoPlayer(f.video, { title: f.title, sizes: '(max-width: 860px) 100vw, 480px' })}</div>`;
              return `<div class="feature-pair${i % 2 ? ' reverse' : ''}">${card}${media}</div>`;
            }
            return card;
          })
          .join('')}
      </div>
    </div>
  </section>`;
}

function pricing(p) {
  if (!p?.plans?.length) return '';
  return `<section class="section section-red pricing">
    <div class="container">
      ${p.eyebrow ? `<p class="eyebrow center">${esc(p.eyebrow)}</p>` : ''}
      <h2 class="display-m center">${esc(p.title)}</h2>
      ${p.subtitle ? `<p class="center subtitle">${esc(p.subtitle)}</p>` : ''}
      <div class="plans${p.plans.length === 1 ? ' single' : ''}">
        ${p.plans
          .map(
            (plan) => `<div class="plan${plan.highlighted ? ' highlighted' : ''}">
              <p class="plan-name">${esc(plan.name)}</p>
              <p class="plan-price">${esc(plan.price)} <small>${esc(plan.priceNote || '')}</small></p>
              <ul>${(plan.items || []).map((it) => `<li>${checkIcon}<span>${inline(it)}</span></li>`).join('')}</ul>
              ${plan.buttonLabel ? `<a class="btn btn-dark" href="${esc(plan.buttonUrl || settings.ctaUrl)}">${esc(plan.buttonLabel)}</a>` : ''}
            </div>`
          )
          .join('')}
        ${p.extras?.length ? `<div class="plan-extras"><p>${esc(p.extrasTitle || '')}</p><ul>${p.extras.map((e) => `<li>${inline(e)}</li>`).join('')}</ul></div>` : ''}
      </div>
    </div>
  </section>`;
}

function clientsStrip() {
  if (!settings.clients?.length) return '';
  return `<section class="clients">
    <div class="container">
      <p class="clients-title">${esc(settings.clientsTitle)}</p>
      <ul class="clients-logos">${settings.clients
        .map((c) => `<li><img src="${esc(c.logo)}" alt="${esc(c.name)}" title="${esc(c.name)}" loading="lazy"></li>`)
        .join('')}</ul>
    </div>
  </section>`;
}

// ---------- pages ----------

function homePage() {
  const p = pages.home;
  const body = `
  <section class="home-hero">${backgroundVideo(p.heroVideoFile || p.heroVideo, p.heroImage)}</section>
  <section class="section-red intro">
    <div class="container narrow">
      <h1 class="display-l">${esc(p.intro.title)}</h1>
      <div class="lead">${md(p.intro.text)}</div>
      ${bullets(p.intro.bullets)}
      ${ctaButtons()}
    </div>
  </section>
  ${p.showClients !== false ? clientsStrip() : ''}
  <section class="section section-dark">
    <div class="container">
      <h2 class="display-m center">${esc(p.servicesTitle)}</h2>
      <div class="services">
        ${p.services
          .map(
            (s) => `<article class="service-card">
              ${s.image ? `<img src="${esc(s.image)}" alt="" loading="lazy">` : ''}
              <div class="service-body">
                <h3 class="display-s">${esc(s.title)}</h3>
                <div>${md(s.text)}</div>
                ${s.url ? `<a class="btn btn-red" href="${esc(s.url)}">${esc(s.buttonLabel || 'Zobacz')}</a>` : ''}
              </div>
            </article>`
          )
          .join('')}
      </div>
    </div>
  </section>
  <section class="section section-grey process">
    <div class="container">
      <h2 class="display-m center">${esc(p.processTitle)}</h2>
      <p class="center subtitle">${inline(p.processIntro)}</p>
      <ol class="steps">
        ${p.steps.map((s, i) => `<li><span class="step-num">${i + 1}</span><h3>${esc(s.title)}</h3>${md(s.text)}</li>`).join('')}
      </ol>
    </div>
  </section>
  <section class="section section-black about">
    <div class="container about-inner">
      <div class="about-copy">
        <h2 class="display-s red">${esc(p.about.title)}</h2>
        ${md(p.about.text)}
        <h2 class="display-s red">${esc(p.about.title2)}</h2>
        ${md(p.about.text2)}
      </div>
      <img class="about-img" src="${esc(p.about.image)}" alt="Michał Popowicz" loading="lazy">
    </div>
  </section>
  ${worksSection(p.worksTitle, featuredWorks(), 'section-red')}`;
  return layout({ title: p.seoTitle, url: '/', body, bodyClass: 'page-home' });
}

function wizerunekPage() {
  const p = pages.wizerunek;
  const body = `
  ${hero(p.hero)}
  ${featureCards(p.featuresTitle, p.features)}
  <section class="section section-grey">
    <div class="container two-col">
      <div>
        <h2 class="display-m">${esc(p.clients.title)}</h2>
        <h3 class="display-s heading-mark">${inline(p.clients.heading)}</h3>
        ${md(p.clients.text)}
      </div>
      <div class="collage">${p.clients.images.map((src) => `<img src="${esc(src)}" alt="" loading="lazy">`).join('')}</div>
    </div>
  </section>
  <section class="section section-black">
    <div class="container">
      <h2 class="display-m right">${esc(p.film.title)}</h2>
      <div class="two-col">
        <img class="rounded" src="${esc(p.film.image)}" alt="Michał Popowicz" loading="lazy">
        <div class="rich">${md(p.film.text)}</div>
      </div>
    </div>
  </section>
  ${pricing(p.pricing)}
  ${worksSection(p.worksTitle, featuredWorks(), 'section-dark')}`;
  return layout({ title: p.seoTitle, url: '/wizerunek', body });
}

function motionPage() {
  const p = pages.motion;
  const body = `
  ${hero(p.hero)}
  ${featureCards(p.featuresTitle, p.features, { alternateMedia: true })}
  ${worksSection(p.worksTitle, works.filter((w) => w.showOnMotion), 'section-fade')}`;
  return layout({ title: p.seoTitle, url: '/motion', body });
}

function youtubePage() {
  const p = pages.youtube;
  const body = `
  ${hero(p.hero)}
  ${featureCards(p.featuresTitle, p.features)}
  <section class="section section-grey channels">
    <div class="container">
      <h2 class="display-m">${esc(p.channelsTitle)}</h2>
      ${p.channels
        .map(
          (c) => `<article class="channel">
            <div class="channel-head">
              <div>
                <h3 class="display-s">${esc(c.title)}</h3>
                ${c.scopeTitle ? `<p>${esc(c.scopeTitle)}</p>` : ''}
                ${bullets(c.items)}
              </div>
              ${c.video ? `<div class="channel-video">${videoPlayer(c.video, { title: c.title, sizes: '(max-width: 860px) 100vw, 520px' })}</div>` : ''}
            </div>
            ${c.images?.length ? `<div class="channel-images cols-${Math.min(c.images.length, 4)}">${c.images.map((src) => `<img src="${esc(src)}" alt="" loading="lazy">`).join('')}</div>` : ''}
          </article>`
        )
        .join('')}
    </div>
  </section>
  ${pricing(p.pricing)}
  ${worksSection(p.worksTitle, featuredWorks(), 'section-dark')}`;
  return layout({ title: p.seoTitle, url: '/youtube', body });
}

function kontaktPage() {
  const p = pages.kontakt;
  const body = `
  <section class="kontakt-hero section-red">
    <div class="kontakt-inner">
      <img class="kontakt-img" src="${esc(p.hero.image)}" alt="Michał Popowicz">
      <div class="kontakt-copy">
        <h1 class="display-l">${esc(p.hero.title)}</h1>
        <div class="lead">${md(p.hero.text)}</div>
        ${bullets(p.hero.bullets)}
        <ul class="contact-list">
          ${settings.phone ? `<li>${phoneIcon}<a href="${telHref()}"><strong>${esc(settings.phone)}</strong></a></li>` : ''}
          ${settings.email ? `<li>${mailIcon}<a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a></li>` : ''}
          ${settings.city ? `<li>${pinIcon}<span>${esc(settings.city)}</span></li>` : ''}
        </ul>
        <a class="btn btn-red" href="${esc(settings.ctaUrl)}">${esc(settings.ctaLabel)}</a>
      </div>
    </div>
  </section>
  <section class="section section-grey">
    <div class="container two-col">
      <img class="rounded" src="${esc(p.about.image)}" alt="Michał Popowicz" loading="lazy">
      <div class="rich">
        <h2 class="display-m">${esc(p.about.title)}</h2>
        ${md(p.about.text)}
      </div>
    </div>
  </section>`;
  return layout({ title: p.seoTitle, url: '/kontakt', body });
}

function realizacjePage() {
  const p = pages.realizacje;
  const body = `<section class="section section-red works-section page-top">
    <h1 class="display-xxl center">${esc(p.title)}</h1>
    ${worksGrid(works.filter((w) => w.showOnRealizacje !== false))}
  </section>`;
  return layout({ title: p.seoTitle, url: '/realizacje', body });
}

function consultPage() {
  const p = pages.consult;
  const src = `${p.calendlyUrl}${p.calendlyUrl.includes('?') ? '&' : '?'}hide_gdpr_banner=1&background_color=1a1a1a&text_color=ffffff&primary_color=d0201f`;
  const body = `<section class="section section-red page-top consult">
    <div class="container narrow center">
      <h1 class="display-l">${esc(p.title)}</h1>
      ${p.text ? `<div class="lead">${md(p.text)}</div>` : ''}
    </div>
    <div class="calendly"><iframe src="${esc(src)}" title="Calendly" loading="lazy"></iframe></div>
  </section>`;
  return layout({ title: p.seoTitle, url: '/consult', body });
}

function workPage(w) {
  const labels = pages.work;
  const more = works.filter((o) => o.slug !== w.slug && o.featured).slice(0, 6);
  const body = `<section class="section work-detail page-top">
    <div class="container wide">
      <h1 class="display-xl">${esc(w.title)}</h1>
      <div class="work-meta">
        <div class="work-desc"><p class="meta-label">${esc(labels.descriptionLabel)}</p>${md(w.description)}</div>
        <div class="work-facts">
          ${w.client ? `<div><p class="meta-label">${esc(labels.clientLabel)}</p><p>${esc(w.client)}</p></div>` : ''}
          ${w.service ? `<div><p class="meta-label">${esc(labels.serviceLabel)}</p><p>${esc(w.service)}</p></div>` : ''}
        </div>
      </div>
      <div class="work-video">${videoPlayer(w.videoFile || w.video, { thumbnail: w.thumbnail, title: w.title, sizes: '100vw' })}</div>
      ${w.body ? `<div class="rich work-body">${md(w.body)}</div>` : ''}
      ${(w.gallery || []).length ? `<div class="work-gallery">${w.gallery.map((g) => `<img src="${esc(g)}" alt="" loading="lazy">`).join('')}</div>` : ''}
    </div>
  </section>
  ${more.length ? `<section class="section section-red-fade more-work">
    <div class="container wide">
      <h2 class="display-l">${esc(labels.moreWorkTitle)}</h2>
      <div class="works-row cols-2">${more
        .map(
          (o) => `<article class="work-card">
            <h3 class="work-card-title"><a href="${workUrl(o)}">${esc(o.title)}</a></h3>
            <div class="work-card-media">${videoPlayer(o.videoFile || o.video, { thumbnail: o.thumbnail, title: o.title })}</div>
            <a class="work-card-link" href="${workUrl(o)}" aria-label="Zobacz projekt: ${esc(o.title)}">${arrowIcon}</a>
          </article>`
        )
        .join('')}</div>
    </div>
  </section>` : ''}`;
  return layout({ title: w.title, description: w.description, url: workUrl(w), body, bodyClass: 'page-work' });
}

function notFoundPage() {
  const body = `<section class="section section-red page-top center"><div class="container narrow">
    <h1 class="display-xl">404</h1><p class="lead">Nie znaleziono strony.</p>
    <div class="cta-row center"><a class="btn btn-red" href="/">Strona główna</a></div>
  </div></section>`;
  return layout({ title: '404', url: '/404', body });
}

// ---------- write ----------

function write(route, html) {
  const file = route === '/' ? path.join(DIST, 'index.html') : route.endsWith('.html') ? path.join(DIST, route) : path.join(DIST, decodeURIComponent(route), 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.cpSync(src, dest, { recursive: true });
}

await Promise.all(
  [pages.home.heroVideo, pages.wizerunek?.hero?.video, pages.motion?.hero?.video, pages.youtube?.hero?.video, ...works.map((w) => w.video)].map(loadVimeoPoster)
);

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
copyDir(path.join(ROOT, 'public'), DIST);
fs.copyFileSync(path.join(ROOT, 'src', 'styles.css'), path.join(DIST, 'styles.css'));
fs.copyFileSync(path.join(ROOT, 'src', 'main.js'), path.join(DIST, 'main.js'));

write('/', homePage());
write('/wizerunek', wizerunekPage());
write('/motion', motionPage());
write('/youtube', youtubePage());
write('/kontakt', kontaktPage());
write('/realizacje', realizacjePage());
write('/consult', consultPage());
write('/404.html', notFoundPage());
for (const w of works) write(workUrl(w), workPage(w));

// sitemap
const routes = ['/', '/realizacje', '/wizerunek', '/motion', '/youtube', '/kontakt', '/consult', ...works.map(workUrl)];
const base = (settings.siteUrl || '').replace(/\/$/, '');
fs.writeFileSync(
  path.join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${routes
    .map((r) => `  <url><loc>${base}${r}</loc></url>`)
    .join('\n')}\n</urlset>\n`
);
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin/\nSitemap: ${base}/sitemap.xml\n`);

console.log(`Built ${routes.length} pages into dist/`);
