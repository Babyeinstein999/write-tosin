(function () {
  "use strict";

  var MEASUREMENT_ID = "G-1X3D0KHK1N";
  var STORAGE_KEY = "writetosin-analytics-consent";
  var style = document.createElement("style");

  style.textContent = [
    "#wt-consent-banner{position:fixed;z-index:99999;left:16px;right:16px;bottom:16px;max-width:760px;margin:0 auto;padding:20px;border:1px solid var(--line,#dbe2ee);border-radius:18px;background:var(--panel,#fff);color:var(--text,#172554);box-shadow:0 16px 48px rgba(15,23,42,.2);font:14px/1.55 Inter,system-ui,sans-serif}",
    "#wt-consent-banner[hidden],#wt-cookie-settings[hidden]{display:none}",
    "#wt-consent-banner h2{font:700 19px/1.25 Inter,system-ui,sans-serif;margin:0 0 7px;color:var(--ink,#172554)}",
    "#wt-consent-banner p{margin:0 0 14px;color:var(--muted,#64748b)}",
    "#wt-consent-banner a{color:var(--blue,#3456d1);text-decoration:underline}",
    ".wt-consent-actions{display:flex;flex-wrap:wrap;gap:9px;align-items:center}",
    ".wt-consent-actions button,#wt-cookie-settings{border:1px solid var(--line,#dbe2ee);border-radius:10px;padding:10px 15px;font:600 13px Inter,system-ui,sans-serif;cursor:pointer}",
    "#wt-accept{background:var(--btn,#3456d1);border-color:var(--btn,#3456d1);color:#fff}",
    "#wt-reject{background:transparent;color:var(--text,#172554)}",
    "#wt-cookie-settings{position:fixed;z-index:99998;right:16px;bottom:16px;background:var(--panel,#fff);color:var(--text,#172554);box-shadow:0 4px 18px rgba(15,23,42,.12)}",
    "@media(max-width:520px){#wt-consent-banner{left:10px;right:10px;bottom:10px;padding:16px}.wt-consent-actions button{flex:1}#wt-cookie-settings{right:10px;bottom:10px}}"
  ].join("");
  document.head.appendChild(style);

  var banner = document.createElement("section");
  banner.id = "wt-consent-banner";
  banner.setAttribute("role", "dialog");
  banner.setAttribute("aria-label", "Analytics privacy choices");
  banner.setAttribute("aria-describedby", "wt-consent-copy");
  banner.hidden = true;
  banner.innerHTML =
    '<h2>Help us improve WriteTosin</h2>' +
    '<p id="wt-consent-copy">With your permission, we use Google Analytics to understand visits and how people use the site. Analytics is optional. You can accept or reject it, and change your choice later. Read our <a href="/privacy.html">Privacy Policy</a> and <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">how Google uses information</a>.</p>' +
    '<div class="wt-consent-actions"><button type="button" id="wt-accept">Accept analytics</button><button type="button" id="wt-reject">Reject optional analytics</button></div>';
  document.body.appendChild(banner);

  var settings = document.createElement("button");
  settings.type = "button";
  settings.id = "wt-cookie-settings";
  settings.textContent = "Privacy settings";
  settings.setAttribute("aria-label", "Change analytics privacy settings");
  settings.hidden = true;
  document.body.appendChild(settings);

  function getChoice() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (error) { return null; }
  }

  function saveChoice(choice) {
    try { localStorage.setItem(STORAGE_KEY, choice); } catch (error) {}
  }

  function startAnalytics() {
    if (window.__wtAnalyticsStarted) return;
    window.__wtAnalyticsStarted = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("consent", "default", {
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied"
    });
    window.gtag("consent", "update", { analytics_storage: "granted" });
    window.gtag("js", new Date());
    window.gtag("config", MEASUREMENT_ID);

    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(MEASUREMENT_ID);
    document.head.appendChild(script);
  }

  function showBanner() {
    banner.hidden = false;
    settings.hidden = true;
    document.getElementById("wt-accept").focus();
  }

  function choose(choice) {
    saveChoice(choice);
    banner.hidden = true;
    settings.hidden = false;
    if (choice === "accepted") startAnalytics();
  }

  document.getElementById("wt-accept").addEventListener("click", function () {
    choose("accepted");
  });
  document.getElementById("wt-reject").addEventListener("click", function () {
    choose("rejected");
  });
  settings.addEventListener("click", showBanner);

  var choice = getChoice();
  if (choice === "accepted") {
    settings.hidden = false;
    startAnalytics();
  } else if (choice === "rejected") {
    settings.hidden = false;
  } else {
    showBanner();
  }
})();