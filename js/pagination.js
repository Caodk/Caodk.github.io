/* Pagination quick-jump: numeric page input + month selector. */
(function () {
  "use strict";

  var nav = document.querySelector(".pagination-wrap[data-total]");
  if (!nav) return;

  var total = parseInt(nav.getAttribute("data-total"), 10) || 1;
  var current = parseInt(nav.getAttribute("data-current"), 10) || 1;
  var firstUrl = nav.getAttribute("data-first-url") || "/";

  function pageUrl(n) {
    if (n <= 1) return firstUrl;
    var base = firstUrl;
    if (base.charAt(base.length - 1) !== "/") base += "/";
    return base + "page/" + n + "/";
  }

  var form = nav.querySelector(".pagination-jump");
  var input = nav.querySelector(".pagination-jump-input");
  var error = nav.querySelector(".pagination-jump-error");

  function setError(message) {
    if (error) error.textContent = message || "";
    if (input) {
      input.classList.toggle("is-invalid", Boolean(message));
      if (message) input.focus();
    }
  }

  if (form && input) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var raw = String(input.value || "").trim();
      if (!/^\d+$/.test(raw)) {
        setError("请输入 1–" + total + " 的页码");
        return;
      }
      var page = parseInt(raw, 10);
      if (page < 1 || page > total) {
        setError("页码范围：1–" + total);
        return;
      }
      setError("");
      if (page === current) {
        input.blur();
        window.scrollTo({
          top: 0,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
        });
        return;
      }
      window.location.href = pageUrl(page);
    });

    input.addEventListener("input", function () {
      if (error && error.textContent) setError("");
    });
  }
})();
