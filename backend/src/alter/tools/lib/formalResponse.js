/**
 * 기안문(양식 문서)·결재 칸이 있는 활동의 응답을 만든다: 문서 자리에 값을 넣어 완성본을 만들고 결재선을 갖춘다. No DB.
 *
 * 전에는 이런 활동이면 대화에서 낼 길이 없어 응답 화면 바로가기만 줬다. 모델은 자리마다 값만 쓰고, 양식에 넣는 일·견본 이름
 * 바꾸기·금액 셈 확인·결재 값 만들기는 코드가 한다. 파일·서명처럼 Alter가 못 채우는 꼭 채울 칸이 있거나 사용자가
 * 바라면 제출하지 않고 임시 저장한다(화면에서 이어 채운다).
 */
import {
  describeDocResponseSlotsForPrompt,
  mapSlotFillsToValues,
  fillDocResponseSlotsInOrder,
  resolveDocResponseSlots,
} from "../../../services/formResponseSlots.js";
import { parseRows, slotIssue } from "../../../services/docForm/index.js";
import { officialBody, withoutUnknownColumns, wrongWeekdays } from "../../../services/docForm/official.js";
import { settleSamples } from "../../../services/docForm/samples.js";
import { checkedTotals, wrongSums } from "../../../services/docForm/sums.js";
import { approvalValue, circulationValue, lineText, peopleGuide } from "./formalPeople.js";
import { answerShown, answerValue, conditionText, isSimpleField, respondentFields, visibleTo } from "./responseAnswers.js";

const FORMAL = new Set(["docResponse", "approval", "circulation"]);
const squash = (text) => String(text || "").replace(/\s+/g, "");
const quoted = (names) => names.map((name) => `「${name}」`).join(", ");

/** 문서 양식이나 결재선이 있는 활동인가. */
export const isFormalForm = (form) => respondentFields(form).some((field) => FORMAL.has(field.type));

const templateOf = (field) => String(field.content || field.template || "");
const docsOf = (form) => respondentFields(form).filter((field) => field.type === "docResponse" && templateOf(field).trim());
/** Alter가 채우지 못하는 칸(파일·서명 등). */
const manualOf = (form) => respondentFields(form).filter((field) => !FORMAL.has(field.type) && !isSimpleField(field));

const DOC_RULES = [
  "본문 자리에는 문서 전체를 쓰세요: 한 줄에 한 항목(1. → 가. → 1) 순서), 내역은 마크다운 표, 붙임이 있을 때만 「붙임」 줄, 마지막 글 끝에 「끝.」",
  "사용자가 준 사실만 쓰세요. 날짜·금액·대상처럼 꼭 필요한데 모르는 것은 지어내지 말고 먼저 물으세요. 사용자가 말한 합계가 품목 셈과 다르면 묻지 말고 셈한 값으로 쓰고, 무엇이 달라 어떻게 고쳤는지 답에 품목별 금액과 함께 알리세요",
  "표에는 값을 아는 열만 두세요. 말하지 않은 규격·단가 열은 만들지 말고 「정보 없음」으로 채우지 마세요. 답에 보이는 표도 같습니다.\n- 담당자·결재자 이름 자리와 시행일에는 실제 값이 자동으로 들어가니 비워 두세요",
];

/** 카드에서 한 줄로 줄이면 안 되는 글(본문). 누르기 전에 전부 읽을 수 있어야 한다. */
const isLong = (value) => String(value).includes("\n") || String(value).length > 200;
const isBody = (slot) => !slot.kind && squash(slot.name).includes("본문");
/** 본문을 자유롭게 쓰는 결재 양식인가(무엇이든 기안하는 두루 쓰는 양식). 이름이 아니라 양식의 꼴로 본다. */
export const takesAnyFiling = (form) =>
  respondentFields(form).some((field) => field.type === "approval") && docsOf(form).some((field) => resolveDocResponseSlots(templateOf(field)).some(isBody));
/** 본문이 「붙임」 줄로 파일을 말하는가. */
const saysAttachment = (docs) => docs.some((doc) => doc.values.some((value) => String(value || "").split("\n").some((line) => line.trim().startsWith("붙임"))));

