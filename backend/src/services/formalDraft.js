/**
 * 응답 화면의 기안 초안에 붙는 코드 일: 학교 작성 규칙 찾기, 견본 이름·날짜 바꾸기, 끝 표시, 금액·요일 확인.
 * 대화에서 바로 내는 길(alter/tools/lib/formalResponse.js)과 같은 규칙(docForm/)을 쓴다.
 */
import { dayKey } from "../utils/schoolTime.js";
import { loadSchoolTimeZone } from "./academyTimeZone.js";
import { officialBody, wrongWeekdays } from "./docForm/official.js";
import { settleSamples } from "./docForm/samples.js";
import { wrongSums } from "./docForm/sums.js";
import { readDocResponseSlotValues } from "./docResponseRefine.js";
import { fillDocResponseSlotsInOrder, resolveDocResponseSlots } from "./formResponseSlots.js";
import { loadWritingRules, writingRulesText } from "./schoolWritingRules.js";

const hasApproval = (fields) => (fields || []).some((field) => field?.type === "approval");

/** 결재 문서면 학교 작성 규칙 글, 아니면 "". */
export const formalWritingRules = async ({ academyId, school, user, fields, about }) => {
  if (!hasApproval(fields) || !fields.some((field) => field.type === "docResponse")) return "";
  return writingRulesText(await loadWritingRules({ academyId, schoolId: school?._id, userId: user?._id, about }));
};

const approversOf = (fields, byField) =>
  fields
    .filter((field) => field.type === "approval")
    .flatMap((field) => {
      const picked = byField[String(field.fieldId)]?.steps || [];
      const now = (field.people?.steps || []).map((step) => ({ label: step.label, name: picked.find((one) => one.no === step.no)?.approver?.userName || step.current || "" }));
      return [...now, ...(field.people?.fixed || [])];
    });

/**
 * 초안의 문서 칸을 마무리한다(byField를 고친다).
 * @returns {Promise<string>} 답에 붙일 확인할 것. 없으면 "".
 */
export const settleFormalDraft = async ({ academyId, fields, byField, bases, user }) => {
  const docs = Object.keys(bases || {}).filter((id) => typeof byField[id] === "string" && String(bases[id] || "").trim());
  if (!docs.length) return "";
  const official = hasApproval(fields);
  const today = dayKey(new Date(), await loadSchoolTimeZone(academyId));
  const wrong = [];
  for (const id of docs) {
    const slots = resolveDocResponseSlots(bases[id]);
    const values = readDocResponseSlotValues(bases[id], byField[id]);
    if (values?.length === slots.length) {
      wrong.push(...values.flatMap((value) => [...wrongSums(value), ...wrongWeekdays(value)]));
      const body = official ? slots.findIndex((slot, i) => !slot.kind && String(slot.name || "").includes("본문") && values[i]) : -1;
      if (body >= 0 && officialBody(values[body]) !== values[body]) {
        values[body] = officialBody(values[body]);
        byField[id] = fillDocResponseSlotsInOrder(bases[id], values, slots);
      }
    }
    byField[id] = settleSamples(bases[id], byField[id], { writer: user?.userName, approvers: approversOf(fields, byField), today }).text;
  }
  return wrong.length ? ` 확인할 것: ${wrong.join("; ")}.` : "";
};
