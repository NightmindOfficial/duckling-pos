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
  performance.mark('duckling.boot.started');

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
    #duckling-boot .boot-wordmark{width:min(320px,82vw);opacity:0;transform:translateY(16px) scale(.88) rotate(-2deg)}
    #duckling-boot .boot-wordmark img{display:block;width:100%;height:auto}
    #duckling-boot.wordmark-visible .boot-wordmark{animation:duckling-wordmark 650ms cubic-bezier(.16,1,.3,1) both}
    @keyframes duckling-wordmark{0%{opacity:0;transform:translateY(16px) scale(.88) rotate(-2deg)}65%{opacity:1;transform:translateY(-3px) scale(1.035) rotate(.4deg)}100%{opacity:1;transform:none}}
    #duckling-boot .boot-art>img,#duckling-boot .boot-art>video{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:contain}
    #duckling-boot .boot-art>video{mask-image:linear-gradient(to right,transparent,#000 5%,#000 95%,transparent),linear-gradient(to bottom,transparent,#000 5%,#000 95%,transparent);mask-composite:intersect}
    #duckling-boot video{opacity:0;transition:opacity 120ms ease}
    #duckling-boot video.is-playing{opacity:1}
    #duckling-boot p{margin:0}
    #duckling-boot button{font:inherit;font-weight:600;background:#193f28;color:#fff;border:0;border-radius:10px;padding:12px 24px;min-height:48px;cursor:pointer}
    #duckling-boot.is-fading{opacity:0;pointer-events:none}
    #duckling-boot [hidden]{display:none!important}
    @media(prefers-reduced-motion:reduce){#duckling-boot,#duckling-boot video{transition:none}#duckling-boot .boot-wordmark{opacity:1;transform:none;animation:none!important}}
    @media print{#duckling-boot{display:none!important}}
  `;
  document.head.append(style);
  const overlay = document.createElement('div');
  overlay.id = 'duckling-boot';
  overlay.className = 'app-startup';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-label', german ? 'Wird geladen…' : 'Loading…');
  overlay.innerHTML =
    '<div class="boot-content"><div class="boot-art"><img alt=""/><video class="boot-intro" muted playsinline aria-hidden="true"></video><video class="boot-loop" muted playsinline loop aria-hidden="true"></video></div><div class="boot-wordmark" role="img" aria-label="Duckling POS"><img alt="" src="__DUCKLING_WORDMARK__"/></div><p hidden></p><button hidden type="button"></button></div>';
  const fallback = overlay.querySelector('.boot-art>img');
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
    performance.mark('duckling.boot.fade');
    clearTimeout(introFallback);
    overlay.classList.add('is-fading');
    setTimeout(
      () => {
        video.pause();
        loading.pause();
        overlay.remove();
        style.remove();
        api.active = false;
        performance.mark('duckling.boot.hidden');
        document.getElementById('root')?.removeAttribute('inert');
        window.dispatchEvent(new Event('duckling-startup-hidden'));
      },
      reduced ? 0 : 180,
    );
  };
  api.ready = () => {
    if (!ready) performance.mark('duckling.app.ready');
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
    performance.mark('duckling.intro.finished');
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
    performance.mark('duckling.intro.visible');
    video.classList.add('is-playing');
    setTimeout(() => overlay.classList.add('wordmark-visible'), 180);
    if (!looping) {
      clearTimeout(introFallback);
      // Only a stalled/failed decoder may skip the intro. A ready app must not.
      introFallback = setTimeout(next, 15000);
    }
  };
  video.onended = next;
  video.onerror = () => {
    video.classList.remove('is-playing');
    fallback.hidden = false;
    next();
  };
  video.src = '/branding/intro.mp4';
  void video.play().catch(next);
  introFallback = setTimeout(next, 15000);
})();
