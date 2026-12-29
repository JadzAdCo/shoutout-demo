"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vip = require("./headless-vip-core");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("Mezzanine at Aurelia lists V1–V4 and AURELIA SUITE, not a miss", () => {
  const club = vip.resolveClubQuery("Aurelia");
  assert.equal(club, "temp-democlub-1");
  const match = vip.resolveSectionQuery(club, "Mezzanine");
  assert.equal(match.ok, false);
  assert.equal(match.reason, "area");
  const ids = match.matches.map(row => row.id);
  assert.deepEqual(ids.sort(), [
    "aurelia-aurelia-suite",
    "aurelia-v1",
    "aurelia-v2",
    "aurelia-v3",
    "aurelia-v4"
  ]);
  const v1 = vip.resolveSectionQuery(club, "V1");
  assert.equal(v1.ok, true);
  assert.equal(v1.matches[0].id, "aurelia-v1");
});

test("VIP execute prompts vs how-to", () => {
  assert.equal(vip.isVipExecutePrompt("VIP reserV"), true);
  assert.equal(vip.isVipExecutePrompt("hold a table at Aurelia"), false);
  assert.equal(vip.isVipExecutePrompt("book a table"), false);
  assert.equal(vip.isVipExecutePrompt("do a reservation"), false);
  assert.equal(vip.isVipExecutePrompt("I want a reservation at Aurelia"), false);
  assert.equal(vip.isVipExecutePrompt("Do a visit reservation at Aurelia"), false);
  assert.equal(vip.isVipExecutePrompt("VIP reserv at Aurelia"), false);
  assert.equal(vip.isVipExecutePrompt("how do I book a VIP table"), false);
  assert.equal(vip.isVipExecutePrompt("throw a shoutout at Aurelia"), false);
  assert.equal(vip.isVipExecutePrompt(
    "Place SMARTview for milan Fashion Week. What would you like to do — reserve a VIP reserV table, throw a ShoutOut, or just talk?"
  ), false);
  assert.equal(vip.isVipExecutePrompt("Invite lorna"), false);
  assert.equal(vip.isVipExecutePrompt("invite @lornaawuro"), false);
  assert.equal(vip.isVipExecutePrompt("open a room smart card"), false);
  assert.equal(vip.isVipExecutePrompt("open a room smart card with reservations"), false);
  assert.equal(vip.isVipExecutePrompt("Open a room smart card for reservations in Miami"), false);
  assert.equal(vip.isVipExecutePrompt("Let's talk about reservations for Milan"), false);
  assert.equal(vip.isVipExecutePrompt("hold a table at Aurelia Friday V1"), false);
});

test("VIP card nights and 2D area map", () => {
  const nights = vip.nightOptions(vip.tonightIso());
  assert.ok(nights.length >= 7);
  assert.equal(nights[0].prompt, "tonight");
  assert.equal(nights[0].label, "Tonight");
  assert.equal(nights[1].iso, vip.addDaysIso(vip.tonightIso(), 1));
  const parsed = vip.parseVipExecute("book a table at Aurelia");
  let draft = vip.mergeInteractiveDraft(null, parsed);
  const overview = vip.mapLiteForClub(draft.clubQuery, draft);
  assert.ok(overview);
  assert.match(overview.imageUrl, /aurelia-floor-map/);
  assert.equal(overview.selectedAreaId, "");
  assert.ok(overview.areas.some(row => /mezzanine/i.test(row.name)));
  draft = vip.applySectionMatch(draft, "Mezzanine").draft;
  const mezz = vip.mapLiteForClub(draft.clubQuery, draft);
  assert.ok(/mezzanine/i.test(mezz.selectedAreaName));
  assert.ok(mezz.tables.some(row => row.label === "V1"));
  assert.equal(vip.isOverviewPrompt("all areas"), true);
  assert.equal(vip.isFloorNavPrompt("Floor", {clubQuery: "decades-washington-dc"}), true);
  assert.equal(vip.isInteractiveFollowUp("Floor", {clubQuery: "decades-washington-dc"}), true);
  assert.equal(vip.isInteractiveFollowUp("hello", {clubQuery: "temp-democlub-1"}), false);
});

test("changing area or table drops a stale hold", () => {
  const held = {
    clubQuery: "temp-democlub-1",
    night: vip.tonightIso(),
    sectionId: "aurelia-v1",
    sectionLabel: "V1",
    partySize: 2,
    holdId: "hold-v1",
    consentId: "consent-v1"
  };
  const same = vip.detachStaleHold(held, held);
  assert.equal(same.holdId, "hold-v1");
  const overview = vip.detachStaleHold(held, {...held, sectionId: "", sectionLabel: "", matches: []});
  assert.equal(overview.holdId, "");
  assert.equal(overview.consentId, "");
  const otherTable = vip.detachStaleHold(held, {...held, sectionId: "aurelia-v2", sectionLabel: "V2"});
  assert.equal(otherTable.holdId, "");
  const otherNight = vip.detachStaleHold(held, {...held, night: vip.addDaysIso(held.night, 1)});
  assert.equal(otherNight.holdId, "");
});

