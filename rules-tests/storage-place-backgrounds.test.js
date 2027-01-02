"use strict";

const { describe, test, before, after, beforeEach } = require("node:test");
const { assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { ref, uploadBytes, getMetadata, deleteObject } = require("firebase/storage");
const { createEnv, contexts } = require("./helpers");

let env;
let who;

before(async () => {
  env = await createEnv({ storage: true });
  who = contexts(env);
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.clearStorage();
  await env.withSecurityRulesDisabled(async ctx => {
    await uploadBytes(ref(ctx.storage(), "placeBackgrounds/paris/existing.jpg"), JPEG, JPEG_META);
  });
});

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const JPEG_META = { contentType: "image/jpeg" };
const objRef = (ctx, p) => ref(ctx.storage(), p);

describe("storage placeBackgrounds/{placeId} — public read, Master Admin write", () => {
  test("anonymous can read a place background", async () => {
    await assertSucceeds(getMetadata(objRef(who.anon, "placeBackgrounds/paris/existing.jpg")));
  });

  test("anonymous cannot upload", async () => {
    await assertFails(uploadBytes(objRef(who.anon, "placeBackgrounds/paris/new.jpg"), JPEG, JPEG_META));
  });

  test("a signed-in patron cannot upload or delete", async () => {
    await assertFails(uploadBytes(objRef(who.alice, "placeBackgrounds/paris/new.jpg"), JPEG, JPEG_META));
    await assertFails(deleteObject(objRef(who.alice, "placeBackgrounds/paris/existing.jpg")));
  });

  test("Master Admin (verified owner) can upload a picture and delete it", async () => {
    await assertSucceeds(uploadBytes(objRef(who.owner, "placeBackgrounds/paris/new.jpg"), JPEG, JPEG_META));
    await assertSucceeds(deleteObject(objRef(who.owner, "placeBackgrounds/paris/new.jpg")));
  });

  test("Master Admin cannot upload a non-picture or a file of 512 KiB or more", async () => {
    await assertFails(uploadBytes(objRef(who.owner, "placeBackgrounds/paris/note.txt"), JPEG, { contentType: "text/plain" }));
    const big = new Uint8Array(512 * 1024);
    await assertFails(uploadBytes(objRef(who.owner, "placeBackgrounds/paris/big.jpg"), big, JPEG_META));
  });
});
