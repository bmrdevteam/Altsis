import saveCourseEvaluations from "../defs/saveCourseEvaluations.tool.js";
import { evaluationDraftToInput, saveEvaluationDraft } from "../lib/evaluationDraftSave.js";
import { matchField, pinOf, planEvaluationSave, saveSummary } from "../lib/evaluationWrite.js";

const SETEUK = "세부 능력 및 특기 사항";
const form = [
  { label: SETEUK, type: "input", authOption: "editByTeacher" },
  { label: "성취도", type: "select", options: ["A", "B", "C"], authOption: "editByTeacherAndStudentCanView" },
  { label: "출석 점수", type: "input-number", authOption: "editByTeacher" },
  { label: "자기평가", type: "input", authOption: "editByStudent" },
];
const row = (id, name, evaluation = {}, studentId = `2${id}`) => ({ _id: id.padEnd(24, "0"), studentId, studentName: name, evaluation });
const rows = [
  row("a1", "김하늘"),
  row("a2", "이바다", { [SETEUK]: "이미 쓴 세특" }),
  row("a3", "박구름"),
  row("a4", "박구름", {}, "2a4x"),
];

describe("평가 칸 값 정하기(lib/evaluationWrite)", () => {
  test("항목은 이름·줄임말·앞부분으로 찾고 학생 항목은 고르지 않는다", () => {
    const teacher = form.filter((item) => item.authOption !== "editByStudent");
    expect(matchField(teacher, "세특").field.label).toBe(SETEUK);
    expect(matchField(teacher, "성취").field.label).toBe("성취도");
    expect(matchField(teacher, "자기평가").none).toBe(true);
  });

  test("선택지·숫자를 검사하고, 동명이인과 수강생 아님과 학생 항목을 이유와 함께 돌려준다", () => {
    const plan = planEvaluationSave({
      form,
      rows,
      entries: [
        { student: "김하늘", label: "성취도", value: "a" },
        { student: "김하늘", label: "출석 점수", value: "열" },
        { student: "박구름", label: "성취도", value: "B" },
        { student: "2a4x", label: "성취도", value: "D" },
        { student: "최별", label: "성취도", value: "A" },
        { student: "김하늘", label: "자기평가", value: "좋음" },
      ],
    });
    expect(plan.changes).toEqual([
      { enrollment: rows[0]._id, studentName: "김하늘", label: "성취도", value: "A", before: "" },
    ]);
    expect(plan.problems).toEqual([
      "김하늘 출석 점수: 숫자가 아님",
      "박구름: 이 수업에 같은 이름이 2명이라 학생 아이디로 골라야 합니다",
      "박구름 성취도: 선택지(A·B·C)에 없는 값",
      "최별: 이 수업 수강생이 아닙니다",
      "자기평가: 학생이 쓰는 항목이라 교사가 대신 쓰지 않습니다",
    ]);
  });

  test("이미 쓴 칸은 overwrite일 때만 바꾸고, 카드 글은 덮어쓰기와 학생에게 보이는 항목을 알린다", () => {
    const entries = [
      { student: "이바다", label: "세특", value: "새 세특" },
      { student: "김하늘", label: "세특", value: "탐구 보고서에서 광합성 변인을 스스로 설계함." },
    ];
    const kept = planEvaluationSave({ form, rows, entries });
    expect(kept.changes.map((one) => one.studentName)).toEqual(["김하늘"]);
    expect(kept.kept).toEqual([{ studentName: "이바다", label: SETEUK }]);
    const all = planEvaluationSave({ form, rows, entries, overwrite: true });
    expect(all.changes).toHaveLength(2);
    expect(saveSummary({ classTitle: "2학년 과학", form, changes: all.changes })).toBe(
      `「2학년 과학」 평가 ${SETEUK} 칸에 2명 저장: 이바다, 김하늘. 이미 쓴 칸 1개를 바꿉니다.`
    );
    const grade = planEvaluationSave({ form, rows, entries: [{ student: "김하늘", label: "성취도", value: "A" }] });
    expect(saveSummary({ classTitle: "2학년 과학", form, changes: grade.changes, kept: kept.kept })).toBe(
      "「2학년 과학」 평가 성취도 칸에 1명 저장: 김하늘 A. 이미 쓴 칸 1개는 그대로 둡니다. 성취도는 학생 화면에 보이는 항목입니다."
    );
  });

  test("핀은 칸의 지금 값으로 정해지고 순서와 무관하다", () => {
    const a = { enrollment: "e1", label: "x", before: "" };
    const b = { enrollment: "e2", label: "x", before: "old" };
    expect(pinOf([a, b])).toBe(pinOf([b, a]));
    expect(pinOf([a, b])).not.toBe(pinOf([a, { ...b, before: "changed" }]));
  });
});

