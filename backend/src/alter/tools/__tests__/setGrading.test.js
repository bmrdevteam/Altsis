import { saidOf } from "../../core/say.js";
import { expectCardSaid } from "./helpers/cardSaid.js";
import setGrading from "../defs/setGrading.tool.js";
import { gradingLines, planGrading } from "../lib/gradingPlan.js";

const user = { _id: "u1", academyId: "acad", userId: "t1", userName: "김선생" };
const board = { _id: "b".repeat(24), name: "2학년 과학" };
const FORM_ID = "f".repeat(24);

const form = (extra = {}) => ({
  _id: FORM_ID,
  title: "광합성 단원 확인 퀴즈",
  board: board._id,
  isDraft: true,
  updatedAt: new Date("2026-12-12T01:00:00Z"),
  settings: {},
  rubrics: [],
  fields: [
    { _id: "q1", label: "광합성이 주로 일어나는 세포 소기관은?", type: "radio", options: ["엽록체", "핵", "액포"] },
    { _id: "q2", label: "잎 하나에 있는 기공 수(백 단위)", type: "number" },
    { _id: "q3", label: "광합성이 잘 일어나는 조건을 설명하세요", type: "textarea" },
    { _id: "c1", label: "안내", type: "content" },
  ],
  ...extra,
});

const row = (value = form()) => ({ form: value, board, pick: `${board.name}/${value.title}`, state: "비공개" });

describe("채점 방식 계획: 퀴즈", () => {
  test("정답·배점을 넣고 서술형은 자동 채점에서 뺀다", () => {
    const plan = planGrading({
      form: form(),
      data: { mode: "quiz", questions: [{ question: 1, answer: "엽록체" }, { question: "기공 수", answer: "3", points: 2 }] },
    });
    expect(plan.error).toBeUndefined();
    expect(plan.settings).toMatchObject({ quizMode: true, assessmentMode: false, quizSettings: { scoreReveal: "immediately" } });
    expect(plan.fields[0]).toMatchObject({ _id: "q1", correctAnswer: "엽록체", points: 1 });
    expect(plan.fields[1]).toMatchObject({ _id: "q2", correctAnswer: 3, points: 2 });
    expect(plan).toMatchObject({ total: 3, count: 2, manual: 1 });
  });

  test("보기에 없는 정답, 서술형 정답, 정답 없는 퀴즈는 고칠 말을 돌려준다", () => {
    expect(planGrading({ form: form(), data: { mode: "quiz", questions: [{ question: 1, answer: "미토콘드리아" }] } }).error).toMatch(
      /1번 「광합성이 주로 일어나는 세포 소기관은\?」의 정답 「미토콘드리아」가 보기에 없습니다/
    );
    expect(planGrading({ form: form(), data: { mode: "quiz", questions: [{ question: 3, answer: "빛" }] } }).error).toMatch(
      /」는 \[서술\] 문항이라 정답으로 자동 채점할 수 없습니다.*assessment/
    );
    expect(planGrading({ form: form(), data: { mode: "quiz" } }).error).toMatch(/자동 채점할 문항이 없습니다/);
    expect(planGrading({ form: form(), data: { mode: "quiz", questions: [{ question: 4 }] } }).error).toMatch(/안내 글이라 채점할 수 없습니다/);
  });
});

describe("채점 방식 계획: 평가", () => {
  const rubric = { title: "설명의 정확성", levels: [{ label: "우수", points: 3 }, { label: "보통", points: 2 }, { label: "노력", points: 1 }] };

  test("루브릭과 점수 문항을 정하고 만점을 셈한다", () => {
    const plan = planGrading({
      form: form(),
      data: { mode: "assessment", rubrics: [rubric], questions: [{ question: 3 }, { question: 1, method: "score", points: 2 }] },
    });
    expect(plan.error).toBeUndefined();
    expect(plan.settings).toMatchObject({ quizMode: false, assessmentMode: true, assessmentSettings: { finalEvaluation: { mode: "both" } } });
    expect(plan.fields[2]).toMatchObject({ _id: "q3", gradingMethod: "rubric", rubricIds: [plan.rubrics[0].id] });
    expect(plan.fields[0]).toMatchObject({ gradingMethod: "manual_score", points: 2 });
    expect(plan).toMatchObject({ total: 5, count: 2, rubricsChanged: true });
    expect(plan.lines).toContain("3번 「광합성이 잘 일어나는 조건을 설명하세요」 루브릭 「설명의 정확성」(최고 3점)");
  });

  test("같은 제목 루브릭은 id를 둔다(이미 매긴 수준이 이어짐)", () => {
    const existing = { id: "r1", title: "설명의 정확성", levels: [{ id: "l1", label: "상", points: 2 }, { id: "l2", label: "하", points: 1 }] };
    const plan = planGrading({
      form: form({ settings: { assessmentMode: true }, rubrics: [existing], fields: form().fields.map((f) => (f._id === "q3" ? { ...f, gradingMethod: "rubric", rubricIds: ["r1"] } : f)) }),
      data: { rubrics: [rubric] },
    });
    expect(plan.error).toBeUndefined();
    expect(plan.rubrics).toHaveLength(1);
    expect(plan.rubrics[0].id).toBe("r1");
    expect(plan.total).toBe(3);
  });

  test("문항을 안 적으면 루브릭이 하나일 때만 답 쓰는 문항 모두에 단다", () => {
    const plan = planGrading({ form: form(), data: { mode: "assessment", rubrics: [rubric] } });
    expect(plan.fields.filter((f) => f.gradingMethod === "rubric").map((f) => f._id)).toEqual(["q1", "q2", "q3"]);
    expect(planGrading({ form: form(), data: { mode: "assessment" } }).error).toMatch(/questions에 담아/);
    expect(planGrading({ form: form(), data: { mode: "assessment", questions: [{ question: 1, method: "score" }] } }).error).toMatch(/만점\(points\)/);
  });

  test("모드 없이 채점 없는 활동을 고치려 하면 모드를 묻는다", () => {
    expect(planGrading({ form: form(), data: { questions: [{ question: 1, answer: "핵" }] } }).error).toMatch(/mode를 quiz/);
    expect(planGrading({ form: form({ settings: { quizMode: true } }), data: { mode: "none" } }).settings).toEqual({ quizMode: false, assessmentMode: false });
  });

  test("지금 상태 줄은 모드와 문항별 채점을 보인다", () => {
    const lines = gradingLines(form({ settings: { quizMode: true }, fields: [{ _id: "q1", label: "소기관", type: "radio", options: ["엽록체", "핵"], correctAnswer: "엽록체", points: 2 }] }));
    expect(lines).toEqual(["지금: 퀴즈(정답으로 자동 채점)", "1. [객관식] 소기관 · 보기: 엽록체 / 핵 · 정답: 엽록체 · 2점"]);
  });
});

