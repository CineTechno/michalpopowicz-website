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
