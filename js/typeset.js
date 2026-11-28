// Clean line breaks for the centred text, in every browser and at every
// window size.
//
// 1. One column: all paragraphs share one width, chosen (between the full
//    column and ~80% of it) so that every paragraph breaks cleanly.
// 2. Last line: a paragraph's ending is tied together until its last
//    unbreakable piece has at least three words, so a final line never has
//    fewer than three. A kept name counts with all its words.
// 3. Names and set phrases are kept whole by <span class="nb"> in the HTML,
//    and no line ends on a small word like "of", "the" or "and".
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

  // Never end a line on a small word ("of", "the", "and" …): tie it to the
  // word that follows it.
  var SMALL = /(^|[\s (])(a|an|the|of|in|at|to|and|for|by|on|or|as)[ \t\n\r]+/gi;
  function bindSmallWords(p) {
    var walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, null), n;
    var nodes = [];
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      if (inKept(node)) return;
      // repeated until nothing changes, so runs like "and the" are all tied
      var v = node.nodeValue, prev;
      do { prev = v; v = v.replace(SMALL, function (m, pre, w) { return pre + w + NBSP; }); } while (v !== prev);
      node.nodeValue = v;
      // a small word right before a kept name or a link ("and the" + name):
      // the space alone can't hold them together across the element's edge,
      // so the small words and the name are wrapped in one kept span
      var next = node.nextSibling;
      if (!next || next.nodeType !== 1 || !(next.classList.contains('nb') || next.tagName === 'A')) return;
      var m = node.nodeValue.match(/((?:^|[\s\u00A0])(?:(?:a|an|the|of|in|at|to|and|for|by|on|or|as)\u00A0)+)$/i);
      if (!m) return;
      var lead = m[1].replace(/^[\s\u00A0]/, '');
      node.nodeValue = node.nodeValue.slice(0, node.nodeValue.length - lead.length);
      var wrap = document.createElement('span');
      wrap.className = 'nb';
      wrap.appendChild(document.createTextNode(lead));
      next.parentNode.insertBefore(wrap, next);
      wrap.appendChild(next);
    });
  }

  // Widths of each line of a paragraph, top to bottom.
  function lineWidths(p) {
    var r = document.createRange();
    r.selectNodeContents(p);
    var g = {};
    Array.prototype.forEach.call(r.getClientRects(), function (x) {
      if (!x.width) return;
      var t = Math.round(x.top / 3);
      var e = g[t] || (g[t] = [1e9, -1e9]);
      e[0] = Math.min(e[0], x.left); e[1] = Math.max(e[1], x.right);
    });
    return Object.keys(g).map(Number).sort(function (a, b) { return a - b; })
      .map(function (t) { return g[t][1] - g[t][0]; });
  }

  // ONE width for the whole text block. Every candidate width, from the full
  // column down to about 70% of it, is tried on all paragraphs at once; the
  // winner is the width where every line of every paragraph is as full as
  // possible (ties go to the wider width). All paragraphs then share
  // that width, so the block reads as one even column.
  function layout() {
    if (!paras.length) return;
    paras.forEach(function (p) { p.style.maxWidth = ''; });
    var full = paras[0].getBoundingClientRect().width;
    if (!full) return;

    // a name wider than the whole column (tiniest screens only) may break
    var widest = 0;
    Array.prototype.forEach.call(document.querySelectorAll('main .nb'), function (el) {
      el.classList.remove('nb-off');
      var w = el.getBoundingClientRect().width;
      if (w > full) el.classList.add('nb-off'); else widest = Math.max(widest, w);
    });

    var minW = Math.min(full, Math.max(full * 0.7, widest + 2));
    // score = how full the shortest line is (inner lines should be nearly
    // full; a last line counts double, so half-full is fine)
    var best = full, bestScore = -1;
    for (var w = Math.floor(full); w >= minW; w -= 2) {
      paras.forEach(function (p) { p.style.maxWidth = w + 'px'; });
      var score = 1;
      for (var i = 0; i < paras.length; i++) {
        var L = lineWidths(paras[i]);
        if (L.length < 2) continue;
        for (var k = 0; k < L.length - 1; k++) score = Math.min(score, L[k] / w);
        score = Math.min(score, 2 * L[L.length - 1] / w);
      }
      if (score > bestScore + 0.02) { bestScore = score; best = w; }   // wider wins unless clearly worse
    }
    paras.forEach(function (p) { p.style.maxWidth = best + 'px'; });
  }

  var paras = [];
  function run() {
    paras = Array.prototype.slice.call(document.querySelectorAll('main p'));
    paras.forEach(bindSmallWords);
    paras.forEach(bindTail);
    layout();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
    var t, lastW = window.innerWidth;
    window.addEventListener('resize', function () {
      if (window.innerWidth === lastW) return;       // ignore phone toolbar height changes
      lastW = window.innerWidth;
      clearTimeout(t); t = setTimeout(layout, 60);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