test("Aurelia display name hides demo slug", () => {
  assert.equal(vip.clubDisplayName("temp-democlub-1"), "Aurelia");
  assert.equal(vip.parseNight("tonight (Nov 19)"), vip.tonightIso());
  const parsed = vip.parseVipExecute("v2, 4 people");
  assert.equal(parsed.sectionQuery.toLowerCase(), "v2");
  assert.equal(parsed.partySize, 4);
});

test("repeating the selected table is a re-select, not an auto-hold", () => {
  const parsed = vip.parseVipExecute("VIP reserV at Aurelia");
  let draft = vip.mergeInteractiveDraft(null, parsed);
  draft = vip.applySectionMatch(draft, "V1").draft;
  assert.equal(draft.sectionId, "aurelia-v1");
  assert.equal(vip.isRepeatSelectedSection("V1", draft), true);
  assert.equal(vip.isConfirmHoldPrompt("V1"), false);
  assert.equal(vip.isConfirmHoldPrompt("hold it"), true);
  assert.equal(vip.clampPartySize, undefined, "a party is never cut down quietly");
  assert.ok(vip.listBookableVenues().some(row => row.id === "temp-democlub-1"));
});

test("Mezzanine follow-up after a VIP draft", () => {
  const parsed = vip.parseVipExecute("VIP reserV at Aurelia");
  assert.equal(parsed.clubQuery, "temp-democlub-1");
  const draft = vip.mergeInteractiveDraft(null, parsed);
  assert.equal(vip.isInteractiveFollowUp("Mezzanine", draft), true);
  const applied = vip.applySectionMatch(draft, "Mezzanine");
  assert.equal(applied.draft.sectionId, "");
  assert.ok(applied.draft.matches.length >= 5);
  const ask = vip.missingAsk(["section"], applied.draft);
  assert.match(ask, /V1/);
});