/** 채울 자리·결재선을 모델에게 알리는 글(값 없이 불렀을 때). */
export const formalGuide = (form, candidates, last, rules = "") => {
  const fields = respondentFields(form);
  const lines = [];
  const simple = fields.filter(isSimpleField);
  if (simple.length) lines.push(`답 칸(answers): ${simple.map((field) => `「${field.label}」${field.required ? "(필수)" : ""}${field.options?.length ? ` 보기 ${field.options.join("/")}` : ""}${conditionText(field, form.fields)}`).join(", ")}`);
  for (const field of docsOf(form)) lines.push(`문서 「${field.label}」의 자리(document의 slot에 번호나 이름):\n${describeDocResponseSlotsForPrompt(templateOf(field)).list}`);
  lines.push(...peopleGuide(form, fields, candidates, last));
  const manual = manualOf(form);
  if (manual.length) lines.push(`Alter가 채우지 못하는 칸: ${quoted(manual.map((field) => field.label))}`);
  if (docsOf(form).length) lines.push(...DOC_RULES.map((rule) => `- ${rule}.`));
  lines.push("- 결재자를 말하지 않았으면 지난번 결재선을 쓰고(카드에 보임), 지난번도 없으면 묻지 말고 approvers를 비워 바로 부르세요: 쓴 기안이 임시 저장 카드로 먼저 나오고, 결재자는 카드와 함께 묻습니다. 묶음은 사용자가 이름을 말했을 때만 쓰고, 사람을 말했으면 approvers에 단계별로 적으세요.");
  if (rules) lines.push(rules);
  return lines.join("\n");
};

/** 문서 하나의 자리 값들. 고르기·품목 줄은 넣을 수 있는 값인지 먼저 본다. */
const documentValues = (field, given, official) => {
  const src = templateOf(field);
  const slots = resolveDocResponseSlots(src);
  const values = mapSlotFillsToValues(slots, given.map((one) => ({ key: one.slot, value: one.value })));
  const lost = given.filter((one) => !values.includes(one.value));
  if (lost.length) return { error: `문서에 없는 자리입니다: ${quoted(lost.map((one) => one.slot))}. 자리: ${slots.map((slot, i) => `${i + 1}. ${slot.name || slot.label}`).join(", ")}` };
  for (const [i, slot] of slots.entries()) {
    const issue = values[i] ? slotIssue(slot, values[i]) : "";
    if (issue) return { error: issue };
  }
  const trimmed = [];
  if (official) slots.forEach((slot, i) => values[i] && isBody(slot) && withoutUnknownColumns(values[i], trimmed));
  for (const [i, slot] of slots.entries()) if (values[i] && official && isBody(slot)) values[i] = officialBody(values[i]);
  const days = values.flatMap((value) => (value ? wrongWeekdays(value) : []));
  if (days.length) return { error: `요일이 달력과 다릅니다: ${days.join(", ")}. 날짜와 요일을 확인해 고치세요.` };
  const tables = slots.map((slot, i) => (values[i] && slot.kind === "rows" ? [slot.columns, ...parseRows(slot, values[i]).lines].map((row) => `| ${row.join(" | ")} |`).join("\n") : values[i]));
  const sums = tables.flatMap((value) => (value ? wrongSums(value) : []));
  if (sums.length) return { error: `금액 셈이 맞지 않습니다: ${sums.join("; ")}. 고쳐서 다시 부르세요.` };
  return { src, slots, values, trimmed, totals: tables.flatMap((value) => (value ? checkedTotals(value) : [])) };
};

const shownValue = (field, value) => (field.type === "checkbox" || typeof value === "object" ? answerShown(field, value) : String(value));

/** 답 칸들. 이름이 같은 문서 자리(제목)가 있으면 한쪽에만 써도 둘 다 채운다. */
const simpleValues = (form, answers, docs, facts) => {
  const fields = respondentFields(form).filter(isSimpleField);
  const data = {};
  const shown = [];
  for (const one of answers) {
    const want = squash(one.question);
    const field = want ? fields.find((each) => squash(each.label) === want) || fields.find((each) => squash(each.label).includes(want)) : fields.length === 1 ? fields[0] : null;
    if (!field) return { error: `「${one.question || ""}」 답 칸이 없습니다. 답 칸: ${quoted(fields.map((each) => each.label))}` };
    const made = answerValue(field, one.answer, facts);
    if (made.error) return { error: made.error };
    data[field._id] = made.value;
  }
  for (const field of fields) {
    for (const doc of docs) {
      const i = doc.slots.findIndex((slot) => !slot.kind && squash(slot.name || slot.label) === squash(field.label));
      if (i < 0) continue;
      if (data[field._id] === undefined && doc.values[i] && field.type === "text") data[field._id] = doc.values[i];
      else if (data[field._id] !== undefined && !doc.values[i]) doc.values[i] = String(data[field._id]);
    }
    if (data[field._id] !== undefined) {
      const value = shownValue(field, data[field._id]);
      shown.push({ label: field.label, value, ...(isLong(value) ? { long: true } : {}) });
    }
  }
  return { data, shown, missing: fields.filter((field) => field.required && field.type !== "checkbox" && (data[field._id] === undefined || data[field._id] === "")).map((field) => field.label) };
};

/** 말한 답에서 보이는 칸만 남긴 양식. 답이 틀린 칸은 여기서 거르지 않는다(simpleValues가 까닭을 말한다). */
const shownForm = (form, answers, facts) => {
  if (!respondentFields(form).some((field) => field.displayCondition?.enabled)) return form;
  const { data } = simpleValues(form, answers, [], facts);
  return data ? { ...form, fields: visibleTo(respondentFields(form), data, facts) } : form;
};

