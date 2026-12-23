/* Local KaTeX bootstrap: renders math after DOM parse, fixes layout overflow
   and exposes window.__pbMathReady so other scripts can wait for stable layout. */
(function () {
  "use strict";

  var MACROS = {
    "\\eps": "\\varepsilon",
    "\\e": "\\varepsilon",
    "\\dd": "\\mathrm{d}",
    "\\d": "\\mathrm{d}",
    "\\ds": "\\mathrm{d}s",
    "\\dX": "\\mathrm{d}X",
    "\\dt": "\\Delta t",
    "\\pdt": "\\partial_t",
    "\\rank": "\\operatorname{rank}",
    "\\curl": "\\operatorname{curl}",
    "\\diver": "\\operatorname{div}",
    "\\ReLU": "\\operatorname{ReLU}",
    "\\norm": "\\lVert #1 \\rVert",
    "\\abs": "\\left\\lvert #1 \\right\\rvert",
    "\\RR": "\\mathbb{R}",
    "\\C": "\\mathbb{C}",
    "\\OO": "\\mathcal{O}",
    "\\mbox": "\\text{#1}",
    "\\unicode": "\\text{–}\\phantom{#1}"
  };

  var DELIMITERS = [
    { left: "$$", right: "$$", display: true },
    { left: "\\[", right: "\\]", display: true },
    { left: "\\(", right: "\\)", display: false },
    { left: "$", right: "$", display: false }
  ];

  var TARGET_SELECTOR = ".post-content, .entry-content, .post-description, .toc";

  function renderAll() {
    if (typeof window.renderMathInElement !== "function") {
      return false;
    }
    var targets = document.querySelectorAll(TARGET_SELECTOR);
    Array.prototype.forEach.call(targets, function (el) {
      if (el.closest("pre, code, .no-math")) return;
      try {
        window.renderMathInElement(el, {
          delimiters: DELIMITERS,
          macros: MACROS,
          throwOnError: false,
          errorColor: "currentColor",
          strict: "ignore",
          ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code", "option", "svg"],
          ignoredClasses: ["katex", "katex-display", "no-math", "math-fallback"],
          errorCallback: function (msg, err) {
            if (window.console && console.warn) console.warn(msg, err);
          }
        });
      } catch (err) {
        if (window.console && console.warn) console.warn("KaTeX render failed:", err);
      }
    });
    return true;
  }

  function fixMathLayout() {
    var roots = document.querySelectorAll(".post-content, .entry-content");
    Array.prototype.forEach.call(roots, function (root) {
      var wides = root.querySelectorAll(".katex-wide");
      Array.prototype.forEach.call(wides, function (el) {
        el.classList.remove("katex-wide");
      });
      // Measure intrinsic inline widths first, then mark only the ones that
      // are wider than their text block so they scroll locally instead of
      // widening the whole page on mobile.
      var inline = root.querySelectorAll(".katex");
      Array.prototype.forEach.call(inline, function (el) {
        if (el.closest(".katex-display")) return;
        var host = el.closest("p, li, td, th, blockquote, h1, h2, h3, h4, h5, h6, figcaption, dd");
        if (!host) return;
        var avail = host.clientWidth;
        if (avail > 0 && el.getBoundingClientRect().width > avail + 1) {
          el.classList.add("katex-wide");
        }
      });
      var displays = root.querySelectorAll(".katex-display");
      Array.prototype.forEach.call(displays, function (el) {
        var scrollable = el.scrollWidth > el.clientWidth + 1;
        el.classList.toggle("is-scrollable", scrollable);
        if (scrollable) {
          el.classList.toggle("is-at-end", el.scrollLeft + el.clientWidth >= el.scrollWidth - 2);
          if (!el.dataset.pbScrollBound) {
            el.dataset.pbScrollBound = "1";
            el.addEventListener("scroll", function () {
              el.classList.toggle("is-at-end", el.scrollLeft + el.clientWidth >= el.scrollWidth - 2);
            }, { passive: true });
          }
        } else {
          el.classList.remove("is-at-end");
        }
      });
    });
  }

  var resolveReady;
  window.__pbMathReady = new Promise(function (resolve) {
    resolveReady = resolve;
  });

  var started = false;
  function init() {
    if (started) return;
    started = true;
    var rendered = renderAll();
    var finish = function () {
      fixMathLayout();
      resolveReady(rendered);
      document.dispatchEvent(new CustomEvent("pb:mathready"));
    };
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(finish, finish);
    } else {
      finish();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  var resizeTimer = null;
  window.addEventListener("resize", function () {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      fixMathLayout();
      document.dispatchEvent(new CustomEvent("pb:layout"));
    }, 160);
  });

  window.addEventListener("load", function () {
    fixMathLayout();
    document.dispatchEvent(new CustomEvent("pb:layout"));
  });

  window.pbFixMathLayout = fixMathLayout;
})();