test("session intercepts headless VIP and fuzzy createVipHold", () => {
  const session = read("functions/bot-dee-functions.js");
  assert.match(session, /tryHeadlessVip/);
  assert.match(session, /isVipExecutePrompt/);
  assert.match(session, /headlessVipDraft/);
  assert.match(session, /if \(!merged\.holdId\)/);
  assert.match(session, /detachStaleHold/);
  assert.match(session, /releaseVipHold/);
  assert.match(session, /holdGone/);
  assert.match(session, /the VIP reserV hold/);
  assert.match(session, /mode: "cancelled"/);
  assert.match(session, /wantsTerms/);
  assert.match(session, /wantsHold = parsed.confirmHold/);
  assert.match(session, /getVipFloorStatus/);
  assert.doesNotMatch(session, /repeatingTable/);
  assert.match(session, /clubDisplayName/);
  assert.match(session, /Tap Hold it/);
  assert.match(session, /VIP reserV could not place that hold/);
  assert.match(session, /vipExecute = !reservationRoomAsk && !reservationAttached\.handled && \(\s*parserForceVip \|\| \(!placeQuoted && !chatLike && !roomTakesPriority/);
  assert.match(session, /!generalQuestion\s*&& \(sessionWorkflow\.intents \|\| \[\]\)\.includes\("reserve"\)/);
  const shoutIdx = session.indexOf("} else if (shoutExecute) {");
  const vipIdx = session.indexOf("} else if (vipExecute) {");
  const roomIdx = session.indexOf("} else if (roomAttached.handled) {");
  assert.ok(shoutIdx > 0 && vipIdx > shoutIdx && roomIdx > vipIdx);
  const tools = read("functions/bot-dee-tools.js");
  assert.match(tools, /resolveSectionQuery/);
  assert.match(tools, /getVipAvailability/);
  assert.match(tools, /nightForTool\(args\?\.night\)/);
  assert.doesNotMatch(tools, /tonightIso\(\)/, "a tool never fills in tonight");
  assert.match(tools, /That table could not be held/);
  assert.match(tools, /async function releaseVipHold/);
  assert.match(tools, /async function getVipFloorStatus/);
  assert.match(tools, /botDeePopout: true/);
  assert.match(tools, /botdee-vip-popout.html/);
  assert.doesNotMatch(tools, /passHref: "\.\/vip\.html/);
  assert.match(tools, /return toolError\(error\)/);
  const core = read("functions/bot-dee-core.js");
  assert.match(core, /getVipAvailability/);
  assert.match(core, /isVipExecutePrompt/);
});

test("VIP follow-up does not swallow people lookup or hello", () => {
  const parsed = vip.parseVipExecute("VIP reserV at Aurelia");
  const draft = vip.mergeInteractiveDraft(null, parsed);
  assert.equal(vip.isInteractiveFollowUp("hello", draft), false);
  assert.equal(vip.isInteractiveFollowUp("Who is Don Banyong", draft), false);
  assert.equal(vip.isInteractiveFollowUp("What are the two types of ages", draft), false);
  assert.equal(vip.isInteractiveFollowUp("version", draft), false);
  assert.equal(vip.isInteractiveFollowUp("Ver", draft), false);
  assert.equal(vip.extractSectionNeedle("Who is Don Banyong"), "");
  assert.equal(vip.extractSectionNeedle("hello"), "");
  assert.equal(vip.isInteractiveFollowUp("V1", draft), true);
  assert.equal(vip.isInteractiveFollowUp("I agree", draft), true);
  assert.equal(vip.isInteractiveFollowUp("hold it", draft), true);
  assert.equal(vip.isInteractiveFollowUp("confirm room smartview", draft), false);
  assert.equal(vip.isConfirmHoldPrompt("confirm"), true);
});

test("Aurelia plan loads from packaged functions/vip-plans", () => {
  const packaged = path.join(root, "functions/vip-plans/aurelia.json");
  assert.ok(fs.existsSync(packaged));
  const plan = vip.loadPlan("temp-democlub-1");
  assert.ok(plan);
  assert.match(String(plan.image?.file || ""), /aurelia-floor-map/);
  assert.ok((plan.areas || []).some(row => /mezzanine/i.test(`${row.name || ""} ${row.defaultName || ""}`)));
  const core = read("functions/headless-vip-core.js");
  assert.match(core, /path\.join\(__dirname, "vip-plans"/);
  assert.match(core, /path\.join\(__dirname, "\.\.", "vip-plans"/);
});

test("BOT DEE VIP map popout loads the Aurelia floor plan, not a stub sheet", () => {
  const popout = read("botdee-vip-popout.html");
  assert.doesNotMatch(popout, /Open VIP reserV from BOT DEE chat to see the floor/);
  assert.match(popout, /vip-floor-viewer\.js/);
  assert.match(popout, /vip-map-section/);
  assert.match(popout, /FLOQR_VIP_SKIP_BOOT/);
  assert.match(popout, /aurelia\.json/);
  assert.match(popout, /FLOQRVipFloorViewer/);
  const smart = read("botdee-smartview.js");
  assert.match(smart, /function hydrateVipMap/);
  assert.match(smart, /searchParams\.set\("plan"/);
  assert.match(smart, /searchParams\.set\("location"/);
  assert.match(smart, /VIP_PLAN_BY_CLUB/);
  assert.match(smart, /aurelia\.json/);
  assert.doesNotMatch(smart, /noopener=no/);
  const viewer = read("vip-floor-viewer.js");
  assert.match(viewer, /FLOQR_VIP_SKIP_BOOT/);
  assert.match(viewer, /onSelect/);
});

test("VIP dock has a Hold it CTA and strips the demo slug", () => {
  const smart = read("botdee-smartview.js");
  assert.match(smart, /botdee\.vip\.holdIt/);
  assert.match(smart, /botdee-vip-map/);
  assert.match(smart, /botdee-vip-map-stage/);
  assert.doesNotMatch(smart, /background-position:\$\{posX\}/);
  assert.match(smart, /mode !== "cancelled"/);
  assert.match(smart, /botdee-vip-rail/);
  assert.match(smart, /data-vip-prompt="hold it"/);
  assert.match(smart, /data-vip-prompt="I agree"/);
  assert.match(smart, /data-vip-popout="pay"/);
  assert.match(smart, /data-vip-popout="map"/);
  assert.match(smart, /botdee-vip-popout.html/);
  assert.doesNotMatch(smart, /vip\.html/);
  assert.match(smart, /temp-democlub-1/i);
  const css = read("botdee-smartview.css");
  assert.match(css, /\.botdee-sv-vip \.botdee-sv-action-main/);
  assert.match(css, /\.botdee-vip-seat\.is-booked/);
  const chat = read("bot-dee-chat.js");
  assert.match(chat, /documentElement\.clientHeight/);
  const dockCss = read("bot-dee-chat.css");
  assert.match(dockCss, /\.botdee-vip-dock\.is-open[\s\S]{0,180}--botdee-kb/);
  assert.doesNotMatch(dockCss, /\.botdee-vip-dock\.is-open[\s\S]{0,80}flex:\s*0 0 auto/);
  const popout = read("botdee-vip-popout.html");
  assert.match(popout, /floqr-botdee-vip/);
  assert.match(popout, /kind === "paid" \|\| kind === "pass"/);
  assert.match(smart, /function stopHoldClock/);
  assert.match(smart, /mode === "hold" \|\| mode === "checkout"/);
  assert.match(smart, /searchParams\.set\("kind"/);
  const session = read("functions/bot-dee-functions.js");
  assert.match(session, /if \(checkout\.checkoutUrl\) \{\s*try \{ await threadsMod\.persistHeadlessVipDraft\(uid, merged\);/);
  assert.doesNotMatch(session, /persistHeadlessVipDraft\(uid, null\); \} catch \(_\) \{\}[\s\S]{0,80}mode: checkout\.checkoutUrl/);
  const commerce = read("functions/commerce-functions.js");
  assert.match(commerce, /botdee-vip-popout.html/);
  const fallback = read("functions/bot-dee-core.js");
  assert.doesNotMatch(fallback, /vip\.html\?from=botdee/);
});
