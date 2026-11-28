// Clean line breaks for the centred text, in every browser and at every
// window size.
//
// 1. Balance: each paragraph is narrowed to the smallest width that still
//    needs the same number of lines, so its lines come out about equally
//    long — no long lines followed by a stub.
// 2. Last line: a paragraph's ending is tied together until its last
//    unbreakable piece has at least three words, so a final line never has
//    fewer than three. A kept name counts with all its words.
// 3. Names and set phrases are kept whole by <span class="nb"> in the HTML.
//
// Re-runs when the window is resized and once the fonts have loaded.
(function () {
  var WORDS = 3;
  var NBSP = ' ';               // non-breaking space
  var WJ = '⁠';                 // word joiner: no break, no width

  // Is this text node inside a name/phrase that is kept whole?
  function inKept(node) {
    for (var el = node.parentNode; el && el.nodeType === 1 && el.tagName !== 'P'; el = el.parentNode) {
      if (el.classList.contains('nb') && !el.classList.contains('nb-off')) return true;
    }
    return false;
  }

  // Tie the paragraph's ending together until the last unbreakable piece has
  // at least WORDS words. A kept name counts with all its words, so a
  // paragraph ending in a long name is left alone.
  function bindTail(p) {
    var text = p.textContent.replace(/\s+/g, ' ').trim();
    if (text.split(' ').length <= WORDS) return;
    var walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    var words = 0, inWord = false, prevSpace = false, done = false;
    for (var i = nodes.length - 1; i >= 0 && !done; i--) {
      var node = nodes[i], kept = inKept(node), chars = node.nodeValue.split('');
      for (var j = chars.length - 1; j >= 0; j--) {
        var c = chars[j];
        if (/\s/.test(c)) {                         // \s includes the non-breaking space
          if (inWord) { words++; inWord = false; }
          if (words === 0) continue;                // trailing space at the very end
          if (prevSpace) { if (c !== NBSP) chars[j] = ''; continue; }  // one space per gap
          prevSpace = true;
          if (c !== NBSP && !kept) {                // a place where the line could break
            if (words >= WORDS) { done = true; break; }
            chars[j] = NBSP;                        // not yet: keep these words together
          }
        } else {
          prevSpace = false; inWord = true;
          // browsers may also break after a hyphen or dash; a word joiner stops that
          if (!kept && (c === '-' || c === '–' || c === '—')) chars[j] = c + WJ;
        }
      }
      node.nodeValue = chars.join('');
    }
  }

  function balance(p) {
    p.style.maxWidth = '';
    var full = p.getBoundingClientRect().width;
    var h = p.getBoundingClientRect().height;
    if (!full || !h) return;
    // never narrower than the longest name or phrase that must stay whole;
    // a name wider than the whole column (only on the tiniest screens) is
    // the one exception and may break
    var widest = 0;
    var keep = p.querySelectorAll('.nb');
    for (var n = 0; n < keep.length; n++) {
      keep[n].classList.remove('nb-off');
      var kw = keep[n].getBoundingClientRect().width;
      if (kw > full) { keep[n].classList.add('nb-off'); continue; }
      widest = Math.max(widest, kw);
    }
    var lo = Math.min(full, Math.max(full * 0.45, widest + 1)), hi = full;
    for (var k = 0; k < 14; k++) {          // binary search, ~0.1px precision
      var mid = (lo + hi) / 2;
      p.style.maxWidth = mid + 'px';
      if (p.getBoundingClientRect().height > h + 0.5 || p.scrollWidth > Math.ceil(mid) + 1) lo = mid; else hi = mid;
    }
    p.style.maxWidth = Math.ceil(hi + 1) + 'px';
  }

  var paras = [];
  function balanceAll() { for (var i = 0; i < paras.length; i++) balance(paras[i]); }

  function run() {
    paras = Array.prototype.slice.call(document.querySelectorAll('main p'));
    paras.forEach(bindTail);
    balanceAll();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(balanceAll);
    var t, lastW = window.innerWidth;
    window.addEventListener('resize', function () {
      if (window.innerWidth === lastW) return;       // ignore phone toolbar height changes
      lastW = window.innerWidth;
      clearTimeout(t); t = setTimeout(balanceAll, 60);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
