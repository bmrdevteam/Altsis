/**
 * 이미 있는 활동의 문항 고치기 계획. No DB.
 *
 * 모델은 문항을 번호나 문항 글로 가리키고, 바꿀 것만 적는다(바꾸기·지우기·더하기). 새 문항 목록은 코드가 만든다:
 * 바꾸지 않은 문항은 _id와 설정을 그대로 두어 받은 응답이 이어지고, 더한 문항은 활동 만들기와 같은 정규화를 거친다.
 * 번호는 모두 고치기 전 목록 기준이다(지우고 더해도 모델이 번호를 다시 세지 않게).
 */

import { sayParts } from "../../core/say.js";
import { SAYINGS } from "../../core/sayings.js";
import { activityBody, QUESTION_TYPES, specIssue } from "./activitySpec.js";
import { quoteWith } from "../../core/particle.js";
import { clipWords } from "../../core/text.js";
import { countFormQuestions, isFormQuestion } from "../../../utils/formQuestions.js";

export const TYPE_LABEL = {
  text: "단답",
  textarea: "서술",
  number: "숫자",
  date: "날짜",
  time: "시각",
  radio: "객관식",
  select: "드롭다운",
  multiSelect: "여럿 고르기",
  checkbox: "체크",
  rating: "별점",
  scale: "척도",
  file: "파일",
  link: "링크",
  multiDate: "날짜 여러 개",
  userSelect: "사람",
  signature: "서명",
  drawing: "그림",
  location: "위치",
  aiChat: "AI 대화",
  content: "안내 글",
};

const CHAT_TYPES = new Set(QUESTION_TYPES);
const squash = (text) => String(text ?? "").replace(/\s+/g, "").toLowerCase();
const plain = (field) => (field && typeof field.toObject === "function" ? field.toObject() : { ...field });
const short = (label) => clipWords(label, 30);

/**
 * 번호(1부터) 또는 문항 글로 문항 하나를 고른다.
 * @returns {{ index?: number, error?: string }}
 */
export const findQuestion = (fields, ref) => {
  const count = fields.length;
  const numbered = typeof ref === "number" ? ref : Number((String(ref).trim().match(/^(\d+)\s*(번)?(\s*문항)?$/) || [])[1]);
  if (Number.isInteger(numbered) && numbered > 0) {
    return numbered <= count ? { index: numbered - 1 } : { error: `${numbered}번 문항이 없습니다. 문항은 1~${count}번입니다.` };
  }
  const want = squash(ref);
  if (!want) return { error: "어느 문항인지 번호나 문항 글로 적어 주세요." };
  const labels = fields.map((field) => squash(field.label));
  const exact = labels.flatMap((label, index) => (label === want ? [index] : []));
  if (exact.length === 1) return { index: exact[0] };
  const hits = labels.flatMap((label, index) => (label.includes(want) ? [index] : []));
  if (hits.length === 1) return { index: hits[0] };
  if (!hits.length) return { error: `${quoteWith(String(ref).slice(0, 40), "이/가")} 들어간 문항이 없습니다. 문항 번호로 다시 부르세요.` };
  return {
    error: `${quoteWith(String(ref).slice(0, 40), "이/가")} 들어간 문항이 ${hits.length}개입니다(${hits
      .map((index) => `${index + 1}번`)
      .join(", ")}). 문항 번호로 다시 부르세요.`,
  };
};

/** 모델이 고칠 곳을 고를 수 있게 보여 주는 문항 목록(번호·형식·보기·정답·배점). */
export const questionLines = (form) => {
  const quiz = !!form?.settings?.quizMode;
  return (form?.fields || []).map((raw, index) => {
    const field = plain(raw);
    const bits = [`${index + 1}. [${TYPE_LABEL[field.type] || field.type}] ${clipWords(field.label, 80)}`];
    if (Array.isArray(field.options) && field.options.length) bits.push(`보기: ${field.options.join(" / ")}`);
    if (quiz && field.correctAnswer !== undefined && field.correctAnswer !== null) {
      bits.push(`정답: ${Array.isArray(field.correctAnswer) ? field.correctAnswer.join(", ") : field.correctAnswer}`);
    }
    if (quiz && Number(field.points) > 0) bits.push(`${field.points}점`);
    if (field.required) bits.push("필수");
    return bits.join(" · ");
  });
};

