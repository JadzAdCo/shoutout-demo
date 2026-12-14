/* Mini Search SMARTnotifications (s3.4.059). Pure layout maths, no storage, no network.
   When the Search page has more than one SMARTnotification, each becomes a Mini card. The card height is the free
   space above the feature icons divided by the number of cards, kept between MIN_H and MAX_H. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FLOQRSmartMini = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const MIN_H = 48;
  const MAX_H = 96;
  const GAP = 6;
  const MORE_H = 28;
  const FULL_AT = 84;
  const MID_AT = 60;

  function levelFor(height) {
    if (height >= FULL_AT) return "full";
    if (height >= MID_AT) return "mid";
    return "tight";
  }

  /** layout(availablePx, count) -> {shown, hidden, height, level, gap}. Never shows fewer than one card. */
  function layout(availablePx, count) {
    const n = Math.max(0, Math.floor(Number(count) || 0));
    const avail = Math.max(MIN_H, Math.floor(Number(availablePx) || 0));
    if (!n) return {shown: 0, hidden: 0, height: MIN_H, level: "tight", gap: GAP};
    const fitAll = Math.floor((avail + GAP) / (MIN_H + GAP));
    let shown = n;
    if (n > fitAll) {
      const room = Math.floor((avail - MORE_H) / (MIN_H + GAP));
      shown = Math.max(1, Math.min(n, room));
    }
    const hidden = n - shown;
    const space = avail - (hidden ? MORE_H + GAP : 0);
    const raw = Math.floor((space - GAP * (shown - 1)) / shown);
    const height = Math.max(MIN_H, Math.min(MAX_H, raw));
    return {shown, hidden, height, level: levelFor(height), gap: GAP};
  }

  /** Free pixels between the top of the Mini stack and the feature icons, with a small bottom margin. */
  function availableSpace(viewportHeight, hostTop, gridHeight) {
    const space = Number(viewportHeight) - Number(hostTop) - Number(gridHeight || 0) - 16;
    return Math.max(MIN_H, Math.floor(Number.isFinite(space) ? space : MIN_H));
  }

  return {MIN_H, MAX_H, GAP, MORE_H, FULL_AT, MID_AT, levelFor, layout, availableSpace};
});
