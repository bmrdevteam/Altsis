import { expectCardSaid } from "./helpers/cardSaid.js";
import removeStudentRecords from "../defs/removeStudentRecords.tool.js";
import { archiveRowText, nextRemovedData, planArchiveRemoval } from "../lib/archiveRemove.js";

const career = {
  label: "진로 희망",
  dataType: "object",
  fields: [
    { label: "희망 직업", type: "input" },
    { label: "희망 계열", type: "select", options: ["인문", "자연"] },
  ],
};
const service = {
  label: "봉사활동실적",
  dataType: "array",
  fields: [
    { label: "활동명", type: "input" },
    { label: "시간", type: "input" },
    { label: "구분", type: "select", options: ["교내", "교외"] },
  ],
};
const reg = (id, name, teacher = "t1") => ({ _id: `r${id}`.padEnd(24, "0"), user: `u${id}`.padEnd(24, "0"), userId: `s${id}`, userName: name, grade: "2", teacher });
const regs = [reg("1", "홍길동01"), reg("2", "이바다"), reg("3", "박구름", "t9")];
const asRow = (one, data) => ({ _id: one._id, user: one.user, studentId: one.userId, studentName: one.userName, data });
const rowsOf = [
  { 활동명: "교내 환경정화", 시간: "2", 구분: "교내" },
  { 활동명: "도서관 정리", 시간: "1", 구분: "교내" },
];

describe("학생 기록에서 지울 것 정하기(lib/archiveRemove)", () => {
  test("여러 줄 기록: 줄 번호·마지막 줄·글 일부로 고르고, 모르면 줄 목록을 돌려준다", () => {
    const rows = [asRow(regs[0], rowsOf), asRow(regs[1], [rowsOf[0]])];
    const plan = planArchiveRemoval({
      item: service,
      rows,
      entries: [
        { student: "홍길동01", match: "환경" },
        { student: "이바다" },
      ],
    });
    expect(plan.problems).toEqual([]);
    expect(plan.changes.map((one) => [one.studentName, one.indexes, one.removed])).toEqual([
      ["홍길동01", [0], ["1번 줄: 교내 환경정화 · 2 · 교내"]],
      ["이바다", [0], ["1번 줄: 교내 환경정화 · 2 · 교내"]],
    ]);
    expect(planArchiveRemoval({ item: service, rows, entries: [{ student: "홍길동01", last: true }] }).changes[0].indexes).toEqual([1]);
    const unsure = planArchiveRemoval({ item: service, rows, entries: [{ student: "홍길동01" }] });
    expect(unsure.issues[0].code).toBe("AMBIGUOUS_ROW");
    expect(unsure.problems[0]).toMatch(/1\) 교내 환경정화 · 2 · 교내 \/ 2\) 도서관 정리 · 1 · 교내/);
    expect(planArchiveRemoval({ item: service, rows, entries: [{ student: "홍길동01", rows: [3] }] }).issues[0].code).toBe("NO_SUCH_ROW");
    expect(nextRemovedData(service, rowsOf, { indexes: [0] })).toEqual([rowsOf[1]]);
    expect(archiveRowText(service, {})).toBe("(빈 줄)");
  });

  test("한 줄 기록: 칸을 비우고, 이미 빈 칸·없는 칸·범위 밖 학생은 이유와 함께", () => {
    const rows = [asRow(regs[0], { "희망 직업": "수의사", "희망 계열": "자연" }), asRow(regs[1], {})];
    const plan = planArchiveRemoval({
      item: career,
      rows,
      entries: [
        { student: "홍길동01", fields: ["희망 직업"] },
        { student: "이바다" },
        { student: "홍길동01", fields: ["특기"] },
        { student: "박구름" },
      ],
      others: [asRow(regs[2], undefined)],
    });
    expect(plan.changes).toHaveLength(1);
    expect(plan.changes[0].removed).toEqual(["희망 직업 수의사"]);
    expect(plan.issues.map((one) => one.code)).toEqual(["NO_CHANGE", "DUPLICATE", "STUDENT_OUT_OF_SCOPE"]);
    expect(nextRemovedData(career, { "희망 직업": "수의사", "희망 계열": "자연" }, plan.changes[0])).toEqual({ "희망 직업": "", "희망 계열": "자연" });
  });
});

