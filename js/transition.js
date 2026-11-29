// Page-to-page fade.
//
// Modern browsers (Chrome, Edge, Safari 18.2+): the browser's own cross-page
// view transition is switched on in style.css (@view-transition). The old
// page dissolves directly into the new one — swift, smooth, no blank gap, no
// jump. A tiny script in each page's <head> adds the class "vt" to <html> when
// this is supported, and in that case this file stays out of the way.
//
// Other browsers: a curtain in the page colour (html::after in style.css)
// covers the whole screen, fading out on the way out and lifting on arrival,
// so navigation is still one continuous fade.
(function () {
  var root = document.documentElement;
  var useVT = root.classList.contains('vt');

  // Coming back with the browser's back button can restore a page from the
  // back/forward cache exactly as it was left, curtain down. Lift it.
  // (js/menu.js resets the menu in the same situation.)
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) {
      root.classList.remove('page-leaving');
      root.classList.add('is-ready');
    }
  });

  if (useVT) return;

  // ---------- fallback: curtain ----------
  var FADE = 260;      // ms — keep in sync with html.page-leaving in style.css
  var MAX_WAIT = 450;  // ms — lift regardless after this, so it stays swift

  var lifted = false;
  function lift () {
    if (lifted) return;
    lifted = true;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { root.classList.add('is-ready'); });
    });
  }
  if (document.readyState === 'complete') lift();
  else window.addEventListener('load', lift);
  window.setTimeout(lift, MAX_WAIT);

  document.addEventListener('DOMContentLoaded', function () {
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      var link = e.target.closest ? e.target.closest('a') : null;
      if (!link) return;
      var href = link.getAttribute('href');
      if (!href) return;
      if (link.target && link.target !== '_self') return;
      if (link.hasAttribute('download')) return;
      if (href.charAt(0) === '#') return;
      if (/^(mailto:|tel:|javascript:)/i.test(href)) return;

      var url;
      try { url = new URL(link.href, window.location.href); }
      catch (err) { return; }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.hash) return;

      e.preventDefault();
      root.classList.add('page-leaving');
      window.setTimeout(function () { window.location.href = link.href; }, FADE);
    });
  });
})();
