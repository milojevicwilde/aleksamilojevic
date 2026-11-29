// Enlarged image view for project detail pages.
//
// Clicking the slideshow image grows THAT image — whichever one is currently
// showing — out of its frame and into the screen, using the same duration and
// easing as the slideshow's own slide, so the two gestures feel related.
// The page behind dims to 30% (CSS, body.lightbox-open) rather than vanishing.
//
// Which image is enlarged is resolved from the live slider rather than from a
// separate attribute: window.MW_SLIDER.getIndex() first, and failing that the
// src of whichever image layer is actually on screen. Either way it reads the
// truth at the moment of the click, so it cannot drift out of step.
//
// Desktop: fitted inside the viewport with breathing room. Hovering magnifies
// it to 180% inside its own frame and the cursor position drives which part of
// the image you see, so it can be explored without the frame changing size;
// moving off returns it to full size. Arrows appear over the image to move
// through the set. A click anywhere closes.
//
// Touch: the image covers the whole screen — full height when proportionally
// wider than the screen, full width when narrower — and is dragged with a
// finger. Arrows are always visible. A tap without dragging closes.
//
// Growing and shrinking are FLIP animations: the final geometry is measured
// first, the stage is then transformed back onto the thumbnail's exact
// footprint, and only the transform is animated away — so the image appears to
// expand out of the frame it came from.
(function () {
  document.addEventListener('DOMContentLoaded', function () {
    var slider = document.querySelector('[data-slider]');
    if (!slider) return;

    var frame = slider.querySelector('[data-slide]');
    var images = window.SLIDER_IMAGES || [];
    if (!frame || !images.length) return;

    var DURATION = 480;               // ms — matches js/slider.js
    var EASE = 'cubic-bezier(.65,0,.2,1)';
    var ZOOM = 1.8;                   // hover magnification on desktop
    var ARROW_W = 34, ARROW_H = 44;   // must match .lightbox-arrow in style.css
    var body = document.body;
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ---------- overlay ----------
    var overlay = document.createElement('div');
    overlay.className = 'lightbox';
    overlay.setAttribute('aria-hidden', 'true');
    if (images.length < 2) overlay.classList.add('is-single');

    function makeStage () {
      var stage = document.createElement('div');
      stage.className = 'lightbox-stage is-hidden';
      var im = document.createElement('img');
      im.className = 'lightbox-img';
      im.alt = '';
      im.setAttribute('draggable', 'false');
      stage.appendChild(im);
      overlay.appendChild(stage);
      return { el: stage, img: im };
    }
    var A = makeStage();
    var B = makeStage();

    function makeArrow (dir, path) {
      var b = document.createElement('button');
      b.className = 'lightbox-arrow ' + dir;
      b.setAttribute('aria-label', dir === 'prev' ? 'Previous image' : 'Next image');
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="' + path + '"/></svg>';
      overlay.appendChild(b);
      return b;
    }
    var prevBtn = makeArrow('prev', 'M15 5l-7 7 7 7');
    var nextBtn = makeArrow('next', 'M9 5l7 7-7 7');

    document.body.appendChild(overlay);

    var isOpen = false;
    var busy = false;
    var gen = 0;
    var openedAt = 0;
    var index = 0;
    var startTransform = '';
    var touchMode = false;
    var geom = null;                  // geometry of the stage currently shown
    var panX = 0, panY = 0, panMaxX = 0, panMaxY = 0;

    function usesTouchLayout () {
      return window.matchMedia('(hover: none) and (pointer: coarse)').matches ||
             window.innerWidth <= 760;
    }
    // Wait until an <img> is decoded and ready to paint. decode() is the
    // reliable signal; where it isn't available (or rejects, e.g. the src
    // changed underneath us) fall back to the load event, and never hang.
    function whenDecoded (imgEl, cb) {
      var done = false;
      function go () { if (!done) { done = true; cb(); } }

      if (imgEl.decode) {
        imgEl.decode().then(go).catch(go);
      } else if (imgEl.complete) {
        go();
      } else {
        imgEl.addEventListener('load', go, { once: true });
        imgEl.addEventListener('error', go, { once: true });
      }
      window.setTimeout(go, 400); // safety net
    }

    function clamp (v, min, max) { return v < min ? min : (v > max ? max : v); }

    // ---------- which image is showing right now ----------
    function currentIndex () {
      // Preferred: ask the slider itself.
      if (window.MW_SLIDER && typeof window.MW_SLIDER.getIndex === 'function') {
        var i = window.MW_SLIDER.getIndex();
        if (typeof i === 'number' && i >= 0 && i < images.length) return i;
      }
      // Fallback: read the src off whichever layer is actually on screen, so
      // this still resolves correctly even if the slider API isn't there.
      var layers = frame.querySelectorAll('.slide-layer');
      for (var n = 0; n < layers.length; n++) {
        if (layers[n].style.display !== 'none') {
          var src = layers[n].getAttribute('src');
          for (var k = 0; k < images.length; k++) {
            if (images[k] === src) return k;
          }
        }
      }
      return 0;
    }

    function withNaturalSize (src, cb) {
      var probe = new Image();
      var done = false;
      function finish () {
        if (done) return;
        done = true;
        cb(probe.naturalWidth || 1, probe.naturalHeight || 1);
      }
      probe.onload = finish;
      probe.onerror = finish;
      probe.src = src;
      if (probe.complete) finish();
    }

    // ---------- geometry ----------
    function computeGeom (nw, nh) {
      var vw = window.innerWidth, vh = window.innerHeight, w, h, top;
      if (touchMode) {
        // Cover: fill the screen, overflowing on the proportionally longer
        // axis, with the overflow draggable into view.
        var c = Math.max(vw / nw, vh / nh);
        w = nw * c; h = nh * c;
        top = (vh - h) / 2;
      } else {
        // Contain, with breathing room on every side. The header stays at
        // full strength while an image is enlarged, so the image is fitted
        // into the space below it rather than slicing across the wordmark.
        var headerEl = document.querySelector('.site-header');
        var headerH = headerEl ? headerEl.getBoundingClientRect().height : 0;
        var pad = clamp(Math.round(vh * 0.05), 24, 64);
        var availTop = headerH + pad;
        var availH = vh - availTop - pad;
        var f = Math.min((vw - pad * 2) / nw, availH / nh);
        w = nw * f; h = nh * f;
        top = availTop + (availH - h) / 2;
      }
      return { w: w, h: h, left: (vw - w) / 2, top: top };
    }

    function applyGeom (stage, g) {
      stage.el.style.width = g.w + 'px';
      stage.el.style.height = g.h + 'px';
      stage.el.style.left = g.left + 'px';
      stage.el.style.top = g.top + 'px';
    }

    function setPanLimits (g) {
      panMaxX = Math.max(0, (g.w - window.innerWidth) / 2);
      panMaxY = Math.max(0, (g.h - window.innerHeight) / 2);
    }

    // Arrows track the edges of the image itself, so they sit over the picture
    // rather than floating at the edges of the screen.
    // Arrows sit clear of the image — just outside its left and right edges —
    // so they never cover the photograph, matching the unenlarged slider.
    // On touch the enlarged image fills the screen edge to edge, so there is
    // no "outside" to use: there they are pinned over the image at the screen
    // edges instead.
    function placeArrows (g) {
      var midY = Math.round(g.top + g.h / 2 - ARROW_H / 2);
      prevBtn.style.top = midY + 'px';
      nextBtn.style.top = midY + 'px';

      var gap = 10, left, right;
      if (touchMode) {
        left = gap;
        right = window.innerWidth - ARROW_W - gap;
      } else {
        left = g.left - ARROW_W - gap;
        right = g.left + g.w + gap;
        // Hug the screen edge if the image runs right up to it.
        if (left < 4) left = 4;
        if (right + ARROW_W > window.innerWidth - 4) right = window.innerWidth - ARROW_W - 4;
      }
      prevBtn.style.left = Math.round(left) + 'px';
      nextBtn.style.left = Math.round(right) + 'px';
    }

    function activeStage () { return A; }

    // ---------- open ----------
    function open () {
      if (isOpen || busy) return;
      index = currentIndex();
      var src = images[index];
      if (!src) return;

      busy = true;
      withNaturalSize(src, function (nw, nh) {
        touchMode = usesTouchLayout();
        overlay.classList.toggle('is-touch', touchMode);

        geom = computeGeom(nw, nh);
        setPanLimits(geom);
        placeArrows(geom);
        panX = 0; panY = 0;

        A.img.src = src;
        A.el.classList.remove('is-hidden', 'is-zoomed', 'is-resetting');
        B.el.classList.add('is-hidden');
        applyGeom(A, geom);
        A.img.style.transition = 'none';
        A.img.style.transform = 'none';

        // FLIP: lay the full-size stage exactly over the thumbnail.
        var first = frame.getBoundingClientRect();
        var dx = (first.left + first.width / 2) - (geom.left + geom.w / 2);
        var dy = (first.top + first.height / 2) - (geom.top + geom.h / 2);
        var s = Math.max(first.width / geom.w, first.height / geom.h) || 0.2;
        startTransform = 'translate(' + dx + 'px, ' + dy + 'px) scale(' + s + ')';

        A.el.style.transition = 'none';
        A.el.style.transform = reduceMotion ? 'none' : startTransform;
        void A.el.offsetWidth;

        isOpen = true;
        busy = false;
        openedAt = Date.now();
        var myGen = ++gen;
        body.classList.add('lightbox-open');
        overlay.classList.add('show-arrows');
        overlay.setAttribute('aria-hidden', 'false');

        requestAnimationFrame(function () {
          if (myGen !== gen) return;
          if (!reduceMotion) A.el.style.transition = 'transform ' + DURATION + 'ms ' + EASE;
          A.el.style.transform = 'translate(0px, 0px)';
          window.setTimeout(function () {
            if (myGen !== gen) return;
            A.el.style.transition = 'none';
          }, reduceMotion ? 0 : DURATION + 30);
        });
      });
    }

    // ---------- move through the set while enlarged ----------
    var switching = false;
    // Slide to the next/previous image.
    //
    // Two things here are what keep the movement smooth, and their absence is
    // what made it slide halfway and then jump:
    //
    //   1. The incoming image is decoded before the animation starts. Setting
    //      .src and animating on the next frame means the browser may still be
    //      decoding a multi-megabyte photograph mid-transition, which stalls
    //      the compositor part-way through.
    //   2. The tidy-up runs on transitionend, not on a fixed timer. A timer
    //      set to the nominal duration fires while a stalled animation is
    //      still running and snaps everything into place — the jump. The timer
    //      is kept only as a fallback for the case where transitionend never
    //      arrives at all.
    function step (delta) {
      if (!isOpen || switching || images.length < 2) return;
      var next = (index + delta + images.length) % images.length;
      switching = true;
      resetZoom(true);

      var myGen = gen;

      withNaturalSize(images[next], function (nw, nh) {
        if (myGen !== gen || !isOpen) { switching = false; return; }

        var vw = window.innerWidth;
        var g = computeGeom(nw, nh);

        B.img.src = images[next];
        B.el.classList.remove('is-hidden', 'is-zoomed', 'is-resetting');
        applyGeom(B, g);
        B.img.style.transition = 'none';
        B.img.style.transform = 'none';
        B.el.style.transition = 'none';
        B.el.style.transform = 'translateX(' + (delta > 0 ? vw : -vw) + 'px)';
        void B.el.offsetWidth;

        whenDecoded(B.img, function () {
          if (myGen !== gen || !isOpen) { switching = false; return; }

          var done = false;
          function finish () {
            if (done) return;
            done = true;
            B.el.removeEventListener('transitionend', onEnd);

            A.el.classList.add('is-hidden');
            A.el.style.transition = 'none';
            A.el.style.transform = 'none';
            B.el.style.transition = 'none';

            var tmp = A; A = B; B = tmp;   // swap roles

            index = next;
            geom = g;
            setPanLimits(g);
            placeArrows(g);
            panX = 0; panY = 0;

            // Recompute the footprint to shrink back to, and keep the
            // slideshow underneath on the same image so closing lands where
            // expected.
            var first = frame.getBoundingClientRect();
            var dx = (first.left + first.width / 2) - (g.left + g.w / 2);
            var dy = (first.top + first.height / 2) - (g.top + g.h / 2);
            var s = Math.max(first.width / g.w, first.height / g.h) || 0.2;
            startTransform = 'translate(' + dx + 'px, ' + dy + 'px) scale(' + s + ')';

            if (window.MW_SLIDER && typeof window.MW_SLIDER.setIndex === 'function') {
              window.MW_SLIDER.setIndex(next);
            }
            switching = false;
          }
          function onEnd (e) {
            if (e.target === B.el && e.propertyName === 'transform') finish();
          }
          B.el.addEventListener('transitionend', onEnd);

          requestAnimationFrame(function () {
            var t = 'transform ' + DURATION + 'ms ' + EASE;
            A.el.style.transition = t;
            B.el.style.transition = t;
            A.el.style.transform = 'translateX(' + (delta > 0 ? -vw : vw) + 'px)';
            B.el.style.transform = 'translateX(0px)';
          });

          // Fallback only — transitionend normally gets there first.
          window.setTimeout(finish, DURATION + 260);
        });
      });
    }

    // ---------- hover to magnify and explore (desktop only) ----------
    // Scaling from the centre and translating by (cursor offset) × (1 − zoom)
    // keeps the point under the cursor pinned, so moving the mouse walks
    // across the image, and the edges are reached exactly at the frame edges.
    function applyZoom (cx, cy) {
      if (!geom) return;
      var st = activeStage();
      st.el.classList.remove('is-resetting');
      st.el.classList.add('is-zoomed');
      var tx = (cx - geom.w / 2) * (1 - ZOOM);
      var ty = (cy - geom.h / 2) * (1 - ZOOM);
      st.img.style.transform = 'translate(' + tx + 'px, ' + ty + 'px) scale(' + ZOOM + ')';
    }
    function resetZoom (instant) {
      var st = activeStage();
      if (!st.el.classList.contains('is-zoomed')) return;
      st.el.classList.remove('is-zoomed');
      if (!instant) st.el.classList.add('is-resetting');
      st.img.style.transform = 'none';
      if (!instant) {
        window.setTimeout(function () { st.el.classList.remove('is-resetting'); }, DURATION + 30);
      }
    }

    // Arrow visibility is not tied to hover. They belong to the enlarged view
    // as a whole, so they are switched on when it opens and stay on until it
    // closes — previously they were revealed only while the pointer was over
    // the image itself, which meant they vanished the moment you moved across
    // the gap to click one.
    overlay.addEventListener('mousemove', function (e) {
      if (!isOpen || touchMode || !geom) return;

      var overArrow = e.target.closest && e.target.closest('.lightbox-arrow');
      var cx = e.clientX - geom.left;
      var cy = e.clientY - geom.top;
      var inside = cx >= 0 && cx <= geom.w && cy >= 0 && cy <= geom.h;

      // Only the magnify follows the pointer; the arrows stay put.
      if (inside && !overArrow && !switching) applyZoom(cx, cy);
      else resetZoom(false);
    });
    overlay.addEventListener('mouseleave', function () {
      resetZoom(false);
    });

    // ---------- close ----------
    function close () {
      if (!isOpen) return;
      isOpen = false;
      dragging = false;
      switching = false;
      var myGen = ++gen;

      resetZoom(true);
      overlay.classList.remove('show-arrows');

      if (!reduceMotion) {
        A.el.style.transition = 'transform ' + DURATION + 'ms ' + EASE;
        A.el.style.transform = startTransform;
      }

      body.classList.remove('lightbox-open');
      overlay.setAttribute('aria-hidden', 'true');

      window.setTimeout(function () {
        if (myGen !== gen) return;
        A.el.style.transition = 'none';
        A.el.style.transform = 'none';
        A.el.classList.add('is-hidden');
        B.el.classList.add('is-hidden');
        A.img.removeAttribute('src');
        B.img.removeAttribute('src');
      }, reduceMotion ? 0 : DURATION + 30);
    }

    // ---------- opening ----------
    // A swipe on the frame changes slide and must not also enlarge it, so a
    // touch that travelled any real distance suppresses the click after it.
    var touchMoved = false;
    var closedByTouchAt = 0;
    frame.addEventListener('touchstart', function () { touchMoved = false; }, { passive: true });
    frame.addEventListener('touchmove', function () { touchMoved = true; }, { passive: true });

    frame.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.slider-arrow')) return;
      if (touchMoved) { touchMoved = false; return; }
      // A tap that just closed the enlarged image must not reopen it.
      if (Date.now() - closedByTouchAt < 700) return;
      open();
    });

    // ---------- arrows ----------
    prevBtn.addEventListener('click', function (e) { e.stopPropagation(); step(-1); });
    nextBtn.addEventListener('click', function (e) { e.stopPropagation(); step(1); });

    // ---------- click anywhere closes ----------
    overlay.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.lightbox-arrow')) return;
      if (Date.now() - openedAt < 120) return;   // ignore the opening click
      close();
    });

    document.addEventListener('keydown', function (e) {
      if (!isOpen) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
    });

    // ---------- touch: drag to pan, tap to close ----------
    var dragging = false;
    var startX = 0, startY = 0, originX = 0, originY = 0, moved = false;

    function applyPan () {
      activeStage().el.style.transform = 'translate(' + panX + 'px, ' + panY + 'px)';
    }

    overlay.addEventListener('touchstart', function (e) {
      if (!isOpen || !touchMode || switching || e.touches.length !== 1) return;
      if (e.target.closest && e.target.closest('.lightbox-arrow')) return;
      dragging = true;
      moved = false;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      originX = panX;
      originY = panY;
      activeStage().el.style.transition = 'none';
    }, { passive: true });

    overlay.addEventListener('touchmove', function (e) {
      if (!dragging || e.touches.length !== 1) return;
      var dx = e.touches[0].clientX - startX;
      var dy = e.touches[0].clientY - startY;
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) moved = true;
      panX = clamp(originX + dx, -panMaxX, panMaxX);
      panY = clamp(originY + dy, -panMaxY, panMaxY);
      applyPan();
      e.preventDefault();
    }, { passive: false });

    // Tap to close. Two things have to happen here, and missing either one is
    // what caused the enlarged image to fade out and then snap straight back
    // in on a phone: after a touch, the browser also fires a synthetic click
    // at the same coordinates. By then the overlay has already gone
    // pointer-transparent, so that click landed on the slider frame
    // underneath and immediately reopened the image. preventDefault on
    // touchend suppresses that click where the browser honours it, and the
    // timestamp guard below catches the browsers that fire it anyway.
    overlay.addEventListener('touchend', function (e) {
      if (!dragging) return;
      dragging = false;
      if (!moved) {
        closedByTouchAt = Date.now();
        if (e.cancelable) e.preventDefault();
        close();
      }
    }, { passive: false });

    window.addEventListener('resize', function () { if (isOpen) close(); });
  });
})();
