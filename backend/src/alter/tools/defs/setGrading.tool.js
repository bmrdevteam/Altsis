/**
 * 이미 있는 활동의 채점 방식을 정한다: 퀴즈(정답·배점으로 자동 채점), 평가(교사가 점수·루브릭으로 채점), 채점 없음.
 *
 * 채점 방식은 활동 편집 화면에서만 바꿀 수 있어, "이 활동 퀴즈로 바꿔 줘", "서술형은 루브릭으로 채점하게 해 줘"는
 * 화면 위치 안내로 끝났고, 채점할 평가 활동이 없을 때 Alter는 갈 곳을 지어냈다(2026-12-12 네 기둥 평가의
 * form.quiz·form.assessment, 햇살중 실측). 바꿀 것 없이 부르면 지금 채점 상태를 읽어 주고, 바꿀 것을 주면
 * 확인 카드를 만든다. 저장은 화면의 활동 저장 API(altForms.update)를 같은 사용자로 불러 권한과 퀴즈·평가
 * 동시 사용 금지 검사가 화면과 같다.
 */

import { openTitle, sayDone } from "../../core/say.js";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { quoteWith } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";
import { verifySavedForm } from "../lib/savedRead.js";
import { formStamp, findActivities, pickEditableActivity } from "../lib/editableActivity.js";
import { gradingLines, gradingSummary, planGrading } from "../lib/gradingPlan.js";
import { editPath } from "../lib/screenPaths.js";

const questionRef = z
  .union([z.number().int().min(1).max(200), z.string().trim().min(1).max(200)])
  .describe("문항 번호(1부터) 또는 문항 글");

const question = z
  .object({
    question: questionRef,
    answer: z
      .union([z.string().max(100), z.array(z.string().max(100)).max(20), z.number()])
      .optional()
      .describe("퀴즈 정답(보기 글자 그대로)"),
    points: z.number().min(0).max(100).optional().describe("배점·만점"),
    method: z.enum(["score", "rubric", "completion", "none"]).optional().describe("평가: score 점수, rubric 루브릭, completion 냈으면 만점"),
    rubric: z.string().trim().min(1).max(80).optional().describe("평가: 붙일 루브릭 제목"),
  })
  .strict();

const rubric = z
  .object({
    title: z.string().trim().min(1).max(80),
    levels: z
      .array(
        z
          .object({
            label: z.string().trim().min(1).max(40),
            description: z.string().trim().max(300).optional(),
            points: z.number().min(0).max(100),
          })
          .strict()
      )
      .min(2, "루브릭 수준은 2개 이상입니다.")
      .max(8)
      .describe("높은 수준부터"),
  })
  .strict();

const input = z
  .object({
    activity: z.string().trim().max(120).optional().describe("활동 이름(같은 이름이 여럿이면 「보드/활동」). 비우면 지금 화면의 활동"),
    mode: z.enum(["quiz", "assessment", "none"]).optional().describe("quiz 정답 자동 채점, assessment 교사 채점, none 채점 끔. 비우면 읽기"),
    questions: z.array(question).max(40).optional(),
    rubrics: z.array(rubric).max(10).optional().describe("평가: 더하거나 같은 제목을 바꿀 루브릭"),
  })
  .strict();

const EDITOR_PAGES = new Set(["activity", "form-editor"]);
const hasChange = (data) => Boolean(data.mode || data.questions?.length || data.rubrics?.length);
const targetOf = (ctx, data) => String(data.activity || "").trim() || String(ctx.pageContext?.formId || "").trim();

/** 이미 받은 응답 수(임시 저장 제외). 퀴즈로 바꾸면 이 응답들은 자동 채점되지 않는다. */
const countResponses = async (ctx, formId) => {
  if (ctx.deps?.countResponses) return ctx.deps.countResponses(formId);
  const { AltSheetRow } = await import("../../../models/index.js");
  return AltSheetRow(ctx.academyId).countDocuments({ form: formId, isDraft: { $ne: true } });
};

