// Project detail slideshow — a single frame showing one of N images.
// Hovering the left/right side of the frame reveals an arrow; clicking
// (or swiping on touch) slides the frame smoothly to the next/previous
// image and updates the counter (no captions). Cycles around at either end.
//
// Implementation notes:
// - All slide images are preloaded up front. The old version swapped a
//   single <img>'s src and faded the whole frame's opacity — if the new
//   image hadn't finished downloading yet, the frame would fade back in
//   empty/blank (a "flash"), hold on nothing, then pop once the image
//   finally loaded (the "jump"). Preloading removes that wait entirely.
// - Two stacked image layers are used so the transition is a real slide
//   (translateX) rather than a fade: the outgoing image and the incoming
//   image move together, in the same direction, at the same time.
// - The frame's *intended* size is a 1:1 square, set via CSS aspect-ratio
//   on .slider-frame, with both image layers pinned to fill it exactly
//   (position:absolute; inset:0). In practice, on narrow/mobile layouts
//   (where .detail switches to a stacked column and .slider stretches to
//   fill it) some mobile browsers can occasionally mis-recalculate that
//   aspect-ratio box mid-interaction and render the frame smaller for a
//   moment. To make the frame's size bulletproof regardless of any
//   browser's aspect-ratio quirks, JS also pins an explicit pixel size
//   directly on the frame (see lockFrameSize below) — an inline style
//   always wins over the CSS rule, so the box can no longer drift no
//   matter what triggers a recalculation.
document.addEventListener('DOMContentLoaded', function () {
  var root = document.querySelector('[data-slider]');
  if (!root) return;

  var images = window.SLIDER_IMAGES || [];
  // Optional descriptions — never shown on the page, only used as alt text
  // (screen readers, search engines).
  var alts = window.SLIDER_ALT || [];
  // Projects without images yet give their placeholder count instead.
  var total = images.length || window.SLIDER_COUNT || 0;
  if (!total) return;

  var frame = root.querySelector('[data-slide]');
  var stage = root.querySelector('.slider-stage');
  var tagText = root.querySelector('.slide-tag-text');
  var counterEl = root.querySelector('.slider-counter');
  var metaEl = root.querySelector('.slider-meta');
  var prevBtn = root.querySelector('.slider-arrow.prev');
  var nextBtn = root.querySelector('.slider-arrow.next');

  var DURATION = 480; // ms — keep in sync with the transition set below
  var EASE = 'cubic-bezier(.65,0,.2,1)';

  var index = 0;
  var animating = false;

  // Pin the frame's width AND height in whole pixels (it's always a 1:1
  // square) instead of leaving that entirely to CSS aspect-ratio. The
  // width is measured off .slider — a plain block box with no
  // aspect-ratio of its own — rather than off the frame, so the
  // measurement itself can't be thrown off by whatever occasionally
  // confuses the frame's own aspect-ratio box on mobile. Re-measures on
  // resize/orientation change and via ResizeObserver on .slider, so it
  // stays correct across rotation, browser-chrome show/hide, etc.
  // The frame fills its half of the row and stays square. On a very wide
  // window half the page can be taller than the screen itself, so the square
  // is also capped against the available viewport height — the image keeps
  // growing with the window right up to the point where it would no longer
  // fit on screen, and no further. On normal desktop and phone widths the
  // width is always the smaller of the two, so nothing changes there.
  var header = document.querySelector('.site-header');
  var isTouch = window.matchMedia
    ? window.matchMedia('(hover: none), (pointer: coarse)').matches
    : false;

  // The image always fills its half of the row (or the full width when the
  // text sits underneath) — the same proportions everywhere.
  // Only on a large desktop window, where half the page would be taller than
  // the screen, is the square capped so it still fits on screen. Phones and
  // tablets are never capped: their height changes constantly as the address
  // bar slides in and out, and following that made the image shrink and grow
  // while scrolling.
  // Layout decision, made on load and on every resize:
  // 1. Side by side: the image takes half the row (on a wide, short window
  //    it is capped so the image row fits on screen); the text column takes
  //    the rest. Its fact rows share the leftover height, so the last rule
  //    meets the image's bottom edge. If the column's content is taller than
  //    the image even with the fact rows at their tightest, that won't work…
  // 2. …so the page switches to the stacked layout (.is-stacked), the same
  //    one phones use: image (capped to the screen height on desktop), then
  //    category, title, description and facts underneath.
  // Phones and upright tablets always stack (same media query as the CSS).
  var detail = root.closest('.detail');
  var side = detail ? detail.querySelector('.detail-side') : null;
  var mqStack = window.matchMedia ? window.matchMedia('(max-width: 900px) and (orientation: portrait)') : null;

  function setSize (size) {
    var px = size + 'px';
    frame.style.width = px;
    frame.style.height = px;
    if (stage) stage.style.width = px;      // carries the arrow row
    if (metaEl) metaEl.style.width = px;    // "1 / 4" ends under the image's right edge
  }
  // Tallest image that fits on screen: withFooter = the whole page (image
  // row, bottom spacing and footer) fits, so nothing scrolls; otherwise just
  // the image row fits below the header.
  var footer = document.querySelector('.site-footer');
  function headroom (withFooter) {
    var meta = metaEl ? (parseFloat(getComputedStyle(metaEl).height) || 40) : 40;
    var top = detail.getBoundingClientRect().top + (window.pageYOffset || 0);
    var below = 16;
    if (withFooter) {
      below = (parseFloat(getComputedStyle(detail).paddingBottom) || 0) + (footer ? footer.offsetHeight : 0);
    }
    return window.innerHeight - top - meta - below;
  }
  function lockFrameSize () {
    if (!detail) {
      var w0 = Math.floor(root.getBoundingClientRect().width);
      if (w0 > 0) setSize(w0);
      return;
    }
    if (!(mqStack && mqStack.matches)) {
      detail.classList.remove('is-stacked');
      var cs = getComputedStyle(detail);
      var gap = parseFloat(cs.columnGap) || 0;
      var half = (detail.clientWidth - gap) / 2;
      // first try: the whole page fits without scrolling; second try: a
      // bigger image (only the image row fits), if the text needs the height
      var tries = isTouch ? [half] : [Math.min(half, headroom(true)), Math.min(half, headroom(false))];
      for (var t = 0; t < tries.length; t++) {
        var size = Math.floor(Math.max(280, tries[t]));
        if (t > 0 && size <= Math.floor(Math.max(280, tries[t - 1]))) continue;
        root.style.width = size + 'px';
        setSize(size);
        if (!side || side.getBoundingClientRect().height <= size + 1) return;   // text fits beside it
      }
    }
    detail.classList.add('is-stacked');
    root.style.width = '';
    var w = Math.floor(root.getBoundingClientRect().width);
    var s2 = w;
    if (!isTouch) s2 = Math.min(w, Math.max(320, Math.floor(headroom(false))));
    if (!(s2 > 0)) return;
    root.style.width = s2 < w ? s2 + 'px' : '';
    setSize(s2);
  }
  lockFrameSize();
  window.addEventListener('resize', lockFrameSize);
  window.addEventListener('orientationchange', function () {
    window.setTimeout(lockFrameSize, 150);
  });
  if (window.ResizeObserver && detail) {
    new ResizeObserver(lockFrameSize).observe(detail);
  }

  // Warm the browser's image cache for every slide up front, so a
  // transition never has to wait on the network.
  if (images.length) {
    images.forEach(function (src) {
      var im = new Image();
      im.src = src;
    });
  }

  var layerA = null;
  var layerB = null;
  if (images.length) {
    layerA = document.createElement('img');
    layerB = document.createElement('img');
    layerA.alt = '';
    layerB.alt = '';
    layerA.className = 'slide-layer';
    layerB.className = 'slide-layer';
    layerB.style.display = 'none';
    // Inserted first so the existing prev/next hit-zones (already in the
    // markup) stay on top of the images, same as before.
    frame.insertBefore(layerB, frame.firstChild);
    frame.insertBefore(layerA, frame.firstChild);
    layerA.src = images[0];
  }

  function updateMeta (i) {
    if (tagText) {
      tagText.textContent = 'Image ' + String(i + 1).padStart(2, '0') + ' — 1600×1600';
    }
    counterEl.textContent = (i + 1) + ' / ' + total;
    if (layerA) layerA.alt = alts[i] || '';
    // Published on the slider element so js/lightbox.js always enlarges
    // whichever image is currently on screen.
    root.setAttribute('data-index', i);
  }

  var queued = 0;
  function go (delta) {
    if (total < 2) return;
    if (animating) { queued = delta; return; }   // run it as soon as the slide ends
    var nextIndex = (index + delta + total) % total;

    if (!layerA) {
      // No real images supplied for this project yet — just advance
      // the counter, nothing to slide.
      index = nextIndex;
      updateMeta(index);
      return;
    }

    animating = true;

    var outgoing = layerA;
    var incoming = layerB;
    var enterFrom = delta > 0 ? '100%' : '-100%';
    var exitTo = delta > 0 ? '-100%' : '100%';

    incoming.src = images[nextIndex];
    incoming.alt = alts[nextIndex] || '';
    incoming.style.display = 'block';
    incoming.style.transition = 'none';
    incoming.style.transform = 'translateX(' + enterFrom + ')';

    // Force a layout flush so the browser registers the starting
    // position above before the transition below is applied — without
    // this the two style changes can get coalesced into one, and the
    // image jumps straight to its end position instead of animating.
    void incoming.offsetWidth;

    requestAnimationFrame(function () {
      outgoing.style.transition = 'transform ' + DURATION + 'ms ' + EASE;
      incoming.style.transition = 'transform ' + DURATION + 'ms ' + EASE;
      outgoing.style.transform = 'translateX(' + exitTo + ')';
      incoming.style.transform = 'translateX(0)';
    });

    updateMeta(nextIndex);

    window.setTimeout(function () {
      outgoing.style.transition = 'none';
      outgoing.style.transform = 'translateX(0)';
      outgoing.style.display = 'none';
      incoming.style.transition = 'none';

      // Swap roles so the next call reuses these same two elements.
      layerA = incoming;
      layerB = outgoing;

      index = nextIndex;
      animating = false;
      if (queued) { var q = queued; queued = 0; go(q); }
    }, DURATION + 30);
  }

  prevBtn.addEventListener('click', function () { go(-1); });
  nextBtn.addEventListener('click', function () { go(1); });

  // Trackpad swipe (MacBook two-finger swipe left/right) over the image.
  //
  // A swipe arrives as a stream of horizontal wheel events: they grow while
  // the fingers move, then a long "momentum" tail keeps coming after the
  // fingers lift, shrinking for a second or more. One swipe must move exactly
  // one image, so after a swipe fires, the tail is ignored. The next swipe is
  // recognised either after a short pause, or — if it starts while the old
  // tail is still running — by its deltas suddenly growing again. (Waiting
  // for silence alone was the bug: the tail never went quiet, so a second
  // swipe was swallowed until a vertical scroll interrupted it.)
  // Vertical scrolling is left alone, so the page scrolls normally.
  var wSum = 0, wArmed = true, wPeaked = false;
  var wLastAbs = 0, wLastTime = 0, wFiredAt = 0;
  stage.addEventListener('wheel', function (e) {
    var dx = e.deltaX, dy = e.deltaY;
    if (Math.abs(dx) <= Math.abs(dy)) return;
    e.preventDefault();   // also stops the browser's swipe-to-go-back here
    var a = Math.abs(dx);
    var now = (window.performance && performance.now) ? performance.now() : Date.now();

    if (!wArmed) {
      if (a < wLastAbs) wPeaked = true;          // the tail is decaying
      var paused   = now - wLastTime > 120;
      var newSwipe = wPeaked && now - wFiredAt > 250 &&
                     a > 6 && a > wLastAbs * 1.4 + 2;
      if (paused || newSwipe) { wArmed = true; wSum = 0; }
    }
    wLastAbs = a;
    wLastTime = now;
    if (!wArmed) return;

    wSum += dx;
    if (Math.abs(wSum) > 30) {
      go(wSum > 0 ? 1 : -1);
      wArmed = false;
      wPeaked = false;
      wFiredAt = now;
      wSum = 0;
    }
  }, { passive: false });

  // basic touch swipe support
  var touchStartX = null;
  frame.addEventListener('touchstart', function (e) {
    touchStartX = e.touches[0].clientX;
  }, { passive: true });
  frame.addEventListener('touchend', function (e) {
    if (touchStartX === null) return;
    var dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
    touchStartX = null;
  });

  updateMeta(0);

  // Small public surface for js/lightbox.js: it needs to know which image is
  // currently showing (so it enlarges that one, not the first), and needs to
  // push the index back when the user moves through the set while enlarged,
  // so closing returns to the image they were last looking at.
  window.MW_SLIDER = {
    total: total,
    images: images,
    getIndex: function () { return index; },
    setIndex: function (i) {
      if (i === index || i < 0 || i >= total) return;
      index = i;
      animating = false;
      if (layerA) {
        layerA.src = images[i];
        layerA.style.transition = 'none';
        layerA.style.transform = 'translateX(0)';
        layerA.style.display = 'block';
        if (layerB) layerB.style.display = 'none';
      }
      updateMeta(i);
    }
  };
});
