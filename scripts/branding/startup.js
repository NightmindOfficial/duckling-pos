/* This small, dependency-free shell paints before React, CSS or the Flutter engine load. */
(() => {
  const staff =
    /^\/(admin|login|setup)\/?$/.test(location.pathname) ||
    /^\/operations(?:\/|$)/.test(location.pathname);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const painted = new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
    setTimeout(resolve, 150); // Background tabs must still initialize.
  });
  const api = (window.ducklingBoot = { active: staff, painted, ready() {}, fail() {} });
  if (!staff) return;

  let german = navigator.language.startsWith('de');
  try {
    german = (localStorage.getItem('duckling.locale') || (german ? 'de' : 'en')) === 'de';
  } catch {}
  const poster = '__DUCKLING_POSTER__';
  const style = document.createElement('style');
  style.textContent = `
    #duckling-boot{position:fixed;inset:0;z-index:2000;display:grid;place-items:center;margin:0;background:#fff8e9;opacity:1;transition:opacity 180ms ease;color:#193f28;font:16px/1.5 system-ui,sans-serif}
    #duckling-boot .boot-content{display:grid;justify-items:center;gap:20px;max-width:360px;padding:24px;text-align:center}
    #duckling-boot .boot-art{position:relative;width:min(240px,65vw);aspect-ratio:1}
    #duckling-boot img,#duckling-boot video{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:contain}
    #duckling-boot video{opacity:0;transition:opacity 120ms ease}
    #duckling-boot video.is-playing{opacity:1}
    #duckling-boot p{margin:0}
    #duckling-boot button{font:inherit;font-weight:600;background:#193f28;color:#fff;border:0;border-radius:10px;padding:12px 24px;min-height:48px;cursor:pointer}
    #duckling-boot.is-fading{opacity:0;pointer-events:none}
    #duckling-boot [hidden]{display:none!important}
    @media(prefers-reduced-motion:reduce){#duckling-boot,#duckling-boot video{transition:none}}
    @media print{#duckling-boot{display:none!important}}
  `;
  document.head.append(style);
  const overlay = document.createElement('div');
  overlay.id = 'duckling-boot';
  overlay.className = 'app-startup';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-label', german ? 'Wird geladen…' : 'Loading…');
  overlay.innerHTML =
    '<div class="boot-content"><div class="boot-art"><img alt=""/><video class="boot-intro" muted playsinline aria-hidden="true"></video><video class="boot-loop" muted playsinline loop aria-hidden="true"></video></div><p hidden></p><button hidden type="button"></button></div>';
  const fallback = overlay.querySelector('img');
  fallback.src = poster;
  fallback.hidden = !reduced;
  const video = overlay.querySelector('.boot-intro');
  const loading = overlay.querySelector('.boot-loop');
  for (const clip of [video, loading]) {
    clip.muted = true;
    clip.preload = 'auto';
  }
  const message = overlay.querySelector('p');
  const reload = overlay.querySelector('button');
  reload.textContent = german ? 'Seite neu laden' : 'Reload page';
  reload.onclick = () => location.reload();
  document.body.append(overlay);

  let ready = false,
    introDone = reduced,
    looping = false,
    closing = false;
  let introFallback;
  const finish = () => {
    if (!api.active || closing || !ready || !introDone) return;
    closing = true;
    clearTimeout(introFallback);
    overlay.classList.add('is-fading');
    setTimeout(
      () => {
        video.pause();
        loading.pause();
        overlay.remove();
        style.remove();
        api.active = false;
        document.getElementById('root')?.removeAttribute('inert');
        window.dispatchEvent(new Event('duckling-startup-hidden'));
      },
      reduced ? 0 : 180,
    );
  };
  api.ready = () => {
    ready = true;
    finish();
  };
  api.fail = () => {
    clearTimeout(introFallback);
    video.pause();
    loading.pause();
    video.hidden = loading.hidden = true;
    fallback.hidden = false;
    message.textContent = german
      ? 'Die App konnte nicht geladen werden. Bitte lade die Seite erneut.'
      : 'The app could not be loaded. Please reload the page.';
    message.hidden = reload.hidden = false;
  };
  window.addEventListener('duckling-app-ready', api.ready);
  if (reduced) return;

  api.loadingAnimation = fetch('/branding/loading.mp4', { signal: AbortSignal.timeout(6000) })
    .then(async (response) =>
      response.ok ? URL.createObjectURL(await response.blob()) : undefined,
    )
    .catch(() => undefined);
  void api.loadingAnimation.then((source) => {
    if (!api.active || closing || !source) return;
    loading.src = source;
    loading.load();
    if (looping) void loading.play().catch(() => {});
  });
  const next = () => {
    if (!api.active || closing || looping) return;
    introDone = true;
    clearTimeout(introFallback);
    if (ready) {
      finish();
      return;
    }
    looping = true;
    video.pause();
    if (loading.src) void loading.play().catch(() => {});
  };
  loading.onplaying = () => {
    loading.classList.add('is-playing');
    video.classList.remove('is-playing');
  };
  video.onplaying = () => {
    video.classList.add('is-playing');
    if (!looping) {
      clearTimeout(introFallback);
      introFallback = setTimeout(next, 1800);
    }
  };
  video.onended = next;
  video.onerror = () => {
    video.classList.remove('is-playing');
    fallback.hidden = false;
    next();
  };
  overlay.addEventListener('click', (event) => {
    if (event.target !== reload) next();
  });
  video.src = '/branding/intro.mp4';
  void video.play().catch(next);
  introFallback = setTimeout(next, 1500);
})();