const user = { _id: "t1", academyId: "acad", auth: "member" };
const course = { _id: "s".repeat(24), classTitle: "2학년 과학" };
const ctx = (extra = {}) => ({
  user,
  academyId: "acad",
  school: { _id: "school1" },
  seasonId: "season1",
  ...extra,
  deps: {
    loadEvaluationTarget: async () => ({ course, form, rows, allowed: true }),
    ...(extra.deps || {}),
  },
});

describe("save_course_evaluations: 확인 카드를 누르면 평가 화면과 같은 API로 저장", () => {
  test("카드 글과 학생 id로 고정한 입력, 지금 값 핀을 만든다", async () => {
    const plan = await saveCourseEvaluations.propose(ctx(), {
      course: "과학",
      entries: [{ student: "김하늘", label: "성취도", value: "A" }],
    });
    expect(plan.summary).toMatch(/^「2학년 과학」 평가 성취도 칸에 1명 저장: 김하늘 A\./);
    expect(plan.input).toEqual({ course: course._id, entries: [{ student: rows[0]._id, label: "성취도", value: "A" }], overwrite: true });
    expect(plan.pin).toBe(pinOf([{ enrollment: rows[0]._id, label: "성취도", before: "" }]));
  });

  test("평가 권한이 없거나 넣을 칸이 없으면 이유를 돌려준다", async () => {
    const denied = await saveCourseEvaluations.propose(
      ctx({ deps: { loadEvaluationTarget: async () => ({ course, form, rows, allowed: false }) } }),
      { course: "과학", entries: [{ student: "김하늘", label: "성취도", value: "A" }] }
    );
    expect(denied.error).toBe("INVALID_INPUT");
    expect(denied.summary).toMatch(/평가 입력 권한이 없어/);
    const nothing = await saveCourseEvaluations.propose(ctx(), {
      course: "과학",
      entries: [{ student: "이바다", label: "세특", value: "새 글" }],
    });
    expect(nothing.summary).toMatch(/이미 쓴 칸 1개는 덮어쓰라고 하지 않아 그대로 둡니다/);
  });

  test("누르면 학생마다 updateEvaluation을 같은 사용자로 부르고 평가 탭 링크와 새로 읽기 범위를 준다", async () => {
    const calls = [];
    const updateEvaluation = async (req, res) => {
      calls.push({ id: req.params._id, body: req.body, user: req.user._id });
      res.status(200).send();
    };
    const run = ctx({ deps: { enrollmentControllers: { updateEvaluation } } });
    const plan = await saveCourseEvaluations.propose(run, {
      course: "과학",
      entries: [
        { student: "김하늘", label: "성취도", value: "A" },
        { student: "김하늘", label: "세특", value: "광합성 변인을 설계함." },
        { student: "박구름", label: "성취도", value: "B" },
      ],
    });
    // 박구름은 동명이인이라 빠지고 카드에 이유가 남는다.
    expect(plan.summary).toMatch(/넣지 못하는 것: 박구름: 이 수업에 같은 이름이 2명/);
    const done = await saveCourseEvaluations.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([{ id: rows[0]._id, body: { evaluation: { 성취도: "A", [SETEUK]: "광합성 변인을 설계함." } }, user: "t1" }]);
    expect(done.summary).toBe(`「2학년 과학」 평가 성취도·${SETEUK} 칸에 1명 저장했습니다.`);
    expect(done.links[0].path).toBe(`/courses/mentoring/${course._id}#평가`);
    expect(done.refresh).toBe("evaluations");
  });

  test("카드를 만든 뒤 그 칸이 바뀌었으면 저장하지 않는다", async () => {
    const plan = await saveCourseEvaluations.propose(ctx(), { course: "과학", entries: [{ student: "김하늘", label: "성취도", value: "A" }] });
    const changed = rows.map((one, i) => (i === 0 ? { ...one, evaluation: { 성취도: "B" } } : one));
    const later = ctx({
      deps: {
        loadEvaluationTarget: async () => ({ course, form, rows: changed, allowed: true }),
        enrollmentControllers: { updateEvaluation: async () => { throw new Error("불리면 안 됨"); } },
      },
    });
    await expect(saveCourseEvaluations.commit(later, plan.input, { pin: plan.pin })).rejects.toMatchObject({ status: 409 });
  });
});

