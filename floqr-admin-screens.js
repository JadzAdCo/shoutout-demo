/* Master Admin's older screens and the data access switch (ADR 0069, step 2). While "dataAccess" is on, a screen gets its rows from
 * the server without names, contact details or message text, and the database refuses the direct route. While it is off, nothing changes. */
(function (root) {
  "use strict";
  let switchRead = null;
  const db = () => root.firebase.firestore();
  const call = async (name, data) => (await root.firebase.app().functions("us-central1").httpsCallable(name)(data)).data || {};

  /** Read once per page, and again after a stage is saved on it. The database rules follow the switch at once. */
  function on() {
    if (!switchRead) {
      switchRead = db().collection("featureServices").doc("dataAccess").get()
        .then(snap => [1, true, "1"].includes(snap.exists ? snap.data().IsFeatureEnabled : 0))
        .catch(() => { switchRead = null; return false; });
    }
    return switchRead;
  }

  /** Rows for a screen: the server's list while the switch is on, else what the screen always did. A venue admin keeps their own route. */
  async function rows(list, direct, options = {}) {
    if (!(await on())) return direct();
    try {
      return (await call("adminScreenList", {...options, list})).rows || [];
    } catch (error) {
      if (options.clubLocationId && String(error?.code || "").includes("permission-denied")) return direct();
      throw error;
    }
  }

  /** After Master Admin saves a stage, the next screen asks again. */
  const forget = () => { switchRead = null; };
  const summary = async () => ((await on()) ? (await call("adminScreenList", {list: "summary"})).summary : null);
  /** Full email, number, handle or account ID only. */
  const find = async query => ((await on()) ? (await call("adminFindPerson", {query})).rows || [] : []);

  root.FLOQRAdminScreens = {on, forget, rows, summary, find};
})(window);
