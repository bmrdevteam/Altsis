/** 시험 응시의 흐름(services/quizExam.js). DB 대신 같은 물음에 답하는 작은 표를 쓴다. 실제 API는 quizExamDb.test.js가 본다. */
jest.mock("../../src/events/domainEvents.js", () => ({ emitDomainEvent: jest.fn() }));
jest.mock("../../src/services/altForms.js", () => ({
  ...jest.requireActual("../../src/services/altForms.js"),
  canRespondForm: () => ({ allowed: true }),
}));
import { emitDomainEvent } from "../../src/events/domainEvents.js";
import { finishExam, giveExtraTime, listAttempts, loadMyExam, recordLeave, saveExamAnswers, settleExpiredAttempts, startExam } from "../../src/services/quizExam.js";
import { isAlterLockedByExam } from "../../src/services/examAlterLock.js";

const same = (a, b) => String(a ?? "") === String(b ?? "");
const hit = (doc, query) =>
  Object.entries(query).every(([key, want]) => {
    if (want && typeof want === "object" && "$ne" in want) return want.$ne === null ? doc[key] != null : doc[key] !== want.$ne;
    if (want && typeof want === "object" && "$in" in want) return want.$in.some((one) => same(one, doc[key]));
    return want === null ? doc[key] == null : same(doc[key], want);
  });
const put = (doc, { $set }) => {
  for (const [path, value] of Object.entries($set)) {
    const [head, tail] = path.split(".");
    if (tail) doc[head] = { ...doc[head], [tail]: value };
    else doc[head] = value;
  }
};
const copy = (doc) => (doc ? structuredClone(doc) : null);
const chain = (value) => Object.assign(Promise.resolve(value), { lean: () => Promise.resolve(value), select: () => chain(value) });
const table = (name, unique = () => false) => {
  const docs = [];
  const first = (query) => docs.find((doc) => hit(doc, query));
  const add = (doc) => {
    if (docs.some((one) => unique(one, doc))) throw Object.assign(new Error("dup"), { code: 11000 });
    docs.push({ _id: `${name}${docs.length + 1}`, ...doc });
    return docs[docs.length - 1];
  };
  return {
    docs,
    find: (query) => chain(docs.filter((doc) => hit(doc, query)).map(copy)),
    findOne: (query) => chain(copy(first(query))),
    findById: (id) => chain(copy(first({ _id: id }))),
    exists: async (query) => first(query) || null,
    create: async (doc) => copy(add(doc)),
    findOneAndUpdate: (query, change) => {
      const doc = first(query);
      if (doc) put(doc, change);
      return chain(copy(doc));
    },
    updateOne: async (query, change, { upsert } = {}) => {
      const doc = first(query) || (upsert ? add(Object.fromEntries(Object.entries(query).filter(([, v]) => v !== null))) : null);
      if (doc) put(doc, change);
    },
  };
};

const START = new Date("2026-12-29T01:00:00Z");
const after = (minutes, seconds = 0) => new Date(START.getTime() + (minutes * 60 + seconds) * 1000);
const user = { _id: "u1", userId: "sample-student", userName: "강도윤" };
const field = (id, type, extra) => ({ _id: id, label: id, type, permission: "respondent", points: 10, ...extra });
let form;
let db;
let ctx;
beforeEach(() => {
  form = {
    _id: "f1", sheet: "s1", board: "b1", title: "[시험] 단원 평가",
    fields: [field("a", "radio", { correctAnswer: "가", required: true }), field("b", "text", { correctAnswer: ["광합성"] }), field("c", "textarea", { required: true })],
    settings: { quizMode: true, quizSettings: { exam: { enabled: true, minutes: 40, logLeave: true, alterOff: true } } },
  };
  db = { Rows: table("r"), Attempts: table("t", (one, doc) => same(one.form, doc.form) && same(one.user, doc.user)) };
  ctx = { academyId: "demo", form, board: {}, user, viewer: null, zone: "Asia/Seoul", db };
});

