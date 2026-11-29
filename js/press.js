// Press grid.
//
// Desktop (mouse/trackpad — a real hover-capable, fine pointer): the
// caption blend is handled entirely by CSS :hover (see .press-item:hover
// .ph-hover in style.css). Clicking a press item does nothing — no JS
// click handler is attached at all on these devices.
//
// Touch/mobile (no hover available): tapping a press item fades its
// caption in over the image; tapping that same item again fades it back
// out. Tapping a different item closes whichever one was open and opens
// the new one, so at most one caption shows at a time — mirroring the
// one-at-a-time hover behaviour used on desktop.
document.addEventListener('DOMContentLoaded', function () {
  var items = document.querySelectorAll('.press-item');
  if (!items.length) return;

  var hoverCapable = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  items.forEach(function (item) {
    item.setAttribute('tabindex', '0');
    item.setAttribute('role', 'button');
    item.setAttribute('aria-pressed', 'false');

    function toggle () {
      var wasActive = item.classList.contains('is-active');
      items.forEach(function (i) {
        i.classList.remove('is-active');
        i.setAttribute('aria-pressed', 'false');
      });
      if (!wasActive) {
        item.classList.add('is-active');
        item.setAttribute('aria-pressed', 'true');
      }
    }

    if (!hoverCapable) {
      item.addEventListener('click', toggle);
    }

    // Keyboard activation stays available regardless of pointer type —
    // keyboard-only users have no hover state to rely on either.
    item.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
  });
});
