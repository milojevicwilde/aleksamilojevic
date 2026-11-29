// No short last lines. In every paragraph, the last three words are tied
// together with non-breaking spaces, so whatever the window width, the final
// line of a paragraph always carries at least three words — never a single
// word or two hanging on their own (hyphenated words count as one). Works across links and italics inside
// the paragraph. Runs once on load; the browser does the rest on resize.
(function () {
  var WORDS = 3;                       // minimum words on a paragraph's last line
  var NBSP = '\u00A0';               // non-breaking space
  var WJ = '\u2060';                 // word joiner: no break, no width

  function bind(el) {
    var text = el.textContent.replace(/\s+/g, ' ').trim();
    if (text.split(' ').length <= WORDS) return;       // too short to matter

    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    var gaps = WORDS - 1;              // word gaps to tie, counted from the end
    var seenWord = false, inGap = false;
    for (var i = nodes.length - 1; i >= 0 && (gaps > 0 || inGap); i--) {
      var chars = nodes[i].nodeValue.split('');
      for (var j = chars.length - 1; j >= 0; j--) {
        var c = chars[j];
        if (/\s/.test(c)) {                       // includes existing nbsp
          if (!seenWord) continue;                // trailing space at the very end
          if (!inGap) {                           // first space of a gap: tie it
            inGap = true;
            if (gaps > 0) { chars[j] = NBSP; gaps--; } else break;
          } else {
            chars[j] = '';                        // drop extra spaces in a tied gap
          }
        } else {
          if (inGap && gaps === 0) { inGap = false; break; }
          inGap = false;
          seenWord = true;
          // browsers may also break after a hyphen or dash ("award-winning",
          // "New York–based"); an invisible word joiner keeps those together
          if (c === '-' || c === '\u2013' || c === '\u2014') chars[j] = c + WJ;
        }
      }
      nodes[i].nodeValue = chars.join('');
      if (gaps === 0 && !inGap) break;
    }
  }

  function run() {
    var els = document.querySelectorAll('main p, .site-footer .f-right');
    for (var k = 0; k < els.length; k++) bind(els[k]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
