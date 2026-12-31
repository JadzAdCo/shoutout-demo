/* s3.4.027: which pages wear the shared FLOQR site chrome, and why the rest do not.
   Shared by scripts/apply-s3-4-027-site-chrome.js and functions/site-chrome-pages.test.js.
   A new root .html page must be listed here, or the test fails.

   Full chrome = Site chrome early paint (floqr.isSiteChrome → html[data-floqr-chrome]) +
   floqr-chrome-scheme.js + floqr-chrome-audit.js + floqr-i18n.js (language) + floqr-nav.js (Back). */
"use strict";

// Patron, venue, staff and admin pages.
exports.FULL = [
  "ad-invoice.html", "ad-service.html", "ad-submit.html", "admin.html", "approve-shoutouts.html", "free-shoutout.html", "beta.html", "beta-invite.html", "botdee.html", "botdee-name-consent.html", "botdee-portrait.html", "club-profile.html",
  "commerce.html", "features-smartview.html", "floqcast-preview.html", "floqcast-search.html",
  "floqr-oidc-authorize.html", "guest-list.html", "index.html", "master-admin.html", "mingl-chat.html",
  "legal.html", "mingl-gist.html", "pass.html", "patron-portal.html", "payment-return.html", "pickup.html", "privacy.html",
  "promoter-admin.html", "role-profiles.html", "role-request.html", "rydr.html", "scheduling.html", "services.html",
  "shoutout-search.html", "sinema.html", "sms-consent.html", "stop-messages.html", "staff-worksheet.html", "template-tags.html",
  "translate.html", "translation-policy.html", "vip-door.html", "vip-terms.html", "vip.html"
];

// Pop-out windows opened from BOT DEE / FloqCAST: chrome colors + language, no Back button.
exports.POPOUT = ["botdee-photo-popout.html", "botdee-vip-popout.html", "suprstar-live-popout.html"];

// Pages with a reason to skip the chrome. Every other root page must match one of these.
exports.EXEMPT = [
  {re: /^free-shoutout-corner\.html$/, why: "code laid over the ads on a bar's TV"},
  {re: /^guest-alerts\.html$/, why: "test of BOT DEE's alerts for restaurant guests: wears the site chrome, but guests have their own language choice and no menus or Back"},
  {re: /^page-update\.html$/, why: "form for businesses without a FloqR account, in the design the owner approved; no patron menus or themes"},
  {re: /^(club-embed|schedule-embed)\.html$/, why: "embedded on a club's own website in the club's branding"},
  {re: /^(bartr|suprstr-search|demo-signin|displays)\.html$/, why: "redirect-only page"},
  {re: /^display(2|-error)?\.html$/, why: "LED / venue display screen"},
  {re: /^botdee-(shoutout|version)-smartview-preview\.html$|^botdee-smartview-headless\.html$/, why: "SMARTview render surface"},
  {re: /preview|review|-qa|qa-|screenshot|stage|-demo|scheme-icons|feature-tests|firestore-rebrand|seed|auth-debug|mobile-test-checklist|onboard-dc-venues|^nfl-|^nba-|^jersey-|^maryland-|^heist-|^rydr-logo/, why: "internal preview, QA, seed or design-review page"}
];

exports.EARLY_PAINT = `  <script>
    /* Paint Site chrome before CSS so this page matches Appearance (s3.4.027 site chrome). */
    try{
      var __floqrChromeMap={0:"nightlife",1:"traditional",2:"blackTiffany",3:"whiteBlack",4:"purpleWhite",5:"blackDarkGreen"};
      var __floqrChromeRaw=localStorage.getItem("floqr.isSiteChrome");
      var __floqrChrome=__floqrChromeMap[__floqrChromeRaw];
      if(!__floqrChrome){
        var __legacy=String(localStorage.getItem("floqr.uiChrome")||"").trim();
        /* Old uiChrome "blackDarkGreen" meant purple; floqr-chrome-scheme.js migrates it to purpleWhite (s3.4.038). */
        if(__legacy==="blackDarkGreen") __floqrChrome="purpleWhite";
        else if(__legacy==="traditional"||__legacy==="nightlife"||__legacy==="blackTiffany"||__legacy==="whiteBlack"||__legacy==="purpleWhite") __floqrChrome=__legacy;
      }
      if(__floqrChrome){
        document.documentElement.setAttribute("data-floqr-chrome",__floqrChrome);
        document.documentElement.setAttribute("data-is-site-chrome",String(__floqrChromeRaw!=null&&__floqrChromeRaw!==""?__floqrChromeRaw:({nightlife:0,traditional:1,blackTiffany:2,whiteBlack:3,purpleWhite:4,blackDarkGreen:5})[__floqrChrome]));
      }
    }catch(_){}
  </script>
`;

// Listed chrome pages win over the name patterns (floqcast-preview.html is a patron page).
exports.exemptReason = name => (exports.FULL.includes(name) || exports.POPOUT.includes(name)
  ? ""
  : (exports.EXEMPT.find(e => e.re.test(name)) || {}).why || "");
