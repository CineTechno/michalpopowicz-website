// Mobile menu, "Oferta" dropdown and click-to-play videos.
document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.querySelector('.menu-toggle');
  const nav = document.getElementById('site-nav');
  toggle?.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('open', open);
  });

  document.querySelectorAll('.sub-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const li = btn.closest('.has-sub');
      const open = !li.classList.contains('open');
      li.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
    });
  });
  document.addEventListener('click', (e) => {
    document.querySelectorAll('.has-sub.open').forEach((li) => {
      if (!li.contains(e.target)) {
        li.classList.remove('open');
        li.querySelector('.sub-toggle')?.setAttribute('aria-expanded', 'false');
      }
    });
  });

  // Background showreels: keep the still frame visible until the player is really playing,
  // so visitors never stare at a black box while Vimeo/YouTube loads.
  const reveal = (iframe) => iframe.classList.add('is-playing');
  document.querySelectorAll('.bg-player').forEach((iframe) => {
    iframe.addEventListener('load', () => {
      if (iframe.dataset.player === 'vimeo') {
        ['playing', 'timeupdate'].forEach((value) => iframe.contentWindow?.postMessage({ method: 'addEventListener', value }, 'https://player.vimeo.com'));
        setTimeout(() => reveal(iframe), 8000); // safety net if no event arrives
      } else {
        setTimeout(() => reveal(iframe), 1500);
      }
    });
  });
  window.addEventListener('message', (e) => {
    if (e.origin !== 'https://player.vimeo.com') return;
    let data = e.data;
    try { if (typeof data === 'string') data = JSON.parse(data); } catch { return; }
    const iframe = [...document.querySelectorAll('.bg-player[data-player="vimeo"]')].find((f) => f.contentWindow === e.source);
    if (!iframe) return;
    if (data?.event === 'ready') {
      ['playing', 'timeupdate'].forEach((value) => iframe.contentWindow.postMessage({ method: 'addEventListener', value }, e.origin));
    } else if (data?.event === 'playing' || data?.event === 'timeupdate') {
      reveal(iframe);
    }
  });

  // Warm up the connection to YouTube/Vimeo as soon as someone points at a video,
  // so the player starts faster when they click.
  const warmed = new Set();
  const warm = (host) => {
    const origins = host === 'vimeo'
      ? ['https://player.vimeo.com', 'https://i.vimeocdn.com', 'https://f.vimeocdn.com']
      : ['https://www.youtube-nocookie.com', 'https://www.google.com', 'https://i.ytimg.com', 'https://static.doubleclick.net'];
    origins.forEach((href) => {
      if (warmed.has(href)) return;
      warmed.add(href);
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.href = href;
      link.crossOrigin = '';
      document.head.appendChild(link);
    });
  };
  ['pointerover', 'focusin', 'touchstart'].forEach((type) =>
    document.addEventListener(type, (e) => {
      const btn = e.target.closest?.('.lite-video');
      if (btn) warm(btn.dataset.host);
    }, { passive: true })
  );

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.lite-video');
    if (!btn || btn.querySelector('iframe')) return;
    const iframe = document.createElement('iframe');
    iframe.src = btn.dataset.embed;
    iframe.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    iframe.allowFullscreen = true;
    iframe.title = btn.getAttribute('aria-label') || 'Wideo';
    btn.appendChild(iframe);
  });
});
