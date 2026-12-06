// Runs only when TEST_MONGODB_URI points at a disposable MongoDB database (it clears the app state document).
//   TEST_MONGODB_URI=mongodb://127.0.0.1:27017/medaudit_test npm test
import test from "node:test";
import assert from "node:assert/strict";

const uri = process.env.TEST_MONGODB_URI;
test("MongoStateStore: create, compare-and-set, stale write rejected", { skip: !uri && "set TEST_MONGODB_URI to run" }, async () => {
  const mongoose = (await import("mongoose")).default;
  await mongoose.connect(uri);
  const { MongoStateStore, MongoFileStore } = await import("../src/store/state-store.ts");
  const { getSeedSnapshot } = await import("../../src/lib/engine/store-core.ts");
  const store = new MongoStateStore();
  await store.clear();
  assert.equal(await store.load(), undefined);
  const snap = getSeedSnapshot();
  assert.equal(await store.save(snap, undefined), true);
  assert.equal(await store.save(snap, undefined), false, "second create must fail");
  const loaded = await store.load();
  assert.equal(loaded.rev, 1);
  assert.equal(loaded.snapshot.cases.length, snap.cases.length);
  assert.equal(await store.save(loaded.snapshot, 1), true);
  assert.equal(await store.save(loaded.snapshot, 1), false, "stale rev must be rejected");
  const files = new MongoFileStore();
  await files.put({ id: "T-1", name: "a.pdf", mimeType: "application/pdf", sizeBytes: 5, data: Buffer.from("%PDF-"), ownerId: "u" });
  const back = await files.get("T-1");
  assert.equal(back.data.toString(), "%PDF-");
  await store.clear();
  await mongoose.disconnect();
});
