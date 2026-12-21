/* WriteTosin appearance controls: system preference by default, with saved manual overrides. */
(() => {
  const KEY = "writetosin-theme";
  const root = document.documentElement;
  const systemDark = () => window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const saved = () => {
    try { const value = localStorage.getItem(KEY); return ["light", "dark"].includes(value) ? value : "system"; }
    catch { return "system"; }
  };
  const current = () => saved() === "system" ? (systemDark() ? "dark" : "light") : saved();
  const apply = mode => {
    root.setAttribute("data-theme", mode === "system" ? (systemDark() ? "dark" : "light") : mode);
    try { if (mode === "system") localStorage.removeItem(KEY); else localStorage.setItem(KEY, mode); } catch {}
    update();
  };
  let toggle, auto;
  const update = () => {
    if (!toggle) return;
    const dark = current() === "dark";
    toggle.textContent = dark ? "☀  Light mode" : "☾  Dark mode";
    toggle.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    toggle.setAttribute("aria-pressed", String(dark));
    auto.hidden = saved() === "system";
  };
  const group = document.createElement("div");
  group.className = "wt-theme-controls";
  toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "wt-theme-toggle";
  toggle.addEventListener("click", () => apply(current() === "dark" ? "light" : "dark"));
  auto = document.createElement("button");
  auto.type = "button";
  auto.className = "wt-theme-auto";
  auto.textContent = "Auto";
  auto.setAttribute("aria-label", "Use device appearance setting");
  auto.title = "Use device appearance setting";
  auto.addEventListener("click", () => apply("system"));
  group.append(toggle, auto);
  document.body.append(group);
  apply(saved());
  if (window.matchMedia) {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const changed = () => { if (saved() === "system") { root.setAttribute("data-theme", systemDark() ? "dark" : "light"); update(); } };
    if (media.addEventListener) media.addEventListener("change", changed);
    else if (media.addListener) media.addListener(changed);
  }
})();