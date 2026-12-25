/* Venues removed permanently. Listed ids were retired by the owner; Master Admin "Remove permanently"
   also stamps retired:true on the venue record, which a demo-data reload (merge write) does not clear.
   Keep the id list in sync with FLOQR_OBSOLETE_LOCATION_IDS in shared-data.js (asserted in tests). */
"use strict";

const RETIRED_VENUE_IDS = ["temp-democlub-2"]; // Volt Room (owner, 25 Dec 2026)

function isRetired(data = {}, id = "") {
  const key = String(id || data.locationId || data.id || "").toLowerCase();
  return data.retired === true || RETIRED_VENUE_IDS.includes(key);
}

module.exports = {RETIRED_VENUE_IDS, isRetired};