/** 저장된 문항 → 활동 명세의 문항(검사용). 채팅에서 다루지 않는 형식은 안내 글로 보고 넘긴다. */
const toSpec = (field) =>
  CHAT_TYPES.has(field.type)
    ? {
        label: String(field.label || "안내"),
        type: field.type,
        options: Array.isArray(field.options) ? field.options.map(String) : [],
        ...(field.correctAnswer !== undefined && field.correctAnswer !== null ? { answer: field.correctAnswer } : {}),
      }
    : { label: String(field.label || "안내"), type: "content" };

/** 바꾸거나 더한 문항 하나만 검사한다. 화면에서 만든 다른 문항(정답 없는 퀴즈 문항 등)은 막지 않는다. */
const questionIssue = (field, number, quiz) => {
  const spec = toSpec(field);
  const gradable = ["radio", "select", "multiSelect", "number"].includes(spec.type);
  const issue = specIssue({ title: "활동", kind: quiz && gradable ? "quiz" : "general", questions: [spec] });
  return issue ? issue.replace(/1번 문항/g, `${number}번 문항`) : "";
};

/**
 * 바꾼 뒤 보기. options는 바꾼 뒤 보기 전체, addOptions는 기존 보기 뒤에 더할 보기다.
 * #1736: 「보기에 '휴식' 추가」에 모델이 options ["휴식"]만 넘겨 「보기가 1개」로 막혔고, 답은 「기존 보기가 부족하여」가 됐다.
 * 기존 보기와 하나도 겹치지 않고 하나뿐인 options는 보기 전체일 수 없으므로(고르는 문항은 2개 이상) 더하기로 읽는다.
 */
const nextOptions = (current, change) => {
  const now = Array.isArray(current) ? current.map(String) : [];
  const add = change.addOptions || [];
  let list = change.options;
  const lone = list && list.length < 2 && now.length > 0 && !list.some((one) => now.includes(one));
  if (lone) list = undefined;
  const extra = [...add, ...(lone ? change.options : [])];
  if (!extra.length) return { list };
  const base = list || now;
  const dup = extra.filter((one) => base.includes(one));
  if (dup.length) return { error: `보기에 이미 있는 것: ${dup.map((one) => `「${one}」`).join(", ")}(지금 보기: ${now.join(" / ") || "없음"}).` };
  return { list: [...base, ...extra] };
};

// 바뀌는 칸의 낱말 열쇠(say.word.changed.*). 글은 그 낱말을 「·」로 잇는다.
const changeKeys = (change) =>
  [
    change.label !== undefined && "label",
    change.type !== undefined && "type",
    (change.options !== undefined || change.addOptions !== undefined) && "options",
    change.answer !== undefined && "answer",
    change.points !== undefined && "points",
    change.required !== undefined && (change.required ? "required" : "optional"),
    change.content !== undefined && "content",
  ].filter(Boolean).map((name) => `say.word.changed.${name}`);
const changeWords = (change) => changeKeys(change).map((key) => SAYINGS[key]).join("·");
const CHANGE_KEY_OF = Object.fromEntries(Object.keys(SAYINGS).filter((key) => key.startsWith("say.word.changed.")).map((key) => [SAYINGS[key], key]));
/** 「보기·정답」 → 낱말 열쇠 목록(쉼표). 모르는 낱말이 섞였으면 빈 글자(옮기지 못한 조각). */
const whatSays = (what) => {
  const keys = String(what || "").split("·").map((word) => CHANGE_KEY_OF[word]);
  return keys.length && keys.every(Boolean) ? keys.join(",") : "";
};

