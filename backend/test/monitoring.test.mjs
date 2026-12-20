import test from "node:test";
import assert from "node:assert/strict";
import { configureAlerts, raiseAlert, resetAlerts } from "../src/services/alerts.ts";
import { computeAcquisition, dailyReportEmail, istDay } from "../src/services/acquisition-report.ts";

const quiet = (fn) => async () => {
  const original = console.error;
  console.error = () => {};
  try { await fn(); } finally { console.error = original; configureAlerts({ mailer: undefined, to: [] }); resetAlerts(); }
};

test("alerts are only logged when no recipients are configured", quiet(async () => {
  const sent = [];
  configureAlerts({ mailer: { send: async (m) => { sent.push(m); } }, to: [] });
  assert.equal(await raiseAlert({ source: "server", message: "Boom" }), false);
  assert.equal(sent.length, 0);
}));

test("the same error is emailed once per 30 minutes, ids in paths are ignored", quiet(async () => {
  const sent = [];
  configureAlerts({ mailer: { send: async (m) => { sent.push(m); } }, to: ["ops@example.com", "dev@example.com"] });
  const t = Date.parse("2026-12-20T10:00:00Z");
  assert.equal(await raiseAlert({ source: "server", message: "TypeError: x", where: "GET /api/v1/cases/123" }, t), true);
  assert.equal(sent.length, 2, "one email per recipient");
  assert.match(sent[0].subject, /Server error: TypeError: x/);
  assert.equal(await raiseAlert({ source: "server", message: "TypeError: x", where: "GET /api/v1/cases/456" }, t + 60_000), false);
  assert.equal(await raiseAlert({ source: "website", message: "TypeError: x", where: "/dashboard" }, t + 60_000), true, "a different source is a different error");
  assert.equal(await raiseAlert({ source: "server", message: "TypeError: x", where: "GET /api/v1/cases/9" }, t + 31 * 60_000), true);
}));

test("no more than 20 alert emails an hour, and a failed send never throws", quiet(async () => {
  let count = 0;
  configureAlerts({ mailer: { send: async () => { count++; } }, to: ["ops@example.com"] });
  const t = Date.parse("2026-12-20T10:00:00Z");
  for (let i = 0; i < 30; i++) await raiseAlert({ source: "server", message: `Error ${String.fromCharCode(65 + i)}` }, t + i);
  assert.equal(count, 20);
  assert.equal(await raiseAlert({ source: "server", message: "Error late" }, t + 3_700_000), true, "the cap resets after an hour");
  configureAlerts({ mailer: { send: async () => { throw new Error("Resend down"); } }, to: ["ops@example.com"] });
  assert.equal(await raiseAlert({ source: "server", message: "Another" }, t + 3_800_000), false);
}));

test("acquisition report counts sign-ups, bills, fees and feedback per India day", () => {
  const ist = (iso) => Date.parse(iso) - 5.5 * 3_600_000; // an India-time wall clock as a timestamp
  const users = [
    { id: "p1", role: "patient", createdAt: ist("2026-12-18T23:30:00Z"), passwordHash: "x" },
    { id: "p2", role: "patient", createdAt: ist("2026-12-19T00:10:00Z"), googleSub: "g" },
    { id: "p3", role: "patient", createdAt: ist("2026-12-19T12:00:00Z"), googleSub: "g", passwordHash: "x" },
    { id: "s1", role: "staff", createdAt: ist("2026-12-19T12:00:00Z"), passwordHash: "x" },
    { id: "old", role: "patient", createdAt: ist("2026-10-01T12:00:00Z"), passwordHash: "x" },
  ];
  const snapshot = {
    cases: [
      { id: "c1", ownerId: "p2", status: "Submitted / Intake Pending", submittedAt: "19 Dec 2026, 10:00", payment: { status: "paid", amount: 499, paidAt: "19 Dec 2026, 11:00" } },
      { id: "c2", ownerId: "old", status: "Report Ready", submittedAt: "18 Dec 2026, 09:00" },
      { id: "c3", ownerId: "p3", status: "Draft", submittedAt: "19 Dec 2026, 13:00" },
      { id: "c4", ownerId: "old", status: "Resolved", submittedAt: "01 Oct 2026, 09:00", deletedAt: "02 Oct 2026", payment: { status: "paid", amount: 499, paidAt: "01 Oct 2026, 10:00" } },
    ],
    feedback: [{ id: "f1", caseId: "c1", submittedAt: "19 Dec 2026, 15:00", message: "x", type: "Other" }],
  };
  const report = computeAcquisition(users, snapshot, { days: 2, to: "2026-12-19" });
  assert.equal(report.from, "2026-12-18");
  assert.deepEqual(report.days.map((d) => [d.day, d.signUps, d.casesSubmitted]), [["2026-12-18", 1, 1], ["2026-12-19", 2, 1]]);
  const dec19 = report.days[1];
  assert.equal(dec19.signUpsGoogle, 1, "Google-only account");
  assert.equal(dec19.signUpsEmail, 1, "an account with a password counts as email");
  assert.equal(dec19.feesPaid, 1);
  assert.equal(dec19.feeRevenue, 499);
  assert.equal(dec19.feedback, 1);
  assert.equal(report.totals.signUps, 3);
  assert.equal(report.signUpToCase, 1 / 3, "p2 submitted a bill; p3's is still a draft");
  assert.deepEqual(report.allTime, { patients: 4, cases: 2, feesPaid: 2 });

  const mail = dailyReportEmail(dec19, report, "https://www.daavios.cv/admin/metrics");
  assert.match(mail.subject, /2026-12-19: 2 sign-ups, 1 bills/);
  assert.match(mail.text, /New accounts: 2 yesterday, 3 in the last 7 days/);
  assert.match(mail.html, /admin\/metrics/);
});

test("istDay uses India time and the period is clamped", () => {
  assert.equal(istDay(Date.parse("2026-12-19T18:29:00Z")), "2026-12-19");
  assert.equal(istDay(Date.parse("2026-12-19T18:31:00Z")), "2026-12-20");
  assert.equal(computeAcquisition([], { cases: [], feedback: [] }, { days: 9999, to: "2026-12-19" }).days.length, 366);
  assert.equal(computeAcquisition([], { cases: [], feedback: [] }, { days: 0, to: "2026-12-19" }).days.length, 1);
});
