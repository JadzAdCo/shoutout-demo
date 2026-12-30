/* FLOQR feature header standard (owner decision, Dec 30 2026, issue 12).
 *
 * One 56 px bar on every feature screen: Back on the left, the feature icon and screen name centred on one line,
 * at most one action on the right. No big centred logo, no Beta pill, no action repeated elsewhere on the screen.
 *
 * A page opts in with a script tag after its main content:
 *   <script src="./floqr-feature-header.js" data-fh='{"nameKey":"page.sinema.title","name":"Si-nema",
 *     "action":{"key":"featureHeader.myTickets","label":"My tickets","href":"./patron-portal.html?tab=passes"}}'></script>
 * The page's own #floqrGlobalBack is moved into the bar (its handlers stay), the first existing feature icon is
 * copied (so the chrome scheme still styles it), and the old hero keeps its text and status lines but loses its logos.
 * Nothing is stored and no data is read. */
(function () {
  "use strict";
  var script = document.currentScript;
  if (!script || document.querySelector(".floqr-fh")) return;
  var cfg;
  try { cfg = JSON.parse(script.getAttribute("data-fh") || "{}"); } catch (_) { cfg = {}; }
  var main = document.querySelector("main") || document.body;
  var back = document.getElementById("floqrGlobalBack");
  var hero = main.querySelector("header.topbar");
  if (!cfg.name || !main) return;

  var bar = document.createElement("div");
  bar.className = "floqr-fh";
  bar.setAttribute("role", "banner");

  var left = document.createElement("div");
  left.className = "floqr-fh-back";
  if (back) left.appendChild(back);
  bar.appendChild(left);

  var mid = document.createElement("div");
  mid.className = "floqr-fh-title";
  var icon = (hero && hero.querySelector("img[data-floqr-chrome-icon]")) || null;
  if (icon) {
    var copy = icon.cloneNode(false);
    copy.className = "floqr-fh-icon";
    copy.setAttribute("alt", "");
    copy.setAttribute("width", "28");
    copy.setAttribute("height", "28");
    mid.appendChild(copy);
  } else if (cfg.iconSrc) {
    var img = document.createElement("img");
    img.className = "floqr-fh-icon";
    img.src = cfg.iconSrc;
    img.alt = "";
    img.width = 28;
    img.height = 28;
    mid.appendChild(img);
  }
  var name = document.createElement("strong");
  name.className = "floqr-fh-name";
  if (cfg.nameKey) name.setAttribute("data-i18n", cfg.nameKey);
  name.textContent = cfg.name;
  mid.appendChild(name);
  bar.appendChild(mid);

  var right = document.createElement("div");
  right.className = "floqr-fh-action";
  if (cfg.action && cfg.action.href && cfg.action.label) {
    var link = document.createElement("a");
    link.className = "buttonlike floqr-fh-action-link";
    link.setAttribute("href", cfg.action.href);
    if (cfg.action.key) link.setAttribute("data-i18n", cfg.action.key);
    link.textContent = cfg.action.label;
    right.appendChild(link);
  }
  bar.appendChild(right);

  main.insertBefore(bar, main.firstChild);
  if (hero) hero.classList.add("floqr-fh-collapsed");
  document.documentElement.classList.add("floqr-fh-on");
})();