describe("set_grading: 카드와 저장", () => {
  const ctx = (extra = {}) => ({
    user,
    academyId: "acad",
    school: { _id: "s1" },
    ...extra,
    deps: { findEditableActivities: async () => [row()], countResponses: async () => 4, ...(extra.deps || {}) },
  });

  test("바꿀 것 없이 부르면 지금 채점 상태를 읽어 준다. 이름이 없으면 화면의 활동", async () => {
    const seen = [];
    const plan = await setGrading.propose(
      ctx({ pageContext: { pageType: "board", formId: FORM_ID }, deps: { findEditableActivities: async (_ctx, target) => (seen.push(target), [row()]) } }),
      {}
    );
    expect(seen).toEqual([FORM_ID]);
    expect(plan.read).toBe(true);
    expect(plan.summary).toMatch(/지금: 채점 없음/);
    expect((await setGrading.propose(ctx(), {})).error).toBe("INVALID_INPUT");
  });

  test("카드는 무엇이 몇 점이 되는지와 이미 받은 응답이 어떻게 되는지 말한다", async () => {
    const plan = await setGrading.propose(ctx(), { activity: "광합성", mode: "quiz", questions: [{ question: 1, answer: "엽록체" }] });
    expectCardSaid(plan, "set_grading");
    // 문항별 줄도 조각으로 실린다(글은 그대로).
    expect(saidOf(plan.summary).parts.map((part) => part.key)).toEqual(expect.arrayContaining(["say.summary.gradingQuiz", "say.grading.answer"]));
    expect(saidOf(plan.summary).more).toBeUndefined();
    expect(saidOf(plan.summary).parts.find((part) => part.key === "say.grading.answer").params).toEqual({ no: 1, q: "광합성이 주로 일어나는 세포 소기관은?", answer: "엽록체", points: 1 });
    expect(plan.summary).toBe(
      "「2학년 과학」 보드의 「광합성 단원 확인 퀴즈」를 퀴즈로 정합니다: 정답으로 자동 채점하는 문항 1개, 총 1점.\n1번 「광합성이 주로 일어나는 세포 소기관은?」 정답 엽록체, 1점\n나머지 2개 문항은 자동 채점에서 빠집니다. 이미 받은 응답 4개는 자동 채점되지 않고, 이제부터 내는 응답부터 점수가 매겨집니다."
    );
    expect(plan.input.activity).toBe(FORM_ID);
  });

  test("누르면 화면 저장 API에 설정·문항을 넘기고, 그사이 바뀌었으면 저장하지 않는다", async () => {
    const calls = [];
    const updateForm = async (req, res) => {
      calls.push(req);
      res.status(200).send({ form: {} });
    };
    const pin = `${FORM_ID}:${new Date("2026-12-12T01:00:00Z").getTime()}`;
    const data = { activity: FORM_ID, mode: "assessment", questions: [{ question: 3, method: "score", points: 5 }] };
    const done = await setGrading.commit(ctx({ deps: { updateForm } }), data, { pin });
    expect(calls[0].body.settings).toMatchObject({ assessmentMode: true, quizMode: false });
    expect(calls[0].body.fields[2]).toMatchObject({ _id: "q3", gradingMethod: "manual_score", points: 5 });
    expect(calls[0].body.rubrics).toBeUndefined();
    expect(done.summary).toMatch(/「광합성 단원 확인 퀴즈」를 평가 활동으로 정했습니다\(채점 1문항, 만점 5점\)/);
    expect(done.refresh).toBe("boards");
    await expect(setGrading.commit(ctx({ deps: { updateForm } }), data, { pin: "f:1" })).rejects.toMatchObject({ code: "CHANGED_SINCE_CARD" });
  });
});
