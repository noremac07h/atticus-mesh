(function () { // The appearance button: Auto (match the system), then Light, then Dark.
  var KEY = "atticus-theme", root = document.documentElement, ORDER = ["auto", "light", "dark"];
  var svg = function (p) { return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>"; };
  var ICON = {
    auto: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" stroke="none"/>'),
    light: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'),
    dark: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>')
  };
  var NAME = { auto: "Match the system", light: "Light", dark: "Dark" };
  var get = function () { try { var t = localStorage.getItem(KEY); return t === "light" || t === "dark" ? t : "auto"; } catch (e) { return "auto"; } };
  function apply(t) {
    if (t === "auto") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", t);
    // The browser bar colour: with a choice made, use that theme's colour instead of the system's.
    var forced = document.getElementById("tc-forced"); if (forced) forced.remove();
    if (t !== "auto") {
      var src = document.querySelector('meta[name="theme-color"][media*="' + t + '"]');
      if (src) { var m = document.createElement("meta"); m.name = "theme-color"; m.id = "tc-forced"; m.content = src.content; document.head.prepend(m); }
    }
    document.querySelectorAll("[data-theme-toggle]").forEach(function (b) {
      b.innerHTML = ICON[t];
      var next = ORDER[(ORDER.indexOf(t) + 1) % 3];
      b.title = "Appearance: " + NAME[t] + ". Click for " + NAME[next].toLowerCase() + ".";
      b.setAttribute("aria-label", "Appearance: " + NAME[t] + ". Change appearance");
    });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-theme-toggle]"); if (!b) return;
    var t = ORDER[(ORDER.indexOf(get()) + 1) % 3];
    try { localStorage.setItem(KEY, t); } catch (err) {}
    apply(t);
  });
  window.addEventListener("storage", function (e) { if (e.key === KEY) apply(get()); });
  apply(get());
})();
