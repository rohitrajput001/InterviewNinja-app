const assert = require("node:assert/strict");
const { before, test } = require("node:test");

process.env.NODE_ENV = "test";
delete process.env.DATABASE_URL;

const store = require("../data-store");

before(async () => {
  await store.initializeDataStore();
});

test("resume profiles are isolated by account and deletions enforce ownership", async () => {
  await store.saveResumeProfile("profile-a", "candidate-a", { keywords: ["JavaScript"] });
  await store.saveResumeProfile("profile-b", "candidate-b", { keywords: ["Finance"] });

  assert.deepEqual(
    (await store.listResumeProfiles("candidate-a")).map((profile) => profile.id),
    ["profile-a"],
  );
  assert.equal(await store.deleteResumeProfile("profile-a", "candidate-b"), false);
  assert.equal(await store.deleteResumeProfile("profile-a", "candidate-a"), true);
});

test("interview sessions enforce ownership and account deletion removes saved data", async () => {
  const session = {
    role: "Software Engineer",
    field: "Software Engineering",
    questions: [{ title: "Arrays", type: "coding" }],
    scores: [],
    currentQuestionIndex: 0,
    createdAt: Date.now(),
  };
  await store.saveInterviewSession("session-a", "candidate-a", session);
  await store.saveResumeProfile("profile-a2", "candidate-a", { keywords: ["Python"] });

  assert.equal(await store.loadInterviewSession("session-a", "candidate-b"), null);
  assert.equal((await store.loadInterviewSession("session-a", "candidate-a")).role, "Software Engineer");
  assert.equal((await store.loadInterviewSession("session-a", "admin", true)).role, "Software Engineer");

  await store.deleteAccountData("candidate-a");
  assert.equal(await store.loadInterviewSession("session-a", "candidate-a"), null);
  assert.deepEqual(await store.listResumeProfiles("candidate-a"), []);
});