describe("세특 초안 → 저장 카드(lib/evaluationDraftSave)", () => {
  const draft = {
    kind: "evaluation",
    syllabusId: course._id,
    classTitle: "2학년 과학",
    fillEmptyOnly: true,
    rows: [
      { studentId: "2a1", studentName: "김하늘", values: { [SETEUK]: "광합성 실험을 설계함." } },
      { studentId: "", studentName: "박구름", values: { [SETEUK]: "  " } },
    ],
  };

  test("초안 행을 저장 입력으로 바꾼다(빈 값 빼기, 덮어쓰기는 초안이 고쳐 쓰기일 때만)", () => {
    expect(evaluationDraftToInput(draft)).toEqual({
      course: course._id,
      entries: [{ student: "2a1", label: SETEUK, value: "광합성 실험을 설계함." }],
    });
    expect(evaluationDraftToInput({ ...draft, fillEmptyOnly: false }).overwrite).toBe(true);
  });

  test("저장 카드가 나오면 카드와 안내 줄을, 못 만들면 이유와 화면 안내를 준다", async () => {
    const card = { id: "c1", stage: "before_execute" };
    const ok = await saveEvaluationDraft({ ctx: {}, draft }, async (tool, _ctx, input) => {
      expect(tool.name).toBe("save_course_evaluations");
      expect(input.entries).toHaveLength(1);
      return { confirmation: card, summary: "..." };
    });
    expect(ok.confirmation).toBe(card);
    expect(ok.line).toContain("확인 카드를 누르면 「2학년 과학」 평가 표에 저장됩니다");
    const no = await saveEvaluationDraft({ ctx: {}, draft }, async () => ({ error: "INVALID_INPUT", summary: "평가 입력 권한이 없어 저장할 수 없습니다." }));
    expect(no.confirmation).toBeUndefined();
    expect(no.line).toContain("평가 입력 권한이 없어");
    expect(await saveEvaluationDraft({ ctx: {}, draft: { ...draft, rows: [] } })).toEqual({ line: "" });
  });
});

describe("평가 저장 도구를 싣는 턴", () => {
  const { boardWorkDeps } = jest.requireActual("../../routing/rules/intent.js");
  test("평가 이야기나 평가 화면일 때만 싣는다", () => {
    const on = (args) => saveCourseEvaluations.include({ mode: "chat", ...boardWorkDeps(args) });
    expect(on({ message: "2학년 과학 김하늘 성취도 A로 넣어 줘" })).toBe(true);
    expect(on({ message: "세특 저장해 줘" })).toBe(true);
    expect(on({ message: "이거 저장해 줘", pageContext: { pageType: "evaluation" } })).toBe(true);
    expect(on({ message: "보드에 공지 올려 줘" })).toBe(false);
    expect(saveCourseEvaluations.include({ mode: "schedule", boardWork: true, work: ["evaluation"] })).toBe(false);
  });
});

describe("save_course_evaluations: 저장 뒤 다시 읽기(#879)", () => {
  const input = { course: course._id, entries: [{ student: rows[0]._id, label: "성취도", value: "A" }] };

  test("다시 읽은 평가 칸이 저장한 값이면 확인된다", async () => {
    const saved = [row("a1", "김하늘", { 성취도: "A" }), ...rows.slice(1)];
    const run = ctx({ deps: { loadEvaluationTarget: async () => ({ course, form, rows: saved, allowed: true }) } });
    expect(await saveCourseEvaluations.verify(run, input)).toEqual({ ok: true });
  });

  test("값이 다르면 몇 칸이 다른지 알린다", async () => {
    const out = await saveCourseEvaluations.verify(ctx(), input);
    expect(out).toEqual({ ok: false, note: "평가 1칸이 저장한 값과 다릅니다." });
  });
});