/**
 * @param {{ form: object, edit: { title?: string, description?: string, change?: object[], remove?: (number|string)[], add?: object[], addAfter?: number } }} params
 * @returns {{ error?: string, fields?: object[], title?: string, description?: string, changed: object[], removed: object[], added: object[] }}
 */
export const planActivityEdit = ({ form, edit }) => {
  const quiz = !!form?.settings?.quizMode;
  const before = (form?.fields || []).map(plain);
  const result = { changed: [], removed: [], added: [] };
  const fields = before.map((field) => ({ ...field }));

  for (const change of edit.change || []) {
    const found = findQuestion(before, change.question);
    if (found.error) return { ...result, error: found.error };
    const field = fields[found.index];
    if (change.label !== undefined) field.label = change.label;
    if (change.type !== undefined) field.type = change.type;
    const options = nextOptions(field.options, change);
    if (options.error) return { ...result, error: `${found.index + 1}번 문항 ${options.error}` };
    if (options.list) field.options = options.list;
    if (change.required !== undefined) field.required = change.required;
    if (change.content !== undefined) field.content = change.content;
    if (change.points !== undefined) field.points = change.points;
    if (change.answer !== undefined) {
      if (!quiz) return { ...result, error: "퀴즈가 아닌 활동이라 정답을 둘 수 없습니다. 정답을 빼고 다시 부르세요." };
      field.correctAnswer = field.type === "number" ? Number(change.answer) : change.answer;
    }
    const issue = questionIssue(field, found.index + 1, quiz);
    if (issue) return { ...result, error: issue };
    result.changed.push({ number: found.index + 1, label: field.label, what: changeWords(change) });
  }

  const removeAt = new Set();
  for (const ref of edit.remove || []) {
    const found = findQuestion(before, ref);
    if (found.error) return { ...result, error: found.error };
    removeAt.add(found.index);
  }
  for (const index of [...removeAt].sort((a, b) => a - b)) {
    result.removed.push({ number: index + 1, label: before[index].label, id: String(before[index]._id || "") });
  }

  let added = [];
  if (Array.isArray(edit.add) && edit.add.length) {
    added = activityBody({ title: form?.title || "활동", kind: quiz ? "quiz" : "general", questions: edit.add }).fields;
    for (const [offset, field] of added.entries()) {
      const issue = questionIssue(field, before.length + offset + 1, quiz);
      if (issue) return { ...result, error: `더할 문항 가운데: ${issue}` };
    }
  }
  const after = edit.addAfter === undefined ? before.length : Math.min(Math.max(0, edit.addAfter), before.length);

  const next = [];
  if (after === 0) next.push(...added);
  for (const [index, field] of fields.entries()) {
    if (!removeAt.has(index)) next.push(field);
    if (index + 1 === after) next.push(...added);
  }
  // 문항 순서 바꾸기(#1353): 적은 문항들이 차지한 자리에 적은 순서대로 넣는다. 적지 않은 문항은 제자리.
  if (Array.isArray(edit.order) && edit.order.length) {
    const picked = [];
    for (const ref of edit.order) {
      const found = findQuestion(before, ref);
      if (found.error) return { ...result, error: found.error };
      if (removeAt.has(found.index)) return { ...result, error: `${found.index + 1}번 문항은 지우면서 순서에도 넣었습니다. 하나만 고르세요.` };
      if (!picked.includes(fields[found.index])) picked.push(fields[found.index]);
    }
    const slots = next.flatMap((field, index) => (picked.includes(field) ? [index] : []));
    if (slots.some((slot, k) => next[slot] !== picked[k])) result.reordered = picked.map((field) => field.label);
    slots.forEach((slot, k) => {
      next[slot] = picked[k];
    });
  }
  if (!next.some(isFormQuestion)) {
    return { ...result, error: "문항을 모두 지우면 활동이 비게 됩니다. 활동 자체를 지우는 일은 보드 화면에서 하세요." };
  }
  next.forEach((field, index) => {
    field.order = index;
  });
  for (const field of added) {
    result.added.push({ number: next.indexOf(field) + 1, label: field.label });
  }

  if (edit.title !== undefined && edit.title !== form?.title) result.title = edit.title;
  if (edit.description !== undefined && edit.description !== (form?.description || "")) result.description = edit.description;
  const touchesFields = result.changed.length || result.removed.length || result.added.length || result.reordered;
  if (!touchesFields && result.title === undefined && result.description === undefined) {
    return { ...result, error: "바꿀 것이 없습니다." };
  }
  return { ...result, ...(touchesFields ? { fields: next } : {}) };
};

