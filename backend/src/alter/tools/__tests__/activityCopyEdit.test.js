import { expectCardSaid } from "./helpers/cardSaid.js";
import copyActivity, { copyNameOf } from "../defs/copyActivity.tool.js";
import editActivity from "../defs/editActivity.tool.js";
import useSkill, { otherActivityText } from "../defs/useSkill.tool.js";
import { activityEditSummary, planActivityEdit } from "../lib/activityEdit.js";
import { pointedActivity } from "../lib/activityTarget.js";
import { quotedNamesNear } from "../../core/quotedName.js";

// #1353: 원본 편집 화면을 연 채 「복사해서 이름을 '…'로」「복사본만 문항 순서 바꿔」를 하면
// 이름이 「(복사)」로 남고, 두 번째 요청이 열린 원본을 고쳤다. 문항 순서 바꾸기도 없었다.
const board = { _id: "b".repeat(24), name: "2학년 과학" };
const ORIGINAL = "f".repeat(24);
const COPY = "c".repeat(24);
const fields = [
  { _id: "q1", label: "이름", type: "input", order: 0 },
  { _id: "q2", label: "만족도", type: "radio", options: ["좋음", "보통"], order: 1 },
  { _id: "q3", label: "하고 싶은 말", type: "textarea", order: 2 },
];
const form = (extra = {}) => ({ _id: ORIGINAL, title: "체험학습 설문", board: board._id, isDraft: true, fields, updatedAt: new Date("2026-12-16T01:00:00Z"), ...extra });
const row = (value) => ({ form: value, board, pick: `${board.name}/${value.title}`, state: "비공개" });
const original = row(form());
const copied = row(form({ _id: COPY, title: "체험학습 설문 2차" }));
const findEditableActivities = async (ctx, target) => {
  const text = String(target || "");
  if (text === COPY || text.includes("2차")) return [copied];
  if (text === ORIGINAL || text.includes("체험학습")) return [original];
  return [];
};
const ctx = (extra = {}) => ({
  user: { _id: "u1", academyId: "acad" },
  academyId: "acad",
  school: { _id: "s1" },
  pageContext: {},
  ...extra,
  deps: { findEditableActivities, ...(extra.deps || {}) },
});

describe("#1353 복사본 이름", () => {
  test("「이름·제목」 곁의 따옴표 이름만 고른다", () => {
    expect(quotedNamesNear("'체험학습 설문'을 '체험학습 설문 2차'라는 이름으로 복사해 줘", ["이름"])).toEqual(["체험학습 설문 2차"]);
    expect(quotedNamesNear("'체험학습 설문' 복사해 줘", ["이름"])).toEqual([]);
  });

  test("모델이 넣은 name, 없으면 사용자 말의 새 이름. 원본 이름은 새 이름이 아니다", () => {
    expect(copyNameOf(ctx(), { name: "가을 설문" }, "체험학습 설문")).toBe("가을 설문");
    expect(copyNameOf(ctx({ userMessage: "'체험학습 설문'을 '체험학습 설문 2차'라는 이름으로 복사해 줘" }), {}, "체험학습 설문")).toBe("체험학습 설문 2차");
    expect(copyNameOf(ctx({ userMessage: "'체험학습 설문' 이름 그대로 복사" }), {}, "체험학습 설문")).toBe("");
  });

  test("카드와 저장이 그 이름을 쓴다", async () => {
    const said = ctx({ userMessage: "'체험학습 설문'을 복사해서 이름은 '체험학습 설문 2차'로 해 줘" });
    const plan = await copyActivity.propose(said, { activity: "체험학습 설문" });
    expectCardSaid(plan, "copy_activity");
    expect(plan.summary).toContain("「체험학습 설문 2차」로 복제합니다");
    expect(plan.input).toEqual({ activity: ORIGINAL, name: "체험학습 설문 2차" });
    const bodies = [];
    const duplicateForm = async (req, res) => {
      bodies.push(req.body);
      res.status(200).send({ form: { _id: COPY, title: req.body.title, board: board._id, isDraft: true } });
    };
    const done = await copyActivity.commit(ctx({ deps: { duplicateForm } }), plan.input, { pin: plan.pin });
    expect(bodies).toEqual([{ title: "체험학습 설문 2차" }]);
    expect(done.summary).toBe("「체험학습 설문 2차」를 만들었습니다(비공개).");
    // 남은 단계(복사본 고치기)가 원본이 아니라 이 복사본 id로 이어 간다(#1423).
    expect(done.saved).toEqual({ kind: "activity", id: COPY });
  });
});

describe("#1353 문항 순서 바꾸기", () => {
  test("말한 문항을 그 순서로 두고 _id는 그대로", () => {
    const plan = planActivityEdit({ form: form(), edit: { order: [3, 1] } });
    expect(plan.error).toBeUndefined();
    expect(plan.fields.map((field) => field._id)).toEqual(["q3", "q2", "q1"]);
    expect(activityEditSummary({ boardName: board.name, form: form(), plan })).toContain("문항 순서를 「하고 싶은 말」 → 「이름」 순으로");
  });

  test("지우는 문항을 순서에 넣으면 막는다", () => {
    expect(planActivityEdit({ form: form(), edit: { order: [3, 1], remove: [3] } }).error).toBeTruthy();
  });
});

describe("#1353 연 원본이 아닌 활동 고치기", () => {
  const onEditor = (extra = {}) =>
    ctx({ pageContext: { pageType: "activity", formId: ORIGINAL, boardId: board._id, activityEditor: { title: "체험학습 설문", fields } }, ...extra });

  test("편집 화면에서도 이름으로 가리킨 다른 활동은 edit_activity가 카드를 낸다", async () => {
    const plan = await editActivity.propose(onEditor(), { activity: "체험학습 설문 2차", order: [3, 1] });
    expectCardSaid(plan, "edit_activity");
    expect(plan.error).toBeUndefined();
    expect(plan.input.activity).toBe(COPY);
    const screen = await editActivity.propose(onEditor(), { activity: "체험학습 설문", order: [3, 1] });
    expect(screen.error).toBe("EDITOR_OPEN");
  });

  test("활동 초안 스킬은 다른 활동 이름을 따옴표로 말하면 edit_activity로 돌려보낸다", async () => {
    const out = await useSkill.handler(
      onEditor({ skillGate: {}, userMessage: "'체험학습 설문 2차'만 문항 순서를 바꿔 줘" }),
      { skillId: "activity-draft", request: "순서 바꾸기" }
    );
    expect(out).toMatchObject({ redo: true, redoWith: "edit_activity", summary: otherActivityText("체험학습 설문 2차") });
  });

  test("「방금 만든」은 연 원본보다 최근에 만든 활동", async () => {
    const newestMyActivity = async () => ({ _id: COPY, title: "체험학습 설문 2차" });
    const recent = await pointedActivity(onEditor({ deps: { newestMyActivity } }), "방금 만든 활동");
    expect(recent.text).toBe(COPY);
    const same = await pointedActivity(onEditor({ deps: { newestMyActivity: async () => ({ _id: ORIGINAL, title: "체험학습 설문" }) } }), "방금 만든 활동");
    expect(same).toEqual({ text: ORIGINAL, note: "지금 연 화면의 활동입니다." });
  });
});
