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

  // Showreel controls: play/pause and sound on/off (sound is off by default).
  document.querySelectorAll('video.showreel').forEach((video) => {
    const box = video.parentElement;
    const playBtn = box.querySelector('.vc-play');
    const soundBtn = box.querySelector('.vc-sound');
    const sync = () => {
      box.classList.toggle('is-paused', video.paused);
      box.classList.toggle('is-unmuted', !video.muted);
      playBtn?.setAttribute('aria-label', video.paused ? 'Odtwórz wideo' : 'Zatrzymaj wideo');
      soundBtn?.setAttribute('aria-label', video.muted ? 'Włącz dźwięk' : 'Wyłącz dźwięk');
    };
    ['play', 'pause', 'volumechange'].forEach((type) => video.addEventListener(type, sync));
    playBtn?.addEventListener('click', () => (video.paused ? video.play() : video.pause()));
    soundBtn?.addEventListener('click', () => {
      video.muted = !video.muted;
      if (!video.muted && video.paused) video.play();
    });
    // Respect "reduce motion": don't autoplay, let the visitor start it.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) video.pause();
    // If the browser blocked autoplay (e.g. low-power mode), show the play button state.
    setTimeout(sync, 1000);
    // Briefly show the controls on load so visitors know they're there.
    box.classList.add('controls-hint');
    setTimeout(() => box.classList.remove('controls-hint'), 3000);
    sync();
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
