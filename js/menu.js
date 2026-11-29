// Menu overlay open/close — shared across every page.
// There is no dedicated "Home" link — clicking the wordmark goes home.
document.addEventListener('DOMContentLoaded', function () {
  var openBtn = document.querySelector('.menu-btn');
  var closeBtn = document.querySelector('.menu-close');
  var scrim = document.querySelector('.menu-scrim');
  var body = document.body;

  var overlay = document.querySelector('.menu-overlay');

  // Opening the menu must not move anything on the page. So:
  // - focus is moved with preventScroll, so the browser never scrolls to
  //   bring the (still sliding-in) close button into view;
  // - the page is not set to overflow:hidden (that can remove the scrollbar
  //   and shift everything sideways). Scrolling is stopped on the overlay
  //   itself instead, which leaves the page's layout untouched.
  function focusQuietly (el) {
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
  }
  function openMenu () {
    body.classList.add('menu-open');
    focusQuietly(closeBtn);
  }
  function closeMenu () {
    body.classList.remove('menu-open');
    focusQuietly(openBtn);
  }

  if (openBtn) openBtn.addEventListener('click', openMenu);
  if (closeBtn) closeBtn.addEventListener('click', closeMenu);
  if (scrim) scrim.addEventListener('click', closeMenu);

  function blockScroll (e) {
    if (body.classList.contains('menu-open')) e.preventDefault();
  }
  if (overlay) {
    overlay.addEventListener('wheel', blockScroll, { passive: false });
    overlay.addEventListener('touchmove', blockScroll, { passive: false });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && body.classList.contains('menu-open')) closeMenu();
  });

  // Clicking a menu link doesn't slide the menu shut: js/transition.js fades
  // the whole page (menu included) out and the next page in. If the page is
  // later restored with the back button, the menu is reset without animation.
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    var root = document.documentElement;
    root.classList.add('no-motion');
    body.classList.remove('menu-open');
    void body.offsetWidth;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { root.classList.remove('no-motion'); });
    });
  });
});
