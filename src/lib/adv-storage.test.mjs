import assert from "node:assert/strict";
import test from "node:test";

// Browser storage that throws on every access (Safari private mode / blocked cookies / quota exceeded).
const blocked = { getItem(){ throw new Error("SecurityError"); }, setItem(){ throw new Error("QuotaExceededError"); }, removeItem(){ throw new Error("SecurityError"); } };
globalThis.window = { localStorage: blocked, sessionStorage: blocked };

test("S14 the app keeps working in memory when browser storage is blocked or full", async () => {
  const S = await import("./store.ts");
  const { createAuditCase, intakeDecision } = await import("./mock.ts");
  assert.doesNotThrow(() => S.hydrateStore());
  assert.doesNotThrow(() => S.resetMockState());
  const r = createAuditCase({ type:"Self-pay", patient:"P", hospital:"H", city:"C", treatment:"T", billAmount:100, documents:[{name:"b.pdf",mimeType:"application/pdf",sizeBytes:100,evidenceType:"Itemized bill"}], consents:{documentProcessing:true,expertReview:true,thirdPartyProcessing:false} });
  assert.equal(r.ok,true);
  assert.equal(intakeDecision(r.item.id,"Accepted").ok,true);
});

test("session helper survives blocked sessionStorage", async () => {
  const { setSession, getSession, DEMO_STAFF } = await import("./session.ts");
  setSession(DEMO_STAFF);
  assert.equal(getSession()?.name, DEMO_STAFF.name);
  setSession(null);
  assert.equal(getSession(), null);
});