/**
 * 확인 카드 문구. 무엇이 바뀌고 무엇이 사라지는지(받은 응답 포함), 공개 중이면 바로 보인다는 것까지.
 * @param {{ boardName: string, form: object, plan: object, lostAnswers?: Record<string, number> }} params
 */
export const activityEditSummary = ({ boardName, form, plan, lostAnswers = {} }) => {
  const parts = [];
  // said: 다른 언어 화면용 조각(core/say.js sayParts). 글자는 parts로 전과 같이 만든다. null은 옮길 틀이 없는 조각(원문을 펼쳐 보인다).
  const said = [["say.summary.activityEdit", { board: boardName, title: form?.title || "활동" }]];
  const add = (text, piece) => (parts.push(text), said.push(piece));
  if (plan.title !== undefined) add(`제목을 ${quoteWith(plan.title, "으로/로")}`, ["say.part.newTitle", { value: plan.title }]);
  // 설명 값을 카드에 적는다(#1222 45R: 「설명을 새로」만 보여 무엇으로 바뀌는지 카드에서 볼 수 없었다).
  if (plan.description !== undefined) {
    const value = clipWords(String(plan.description).trim(), 80);
    add(value ? `설명을 ${quoteWith(value, "으로/로")}` : "설명을 비움", value ? ["say.part.newDescription", { value }] : ["say.part.descriptionCleared"]);
  }
  for (const one of plan.changed) add(`${one.number}번 「${short(one.label)}」 ${one.what} 바꿈`, whatSays(one.what) ? ["say.part.questionChanged", { n: one.number, label: short(one.label), whatSays: whatSays(one.what) }] : null);
  for (const one of plan.removed) {
    const lost = Number(lostAnswers[one.id]) || 0;
    const at = { n: one.number, label: short(one.label) };
    add(`${one.number}번 「${short(one.label)}」 지움${lost ? `(이 문항에 받은 응답 ${lost}개도 함께 지워집니다)` : ""}`, lost ? ["say.part.questionRemovedLost", { ...at, lost }] : ["say.part.questionRemoved", at]);
  }
  if (plan.reordered) add(`문항 순서를 ${plan.reordered.map((label) => `「${short(label)}」`).join(" → ")} 순으로`, ["say.part.reordered", { order: plan.reordered.map((label) => `“${short(label)}”`).join(" → ") }]);
  if (plan.added.length) {
    add(`문항 ${plan.added.length}개 더함(${plan.added.map((one) => `${one.number}번 「${short(one.label)}」`).join(", ")})`, ["say.part.questionsAdded", { n: plan.added.length, list: plan.added.map((one) => `${one.number} “${short(one.label)}”`).join(", ") }]);
  }
  const count = plan.fields ? countFormQuestions(plan.fields) : 0;
  if (count) said.push(["say.note.questionCount", { n: count }]);
  if (!form?.isDraft) said.push(["say.note.editPublic"]);
  const tail = [
    count ? `고친 뒤 문항 ${count}개입니다.` : "",
    form?.isDraft ? "" : "공개 중인 활동이라 저장하면 응답자에게 바로 보입니다.",
  ]
    .filter(Boolean)
    .join(" ");
  return sayParts(`「${boardName}」 보드의 ${quoteWith(form?.title || "활동", "을/를")} 고칩니다: ${parts.join(", ")}.${tail ? ` ${tail}` : ""}`, said);
};
