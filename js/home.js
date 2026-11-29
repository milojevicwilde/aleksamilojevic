// Homepage — two square images that dissolve into one another.
//
// - The opening image rotates from visit to visit, so every image gets to
//   open the page in turn.
// - On arrival the first image fades in out of the background.
// - Every image then stays fully visible for exactly the same time (HOLD),
//   and the next one dissolves in directly on top of it. The outgoing image
//   is always put underneath before the dissolve starts and stays solid
//   until the new one is fully in, so every change is a true fade — never a
//   cut, and never a dip to the background in between.
// - The caption under the square fades in once and then stays.
(function () {
  var INTRO    = 1600;   // ms — first image fading in from nothing
  var DISSOLVE = 1800;   // ms — one image dissolving into the other
  var HOLD     = 7000;   // ms — how long each image stays fully visible

  document.addEventListener('DOMContentLoaded', function () {
    var box = document.querySelector('[data-home-fade]');
    if (!box) return;
    var imgs = box.querySelectorAll('.home-img');
    var caption = box.querySelector('.home-caption');
    if (!imgs.length) return;

    // Rotate the opening image per visit; fall back to random if storage
    // is unavailable (private mode etc).
    var current;
    try {
      var last = parseInt(window.localStorage.getItem('mw-home-first'), 10);
      current = isNaN(last) ? Math.floor(Math.random() * imgs.length)
                            : (last + 1) % imgs.length;
      window.localStorage.setItem('mw-home-first', String(current));
    } catch (e) {
      current = Math.floor(Math.random() * imgs.length);
    }

    function ready (img) {
      var loaded = img.complete && img.naturalWidth
        ? Promise.resolve()
        : new Promise(function (res) {
            img.addEventListener('load', res, { once: true });
            img.addEventListener('error', res, { once: true });
          });
      return loaded.then(function () {
        return img.decode ? img.decode().catch(function () {}) : null;
      });
    }

    // Fade image i in on top of whatever is showing.
    function show (i, dur) {
      for (var k = 0; k < imgs.length; k++) {
        imgs[k].style.zIndex = (k === i) ? 2 : 1;   // incoming always on top
      }
      var incoming = imgs[i];
      incoming.style.transitionDuration = dur + 'ms';
      // Read layout once so the browser registers the starting opacity (0)
      // before the class flips it to 1 — guarantees the transition runs.
      void incoming.offsetWidth;
      incoming.classList.add('is-on');

      window.setTimeout(function () {
        for (var k = 0; k < imgs.length; k++) {
          if (k === i) continue;
          imgs[k].style.transitionDuration = '0ms';
          imgs[k].classList.remove('is-on');        // hidden underneath, unseen
        }
      }, dur + 80);
    }

    function cycle () {
      var nextIdx = (current + 1) % imgs.length;
      ready(imgs[nextIdx]).then(function () {
        current = nextIdx;
        show(current, DISSOLVE);
        window.setTimeout(cycle, DISSOLVE + HOLD);
      });
    }

    // Warm up the other image(s) early so a dissolve never waits on network.
    for (var k = 0; k < imgs.length; k++) if (k !== current) ready(imgs[k]);

    ready(imgs[current]).then(function () {
      // A short beat so the page itself has settled before the image appears.
      window.setTimeout(function () {
        show(current, INTRO);
        if (caption) {
          window.setTimeout(function () { caption.classList.add('is-on'); }, INTRO * 0.6);
        }
        if (imgs.length > 1) window.setTimeout(cycle, INTRO + HOLD);
      }, 250);
    });
  });
})();