const ctx = (extra = {}) => ({
  academyId: "eval",
  user: { _id: "t1", academyId: "eval" },
  school: { _id: "school1" },
  seasonId: "season1",
  ...extra,
  deps: {
    loadArchiveTarget: async () => ({ items: [{ item: career, scope: "mine" }, { item: service, scope: "all" }], regs }),
    loadArchiveData: async (list, label) => new Map(list.map((one) => [one._id, label === "봉사활동실적" ? (one.userName === "홍길동01" ? rowsOf : []) : {}])),
    ...(extra.deps || {}),
  },
});

describe("remove_student_records: 확인 카드를 누르면 학생 기록 화면과 같은 API로 지운다(#1252)", () => {
  test("카드는 지울 줄을 보이고 되살릴 수 없다고 알린다, 누르면 그 줄만 뺀 값으로 저장", async () => {
    const calls = [];
    const archiveControllers = {
      findByRegistration: async (req, res) => {
        calls.push({ step: "open", query: req.query });
        res.status(200).send({ archive: { _id: "a1".padEnd(24, "0"), data: { 봉사활동실적: rowsOf } } });
      },
      updateByRegistration: async (req, res) => {
        calls.push({ step: "save", body: req.body });
        res.status(200).send({});
      },
    };
    const run = ctx({ deps: { archiveControllers } });
    const plan = await removeStudentRecords.propose(run, { item: "봉사", entries: [{ student: "홍길동01", last: true }] });
    expectCardSaid(plan, "remove_student_records");
    expect(plan.summary).toBe("학생 기록 「봉사활동실적」에서 1명의 1줄을 지웁니다. 지운 값은 되살릴 수 없습니다.");
    expect(plan.input).toEqual({ item: "봉사활동실적", entries: [{ student: regs[0]._id, rows: [2] }] });
    expect(plan.card.danger).toBe(true);
    expect(plan.card.fields).toEqual([{ label: "홍길동01", value: "2번 줄: 도서관 정리 · 1 · 교내" }]);
    const done = await removeStudentRecords.commit(run, plan.input, { pin: plan.pin });
    expect(calls[1]).toEqual({ step: "save", body: { registration: regs[0]._id, label: "봉사활동실적", changes: { edited: [], added: [], removed: [{ rowId: expect.any(String), base: rowsOf[1] }] }, via: "alter" } });
    expect(done.summary).toMatch(/1명 고른 줄을 뺐습니다: 홍길동01\(2번 줄: 도서관 정리/);
    expect(done.refresh).toBe("archives");
  });

  test("카드를 만든 뒤 줄이 바뀌면 지우지 않고, 고를 줄이 없으면 카드를 안 만든다", async () => {
    const plan = await removeStudentRecords.propose(ctx(), { item: "봉사활동실적", entries: [{ student: "홍길동01", rows: [1] }] });
    const later = ctx({
      deps: {
        loadArchiveData: async (list) => new Map(list.map((one) => [one._id, one.userName === "홍길동01" ? [...rowsOf, { 활동명: "새 줄" }] : []])),
        archiveControllers: { findByRegistration: async () => { throw new Error("불리면 안 됨"); } },
      },
    });
    await expect(removeStudentRecords.commit(later, plan.input, { pin: plan.pin })).rejects.toMatchObject({ status: 409 });
    const empty = await removeStudentRecords.propose(ctx(), { item: "봉사활동실적", entries: [{ student: "이바다", last: true }] });
    expect(empty.error).toBe("NO_CHANGE");
    expect(empty.summary).toMatch(/이바다: 이 기록에 줄이 없습니다/);
  });
});