/**
 * 낼 응답 만들기.
 * @param {object} form
 * @param {{ answers?: object[], document?: object[], approvers?: object[], approvalGroup?: string, circulation?: string[], draft?: boolean }} said
 * @param {{ candidates: { approval: object[], circulation: object[] }, writer: string, today: string }} facts
 * @returns {{ error?: string, data?: object, card?: Array<{ label: string, value: string }>, left?: string[], manual?: string[], draft?: boolean, line?: object[] }}
 */
export const buildFormalResponse = (whole, said, { candidates, writer, today, now, zone }) => {
  const facts = { people: candidates.circulation, now, zone };
  const form = shownForm(whole, said.answers || [], facts);
  const fields = respondentFields(form);
  const docs = [];
  const docFields = docsOf(form);
  for (const [i, field] of docFields.entries()) {
    const mine = (said.document || []).filter((one) => (one.field ? squash(one.field) === squash(field.label) : i === 0));
    const made = documentValues(field, mine, fields.some((one) => one.type === "approval"));
    if (made.error) return { error: made.error };
    docs.push({ field, ...made });
  }
  const simple = simpleValues(form, said.answers || [], docs, facts);
  if (simple.error) return { error: simple.error };

  const data = { ...simple.data };
  const card = [...simple.shown];
  const missing = [...simple.missing];
  const unpicked = []; // 누구로 할지 듣지 못한 결재 단계
  const line = [];
  let circulation = [];
  const unknownCirculation = [];
  for (const field of fields) {
    if (field.type === "approval") {
      const made = approvalValue(form, field, { approvers: said.approvers, group: said.approvalGroup }, candidates.approval);
      if (made.error) return { error: made.error };
      data[field._id] = made.value;
      line.push(...made.steps);
      unpicked.push(...made.missing);
    } else if (field.type === "circulation") {
      const made = circulationValue(form, field, said.circulation, candidates.circulation);
      unknownCirculation.push(...made.unknown);
      if (made.users.length) data[field._id] = made.users;
      circulation = made.users;
      if (field.required && !made.users.length) missing.push(field.label);
    }
  }

  const left = [];
  for (const doc of docs) {
    const filled = fillDocResponseSlotsInOrder(doc.src, doc.values, doc.slots);
    const settled = settleSamples(doc.src, filled, { writer, today, approvers: line.map((step) => ({ label: step.label, name: step.approver?.userName })) });
    data[doc.field._id] = settled.text;
    doc.slots.forEach((slot, i) => {
      const name = slot.name || slot.label;
      if (doc.values[i]) {
        if (!card.some((one) => squash(one.label) === squash(name) && one.value === doc.values[i])) card.push({ label: slot.kind === "rows" ? slot.label : name, value: doc.values[i], ...(slot.kind !== "rows" && isLong(doc.values[i]) ? { long: true } : {}) });
      } else if (!slot.optional && doc.slots.some((one) => /^\(.*\)$/.test(String(one.raw || "").trim()))) missing.push(name);
      else if (slot.kind !== "person" && slot.kind !== "day") left.push(name);
    });
    for (const one of settled.put) card.push({ label: one.name, value: one.value });
    left.push(...settled.left.map((name) => `${name} 이름(양식에 적힌 이름 그대로)`));
  }
  if (line.length) card.push({ label: "결재선", value: lineText(line) });
  if (circulation.length) card.push({ label: "회람", value: circulation.map((one) => one.userName).join(", ") });

  const manual = manualOf(form);
  // 붙임이 있다고 쓴 문서를 파일 없이 올리면 반려된다. 파일은 화면에서만 붙일 수 있으니 저장까지만 한다.
  // 결재자를 모르면 되묻기 전에 쓴 기안부터 보인다(#2883: 결재선만 네 번 되묻고 기안서가 나오지 않았다). 빈 단계로는 제출하지 않는다.
  const attached = saysAttachment(docs);
  const byHand = manual.filter((field) => field.required || (attached && field.type === "file")).map((field) => field.label); // 화면에서 넣어야 낼 수 있는 칸
  const draft = Boolean(said.draft) || unpicked.length > 0 || byHand.length > 0;
  if (missing.length && !said.draft) return { error: `꼭 채울 자리가 비었습니다: ${quoted(missing)}. 아는 값이면 넣어 다시 부르고, 모르면 사용자에게 한 번에 물으세요(먼저 저장만 원하면 draft: true).` };
  if (!card.length) return { error: "넣을 값이 없습니다." };
  return { data, card, given: docs.flatMap((doc) => doc.values.filter(Boolean)), totals: docs.flatMap((doc) => doc.totals), left: [...missing, ...unpicked.map((label) => `결재 ${label}`), ...left], blank: missing, unpicked, manual: manual.map((field) => field.label), byHand, draft, line, circulation, unknownCirculation, trimmed: docs.flatMap((doc) => doc.trimmed) };
};