const setGrading = defineTool({
  name: "set_grading", mcp: "off",
  label: "채점 방식",
  activity: "채점 방식 정하는 중",
  description:
    "이미 있는 활동의 채점 방식을 정합니다: 퀴즈(정답·배점 자동 채점), 평가(교사가 점수·루브릭으로 채점), 채점 끄기. 바꿀 것 없이 부르면 문항별 지금 채점 상태를 줍니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "boards",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    costTier: "low",
  },
  promptHints: [
    "있는 활동을 퀴즈·평가로 바꾸거나 정답·배점·루브릭을 정해 달라면 set_grading으로 지금 상태를 먼저 보고, 바꿀 것만 담아 다시 부르세요.",
  ],
  include: (deps = {}) => wantsBoardWork(deps, "form"),
  async propose(ctx, data) {
    const target = targetOf(ctx, data);
    if (!target) {
      return { error: "INVALID_INPUT", summary: "어느 활동의 채점 방식인지 activity에 활동 이름을 적어 다시 부르세요." };
    }
    if (hasChange(data) && EDITOR_PAGES.has(String(ctx.pageContext?.pageType || ""))) {
      return {
        error: "EDITOR_OPEN",
        summary:
          "지금 활동 편집 화면이 열려 있습니다. 저장된 활동을 바로 바꾸면 화면의 저장 안 한 내용과 엇갈리므로, 화면에 반영하는 활동 초안(use_skill activity-draft)으로 채점 방식을 정하세요.",
      };
    }
    const picked = await pickEditableActivity(ctx, target, { tool: "set_grading" });
    if (picked.error) return { error: "NO_ACTIVITY", summary: picked.error };
    const { form, board } = picked.row;
    const boardName = board?.name || "보드";
    if (!hasChange(data)) {
      return {
        read: true,
        summary: `${picked.note ? `${picked.note} ` : ""}「${boardName}」 보드의 「${form.title}」 채점 상태입니다. 번호는 지금 문항 목록 기준입니다.\n${gradingLines(form).join(
          "\n"
        )}\n바꾸려면 mode와 바꿀 문항만 담아 set_grading을 다시 부르세요(activity는 「${picked.row.pick}」).`,
      };
    }
    const plan = planGrading({ form, data });
    if (plan.error) return { error: "INVALID_INPUT", summary: plan.error };
    const responses = await countResponses(ctx, String(form._id));
    const summary = gradingSummary({ boardName, form, plan, responses });
    // 누를 때는 이름이 아니라 고른 활동 id로 다시 찾고, 그사이 활동이 바뀌었으면 저장하지 않는다(번호가 달라질 수 있다).
    return { summary, input: { ...data, activity: String(form._id) }, pin: formStamp(form) };
  },
  async commit(ctx, data, { pin } = {}) {
    const rows = await findActivities(ctx, data.activity);
    const row = rows.length === 1 ? rows[0] : null;
    if (!row) throw new AlterError("FORBIDDEN", 403, "이 활동을 고칠 권한이 없어졌거나 활동을 찾지 못했습니다.");
    if (pin && formStamp(row.form) !== pin) {
      throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 활동이 바뀌었습니다. 다시 요청해 주세요.");
    }
    const plan = planGrading({ form: row.form, data });
    if (plan.error) throw new AlterError("INVALID_INPUT", 400, plan.error);
    const body = {
      settings: plan.settings,
      ...(plan.fields ? { fields: plan.fields } : {}),
      ...(plan.rubricsChanged ? { rubrics: plan.rubrics } : {}),
    };
    const update = ctx.deps?.updateForm || (await import("../../../controllers/altForms.js")).update;
    await callController(update, {
      user: ctx.user,
      params: { _id: String(row.form._id) },
      body,
      label: "채점 방식 정하기",
      forbidden: "이 활동을 고칠 권한이 없습니다. 작성자·보드 관리자·학교 관리자만 고칠 수 있습니다.",
    });
    const done =
      plan.mode === "quiz"
        ? `퀴즈로 정했습니다(자동 채점 ${plan.count}문항, 총 ${plan.total}점)`
        : plan.mode === "assessment"
          ? `평가 활동으로 정했습니다(채점 ${plan.count}문항, 만점 ${plan.total}점). 학생 답이 들어오면 Alter에게 채점을 맡길 수 있습니다`
          : "채점을 껐습니다";
    return {
      summary: sayDone(`${quoteWith(row.form.title, "을/를")} ${done}.`, plan.mode === "quiz" ? "say.done.gradingQuiz" : plan.mode === "assessment" ? "say.done.gradingAssessment" : "say.done.gradingOff", { title: row.form.title, count: Number(plan.count) || 0, total: Number(plan.total) || 0 }),
      links: [{ kind: "page", title: openTitle(row.form.title), path: editPath(row.board?._id || row.form.board, row.form._id) }],
      expect: { id: String(row.form._id), mode: plan.mode },
      refresh: "boards",
    };
  },
  // 저장 뒤 다시 읽기(#879): 활동을 id로 다시 읽어 expect와 견준다.
  verify: (ctx, data, done) => verifySavedForm(ctx.academyId, done?.expect),
});

export default setGrading;
