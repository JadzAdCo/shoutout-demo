/* The small page Xibo lays over the ads: only the bar's changing code (ADR 0059). */
(function () {
  "use strict";
  if (!firebase.apps.length) firebase.initializeApp(window.firebaseConfig);
  const query = new URLSearchParams(location.search);
  window.FLOQRFreeShoutoutCode.start(query.get("location"), query.get("k"));
})();
