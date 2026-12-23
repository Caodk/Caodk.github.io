/* PaperBlog reading enhancements:
   - nested, collapsible TOC tree with scroll-spy highlighting
   - mobile floating TOC button + drawer
   - accurate anchor jumping that accounts for async math/font layout
*/
(function () {
  "use strict";

  var doc = document;
  var details = doc.getElementById("post-toc");
  var postContent = doc.querySelector(".post-content");
  if (!postContent) return;

  var wideQuery = window.matchMedia("(min-width: 1200px)");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var SCROLL_OFFSET = 14;
  var SPY_OFFSET = 90;

  function decodeHash(value) {
    try {
      return decodeURIComponent(value);
    } catch (e) {
      return value;
    }
  }

  /* ---------------- TOC tree ---------------- */

  var tree = null;
  var headings = [];
  var headingTops = [];
  var activeId = "";
  var spyPausedUntil = 0;
  var lastTocUserAction = 0;
  var suppressToggleSave = false;

  function buildTree() {
    var flat = details ? details.querySelector(".toc-flat") : null;
    if (!flat) return null;

    var rootUl = doc.createElement("ul");
    rootUl.className = "toc-tree";
    var stack = [{ level: 0, ul: rootUl, li: null }];

    Array.prototype.forEach.call(flat.children, function (oldLi) {
      var match = /toc-h([1-6])/.exec(oldLi.className || "");
      var level = match ? parseInt(match[1], 10) : 1;
      var anchor = oldLi.querySelector("a");
      if (!anchor) return;

      var href = anchor.getAttribute("href") || "";
      var id = href.charAt(0) === "#" ? decodeHash(href.slice(1)) : "";

      while (stack.length > 1 && stack[stack.length - 1].level >= level) {
        stack.pop();
      }
      var parent = stack[stack.length - 1];

      var li = doc.createElement("li");
      li.className = "toc-item toc-level-" + level;
      anchor.classList.add("toc-link");
      anchor.setAttribute("data-toc-target", id);

      var row = doc.createElement("div");
      row.className = "toc-row";
      row.appendChild(anchor);
      li.appendChild(row);

      var childrenUl = doc.createElement("ul");
      childrenUl.className = "toc-children";
      li.appendChild(childrenUl);

      parent.ul.appendChild(li);
      if (parent.li) {
        parent.li.classList.add("has-children");
      }
      stack.push({ level: level, ul: childrenUl, li: li });
    });

    // Add toggles/spacers and drop empty child lists.
    Array.prototype.forEach.call(rootUl.querySelectorAll("li.toc-item"), function (li) {
      var row = li.querySelector(":scope > .toc-row");
      var childrenUl = li.querySelector(":scope > .toc-children");
      var hasChildren = childrenUl && childrenUl.children.length > 0;
      if (!row) return;
      if (hasChildren) {
        li.classList.add("has-children");
        var btn = doc.createElement("button");
        btn.type = "button";
        btn.className = "toc-toggle";
        btn.setAttribute("aria-expanded", "true");
        btn.setAttribute("aria-label", "收起子目录");
        btn.innerHTML =
          '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>';
        row.insertBefore(btn, row.firstChild);
        // Papers with subsections start folded to keep the TOC compact.
        var level = /toc-level-(\d)/.exec(li.className);
        if (level && parseInt(level[1], 10) >= 2) {
          li.classList.add("collapsed");
          btn.setAttribute("aria-expanded", "false");
          btn.setAttribute("aria-label", "展开子目录");
        }
      } else if (childrenUl) {
        childrenUl.remove();
        var spacer = doc.createElement("span");
        spacer.className = "toc-toggle-spacer";
        spacer.setAttribute("aria-hidden", "true");
        row.insertBefore(spacer, row.firstChild);
      }
    });

    flat.parentNode.replaceChild(rootUl, flat);
    tree = rootUl;
    return rootUl;
  }

  function setToggleState(li, expanded) {
    var btn = li.querySelector(":scope > .toc-row > .toc-toggle");
    li.classList.toggle("collapsed", !expanded);
    if (btn) {
      btn.setAttribute("aria-expanded", String(expanded));
      btn.setAttribute("aria-label", expanded ? "收起子目录" : "展开子目录");
    }
  }

  function toggleItem(li) {
    if (!li) return;
    var expanded = li.classList.contains("collapsed");
    setToggleState(li, expanded);
  }

  /* ---------------- Headings & scroll spy ---------------- */

  function collectHeadings() {
    headings = [];
    if (!details) return;
    Array.prototype.forEach.call(details.querySelectorAll(".toc-link"), function (a) {
      var id = a.getAttribute("data-toc-target");
      var el = id ? doc.getElementById(id) : null;
      if (el) headings.push({ id: id, el: el });
    });
    measureHeadings();
  }

  function measureHeadings() {
    headingTops = headings.map(function (h) {
      return h.el.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0);
    });
  }

  function currentHeadingId() {
    if (!headings.length) return "";
    var docEl = doc.documentElement;
    var y = (window.scrollY || window.pageYOffset || 0);
    if (y + window.innerHeight >= docEl.scrollHeight - 4) {
      return headings[headings.length - 1].id;
    }
    var probe = y + SPY_OFFSET;
    var lo = 0;
    var hi = headingTops.length - 1;
    var ans = 0;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (headingTops[mid] <= probe) {
        ans = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return headings[ans].id;
  }

  function expandAncestors(link) {
    var li = link.closest("li.toc-item");
    if (!li) return;
    // Expand the item itself when it is a paper with subsections (level 2),
    // and always expand its ancestor groups.
    if (li.classList.contains("toc-level-2") && li.classList.contains("has-children")) {
      setToggleState(li, true);
    }
    var parentLi = li.parentElement ? li.parentElement.closest("li.toc-item") : null;
    while (parentLi) {
      if (parentLi.classList.contains("has-children")) setToggleState(parentLi, true);
      parentLi = parentLi.parentElement ? parentLi.parentElement.closest("li.toc-item") : null;
    }
  }

  function keepActiveVisible() {
    if (performance.now() - lastTocUserAction < 1500) return;
    var activeLinks = doc.querySelectorAll(".toc-link.is-active");
    Array.prototype.forEach.call(activeLinks, function (a) {
      var container = a.closest(".toc-drawer-body");
      if (!container && details && details.open) container = a.closest("details.toc .inner");
      if (!container) return;
      var cr = container.getBoundingClientRect();
      if (cr.width === 0 || cr.height === 0) return;
      var ar = a.getBoundingClientRect();
      if (ar.top < cr.top + 10 || ar.bottom > cr.bottom - 10) {
        var target = container.scrollTop + (ar.top - cr.top) - cr.height / 2 + ar.height / 2;
        container.scrollTo({
          top: Math.max(0, target),
          behavior: reduceMotion.matches ? "auto" : "smooth"
        });
      }
    });
  }

  function applyActive(id, force) {
    if (!force && id === activeId) return;
    activeId = id;
    var links = doc.querySelectorAll(".toc-link");
    Array.prototype.forEach.call(links, function (a) {
      var on = a.getAttribute("data-toc-target") === id;
      a.classList.toggle("is-active", on);
      if (on) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    });
    Array.prototype.forEach.call(links, function (a) {
      if (a.getAttribute("data-toc-target") === id) expandAncestors(a);
    });
    keepActiveVisible();
  }

  var spyFrame = null;
  function updateSpy(force) {
    if (!headings.length) return;
    if (!force && performance.now() < spyPausedUntil) return;
    applyActive(currentHeadingId(), force);
  }

  function onScroll() {
    if (spyFrame) return;
    spyFrame = window.requestAnimationFrame(function () {
      spyFrame = null;
      updateSpy(false);
    });
  }

  /* ---------------- Mobile drawer ---------------- */

  var fab = null;
  var drawer = null;
  var overlay = null;
  var drawerBody = null;
  var drawerOpen = false;

  function ensureDrawer() {
    if (drawer) return;
    fab = doc.createElement("button");
    fab.type = "button";
    fab.className = "toc-fab";
    fab.setAttribute("aria-label", "打开文章目录");
    fab.setAttribute("aria-controls", "toc-drawer");
    fab.setAttribute("aria-expanded", "false");
    fab.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg><span>目录</span>';

    overlay = doc.createElement("div");
    overlay.className = "toc-overlay";

    drawer = doc.createElement("aside");
    drawer.id = "toc-drawer";
    drawer.className = "toc-drawer";
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "true");
    drawer.setAttribute("aria-label", "文章目录");
    drawer.setAttribute("aria-hidden", "true");
    drawer.innerHTML =
      '<div class="toc-drawer-head"><span class="toc-drawer-title">目录</span><button type="button" class="toc-drawer-close" aria-label="关闭目录">×</button></div><div class="toc-drawer-body"></div>';
    drawerBody = drawer.querySelector(".toc-drawer-body");

    doc.body.appendChild(fab);
    doc.body.appendChild(overlay);
    doc.body.appendChild(drawer);

    fab.addEventListener("click", function () {
      if (drawerOpen) closeDrawer(true);
      else openDrawer();
    });
    overlay.addEventListener("click", function () {
      closeDrawer(true);
    });
    drawer.querySelector(".toc-drawer-close").addEventListener("click", function () {
      closeDrawer(true);
    });
  }

  function syncDrawerTree() {
    if (!drawerBody || !tree) return;
    drawerBody.innerHTML = "";
    var clone = tree.cloneNode(true);
    clone.classList.add("toc-tree-clone");
    drawerBody.appendChild(clone);
  }

  function openDrawer() {
    ensureDrawer();
    if (!tree) return;
    syncDrawerTree();
    drawerOpen = true;
    overlay.classList.add("is-visible");
    drawer.classList.add("is-open");
    drawer.setAttribute("aria-hidden", "false");
    fab.setAttribute("aria-expanded", "true");
    doc.documentElement.classList.add("toc-drawer-open");
    applyActive(activeId, true);
    lastTocUserAction = 0;
    keepActiveVisible();
    var closeBtn = drawer.querySelector(".toc-drawer-close");
    if (closeBtn) setTimeout(function () { closeBtn.focus(); }, 30);
  }

  function closeDrawer(returnFocus) {
    if (!drawer || !drawerOpen) return;
    drawerOpen = false;
    overlay.classList.remove("is-visible");
    drawer.classList.remove("is-open");
    drawer.setAttribute("aria-hidden", "true");
    fab.setAttribute("aria-expanded", "false");
    doc.documentElement.classList.remove("toc-drawer-open");
    if (returnFocus && fab) fab.focus();
  }

  /* ---------------- Anchor navigation ---------------- */

  var lastPushAt = 0;

  function goTo(id, options) {
    options = options || {};
    var isTop = !id || id === "top";
    var target = isTop ? null : doc.getElementById(id);
    if (!isTop && !target) return;

    var run = function () {
      var y = 0;
      if (target) {
        var top = target.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0);
        y = Math.max(0, Math.round(top - SCROLL_OFFSET));
      }
      if (options.push) {
        lastPushAt = performance.now();
        if (isTop) {
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
        } else {
          window.history.pushState(null, "", "#" + encodeURIComponent(id));
        }
      }
      var smooth = options.smooth && !reduceMotion.matches;
      window.scrollTo({ top: y, behavior: smooth ? "smooth" : "auto" });
      if (isTop) {
        updateSpy(true);
      } else {
        applyActive(id, true);
      }
      if (smooth) {
        spyPausedUntil = performance.now() + 4000;
        var resume = function () {
          window.removeEventListener("scrollend", resume);
          spyPausedUntil = 0;
          updateSpy(false);
        };
        window.addEventListener("scrollend", resume);
        window.setTimeout(function () {
          if (spyPausedUntil) {
            window.removeEventListener("scrollend", resume);
            spyPausedUntil = 0;
            updateSpy(false);
          }
        }, 3600);
      } else {
        spyPausedUntil = 0;
        window.setTimeout(function () {
          updateSpy(false);
        }, 60);
      }
    };

    if (window.__pbMathReady && typeof window.__pbMathReady.then === "function") {
      window.__pbMathReady.then(run);
    } else {
      run();
    }
  }

  function handleAnchorClick(event) {
    var target = event.target;
    if (!target || !target.closest) return;

    var toggle = target.closest(".toc-toggle");
    if (toggle) {
      event.preventDefault();
      event.stopPropagation();
      toggleItem(toggle.closest("li.toc-item"));
      return;
    }

    var link = target.closest("a[href]");
    if (!link) return;
    var href = link.getAttribute("href") || "";
    if (href.charAt(0) !== "#") return;
    var id = decodeHash(href.slice(1));
    if (id && id !== "top" && !doc.getElementById(id)) return;

    event.preventDefault();
    event.stopPropagation();

    if (link.closest(".toc-drawer")) {
      closeDrawer(false);
    } else if (details && link.closest("#post-toc") && !wideQuery.matches) {
      // On narrow screens collapse the inline TOC after jumping.
      suppressToggleSave = true;
      details.open = false;
      suppressToggleSave = false;
    }
    goTo(id, { smooth: true, push: true });
  }

  function restoreFromLocation() {
    var hash = window.location.hash || "";
    if (hash.length < 2) return;
    var id = decodeHash(hash.slice(1));
    if (id === "top" || doc.getElementById(id)) {
      goTo(id, { smooth: false, push: false });
    }
  }

  /* ---------------- TOC open/closed state ---------------- */

  function syncDetailsToViewport() {
    if (!details) return;
    suppressToggleSave = true;
    if (wideQuery.matches) {
      var stored = null;
      try {
        stored = window.localStorage.getItem("pb-toc-open");
      } catch (e) { /* ignore */ }
      details.open = stored !== "0";
    } else {
      details.open = false;
    }
    suppressToggleSave = false;
  }

  /* ---------------- Init ---------------- */

  function initToc() {
    if (!details) return;
    doc.body.classList.add("has-toc");
    buildTree();
    if (!tree) return;
    collectHeadings();

    syncDetailsToViewport();
    if (wideQuery.addEventListener) {
      wideQuery.addEventListener("change", syncDetailsToViewport);
    } else if (wideQuery.addListener) {
      wideQuery.addListener(syncDetailsToViewport);
    }
    details.addEventListener("toggle", function () {
      if (suppressToggleSave) return;
      if (wideQuery.matches) {
        try {
          window.localStorage.setItem("pb-toc-open", details.open ? "1" : "0");
        } catch (e) { /* ignore */ }
      }
    });

    // Keep auto-scrolling the TOC paused briefly while the user browses it.
    ["wheel", "touchstart", "pointerdown"].forEach(function (evt) {
      doc.addEventListener(evt, function (e) {
        if (e.target.closest && e.target.closest(".toc-drawer-body, #post-toc .inner")) {
          lastTocUserAction = performance.now();
        }
      }, { passive: true });
    });

    ensureDrawer();
  }

  function init() {
    initToc();

    doc.addEventListener("click", handleAnchorClick, true);

    doc.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && drawerOpen) {
        closeDrawer(true);
        return;
      }
      if (e.key === "Tab" && drawerOpen && drawer) {
        var focusable = drawer.querySelectorAll('button, a[href], [tabindex]:not([tabindex="-1"])');
        if (!focusable.length) return;
        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        if (e.shiftKey && doc.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && doc.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", function () {
      window.clearTimeout(init.resizeTimer);
      init.resizeTimer = window.setTimeout(function () {
        measureHeadings();
        updateSpy(true);
      }, 180);
    });
    window.addEventListener("popstate", function () {
      restoreFromLocation();
    });

    doc.addEventListener("pb:layout", function () {
      measureHeadings();
      updateSpy(false);
    });
    doc.addEventListener("pb:mathready", function () {
      measureHeadings();
      updateSpy(true);
    });
    window.addEventListener("load", function () {
      measureHeadings();
      if (window.location.hash && window.location.hash.length > 1 && performance.now() - lastPushAt > 1200) {
        restoreFromLocation();
      }
      updateSpy(true);
    });

    var ready = window.__pbMathReady || Promise.resolve();
    ready.then(function () {
      measureHeadings();
      if (window.location.hash && window.location.hash.length > 1 && performance.now() - lastPushAt > 1200) {
        restoreFromLocation();
      } else {
        updateSpy(true);
      }
    });
  }

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
