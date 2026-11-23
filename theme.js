(function () {
  var KEY = "advtage.themePreference";
  var VALID = { "system": true, "advtage-dark": true, "advtage-light": true };
  var root = document.documentElement;
  var select = document.getElementById("theme-select");
  var mql = window.matchMedia ? window.matchMedia("(prefers-color-scheme: light)") : null;

  function readPreference() {
    try {
      var p = localStorage.getItem(KEY);
      if (VALID[p]) return p;
    } catch (e) {}
    return "system";
  }

  function resolve(pref) {
    if (pref === "system") {
      return mql && mql.matches ? "advtage-light" : "advtage-dark";
    }
    return pref;
  }

  function apply(pref) {
    root.setAttribute("data-theme", resolve(pref));
  }

  var preference = readPreference();
  if (select) select.value = preference;
  apply(preference);

  if (select) {
    select.addEventListener("change", function () {
      preference = select.value;
      if (!VALID[preference]) preference = "system";
      try { localStorage.setItem(KEY, preference); } catch (e) {}
      apply(preference);
    });
  }

  function onSystemChange() {
    if (preference === "system") apply("system");
  }

  if (mql) {
    if (mql.addEventListener) mql.addEventListener("change", onSystemChange);
    else if (mql.addListener) mql.addListener(onSystemChange);
  }
})();