test("시작하면 서버가 시각을 적고, 다시 열어도 같은 응시를 이어 간다", async () => {
  expect((await loadMyExam({ ...ctx, now: START })).state).toMatchObject({ stage: "ready", minutes: 40, questionCount: 3 });
  const first = await startExam({ ...ctx, now: START });
  expect(first.state).toMatchObject({ stage: "active", endsAt: after(40) });
  await saveExamAnswers({ ...ctx, answers: { a: "가" }, now: after(3) });
  const again = await startExam({ ...ctx, now: after(5) });
  expect(again.state).toMatchObject({ stage: "active", endsAt: after(40), seed: first.state.seed });
  expect(again.row.data.a).toBe("가");
  expect(db.Rows.docs).toHaveLength(1);
});

test("필수를 비우면 낼 수 없고, 채우면 채점해 낸다", async () => {
  await startExam({ ...ctx, now: START });
  expect((await finishExam({ ...ctx, answers: { a: "가" }, now: after(10) })).error.status).toBe(400);
  const { row } = await finishExam({ ...ctx, answers: { a: "가", b: "광 합성", c: "긴 글" }, now: after(11) });
  expect(row).toMatchObject({ isDraft: false, _submittedAt: after(11), data: { _quiz_score: 20, _quiz_total: 30, _quiz_pending: 1 } });
  expect(emitDomainEvent).toHaveBeenCalledTimes(1);
  expect((await saveExamAnswers({ ...ctx, answers: { a: "나" }, now: after(12) })).error.status).toBe(409);
  expect(db.Rows.docs[0].data.a).toBe("가");
});

test("시간이 끝나 낼 때는 빈 필수 문항이 있어도 받는다", async () => {
  await startExam({ ...ctx, now: START });
  const { row } = await finishExam({ ...ctx, answers: { a: "가" }, timeUp: true, now: after(39, 58) });
  expect(row).toMatchObject({ isDraft: false, data: { _quiz_score: 10, _quiz_pending: 0 } });
  expect(db.Attempts.docs[0].submittedBy).toBe("time");
});

test("창을 닫은 채 시간이 끝나면 저장된 답으로, 끝난 시각에 낸다", async () => {
  await startExam({ ...ctx, now: START });
  await saveExamAnswers({ ...ctx, answers: { a: "가" }, now: after(20) });
  expect(await settleExpiredAttempts("demo", form, after(40, 5), db)).toBe(0);
  expect(await settleExpiredAttempts("demo", form, after(90), db)).toBe(1);
  expect(await settleExpiredAttempts("demo", form, after(91), db)).toBe(0);
  expect(db.Rows.docs[0]).toMatchObject({ isDraft: false, _submittedAt: after(40), data: { _quiz_score: 10 } });
});

test("끝난 뒤에 온 답은 받지 않는다", async () => {
  await startExam({ ...ctx, now: START });
  const late = await saveExamAnswers({ ...ctx, answers: { a: "가" }, now: after(41) });
  expect(late.error).toMatchObject({ status: 409, code: "EXAM_TIME_OVER" });
  expect(db.Rows.docs[0].data.a).toBeUndefined();
});

test("시작하기 전에도 시간을 더 줄 수 있고, 시작하면 그만큼 늘어난다", async () => {
  await giveExtraTime({ ...ctx, person: user, minutes: 10, now: START });
  expect((await startExam({ ...ctx, now: START })).state.endsAt).toEqual(after(50));
  await giveExtraTime({ ...ctx, person: user, minutes: 5, now: after(1) });
  const { attempts } = await listAttempts({ ...ctx, now: after(2) });
  expect(attempts).toEqual([expect.objectContaining({ userId: "sample-student", extraMinutes: 15, endsAt: after(55) })]);
});

test("화면을 벗어난 기록이 교사 목록에 나온다", async () => {
  await startExam({ ...ctx, now: START });
  await recordLeave({ ...ctx, away: true, now: after(5) });
  await recordLeave({ ...ctx, away: false, now: after(5, 52) });
  expect((await listAttempts({ ...ctx, now: after(6) })).attempts[0].leaves).toEqual([{ at: after(5), seconds: 52 }]);
});

test("푸는 동안에만 Alter를 막는다", async () => {
  const models = { Attempts: db.Attempts, Forms: { find: () => chain([form]) } };
  const locked = (now) => isAlterLockedByExam("demo", "u1", now, models);
  expect(await locked(START)).toBe(false);
  await startExam({ ...ctx, now: START });
  expect(await locked(after(1))).toBe(true);
  expect(await locked(after(41))).toBe(false);
  form.settings.quizSettings.exam.alterOff = false;
  expect(await locked(after(1))).toBe(false);
});
