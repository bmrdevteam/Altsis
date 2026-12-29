/**
 * 결재 한 건의 확인 카드 표: 누가 어느 활동에 무엇을 적어 냈는지. 승인을 누르기 전에 읽어 볼 수 있게 한다.
 * 답은 화면이 응답 하나를 여는 API(altSheetRows.findById)를 같은 사용자로 불러 받아, 보이는 칸이 화면과 같다.
 * 읽지 못하면 null을 주고, 카드는 전처럼 요약 글로 보인다.
 */
import { AltForm } from "../../../models/index.js";
import { isFormQuestion } from "../../../utils/formQuestions.js";
import { say, saidField } from "../../core/say.js";
import { callController } from "./controllerCall.js";
import { answerShown, isSimpleField } from "./responseAnswers.js";

const ANSWERS_MAX = 7;
const WORKFLOW = new Set(["approval", "circulation"]);

const filled = (value) => value !== undefined && value !== null && value !== "" && !(Array.isArray(value) && !value.length);

/** 적힌 답을 카드 줄로. 글로 보일 수 없는 칸(파일·서명 등)과 넘친 칸은 수만 알린다. */
export const answerFields = (form, data) => {
  const answered = (form?.fields || []).filter((field) => isFormQuestion(field) && !WORKFLOW.has(field.type) && filled(data?.[String(field._id)]));
  const shown = answered.filter(isSimpleField).slice(0, ANSWERS_MAX);
  const left = answered.length - shown.length;
  return [
    ...shown.map((field) => ({ label: String(field.label || ""), value: answerShown(field, data[String(field._id)]) })),
    ...(left ? [saidField({ label: "그 밖", value: say("say.value.moreInActivity", { n: left }).text })] : []),
  ];
};

/**
 * @param {object} ctx
 * @param {object} item 결재 할 일 하나(services/schoolTodos.js)
 * @param {{ findById?: Function }} api altSheetRows 컨트롤러
 */
export const approvalFields = async (ctx, item, api) => {
  const body = await callController(api.findById, { user: ctx.user, params: { _id: String(item.rowId) }, label: "응답 불러오기" });
  const loadForm = ctx.deps?.loadForm || ((id) => AltForm(ctx.academyId).findById(id).select("fields").lean());
  const form = await loadForm(String(item.formId));
  if (!body?.row || !form) return null;
  return [
    { label: "활동", value: String(item.formTitle || "") },
    { label: "제출한 사람", value: String(item.respondentName || "") },
    ...(item.stepLabel ? [{ label: "결재 단계", value: String(item.stepLabel) }] : []),
    ...answerFields(form, body.row.data || {}),
  ];
};
