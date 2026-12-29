/**
 * 모델이 적은 활동 명세 → 화면의 활동 저장 API(altForms.create)에 넣을 본문.
 *
 * 문항·설정의 정규화는 활동 초안 스킬과 같은 normalizeActivityDraft를 쓴다. 화면의 Alter 초안과
 * 채팅에서 바로 만든 활동이 같은 모양이 되게 한다. 여기서는 그 위에 코드로 확인할 수 있는 것만 본다:
 * 퀴즈 정답이 보기 안에 있는지, 점수가 있는지, 선택형에 보기가 있는지. 모델에게 다시 쓰게 할 문장은
 * 어느 문항이 왜 틀렸는지만 적는다.
 */

import { z } from "zod";
import { normalizeActivityDraft } from "../../../services/aiSkills.js";
import { parseSeoulDateTime } from "./settingsCatalog.js";
import { wallLabel } from "./wallTime.js";
import { markSlotField, slotsIssue, slotsSchema, slotsText, withSlotQuestion } from "./activitySlots.js";
import { asksExplanation } from "../../routing/rules/explainAsk.js";
import { quoteWith } from "../../core/particle.js";
import { saidField, say, sayAs, sayField, sayWord } from "../../core/say.js";
import { clipWords } from "../../core/text.js";
import { countFormQuestions, formQuestions } from "../../../utils/formQuestions.js";
import { sentenceAbout, withoutQuoted, withoutQuotedExcept } from "../../core/quotedName.js";

/** 채팅에서 만들 수 있는 문항 형식. 결재·회람·AI 챗봇처럼 설정이 많은 형식은 화면에서 만든다. */
export const QUESTION_TYPES = [
  "text",
  "textarea",
  "number",
  "date",
  "time",
  "radio",
  "select",
  "multiSelect",
  "checkbox",
  "rating",
  "scale",
  "file",
  "link",
  "content",
];

const CHOICE_TYPES = new Set(["radio", "select", "multiSelect"]);
const GRADABLE_TYPES = new Set(["radio", "select", "multiSelect", "number"]);

export const KIND_TYPES = ["quiz", "survey", "application", "checklist", "assessment", "general"];
const KIND_LABEL = {
  quiz: "퀴즈",
  survey: "설문",
  application: "신청",
  checklist: "체크리스트",
  assessment: "평가 활동",
  general: "활동",
};

export const questionSchema = z
  .object({
    label: z.string().trim().min(1, "문항 제목이 필요합니다.").max(200),
    type: z.enum(QUESTION_TYPES).describe("radio 하나 고름, multiSelect 여럿 고름, content 안내 글"),
    required: z.boolean().optional(),
    options: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
    answer: z
      .union([z.string().max(100), z.array(z.string().max(100)).max(20), z.number()])
      .optional()
      .describe("퀴즈 정답(보기 글자 그대로)"),
    points: z.number().min(0).max(100).optional(),
    content: z.string().max(4000).optional(),
  })
  .strict();

/** 사용자 말로 정할 수 있는 종류(이름이 그 말 그대로인 것). 「평가 활동」·「활동」은 흔한 말이라 말로 정하지 않는다. */
const SAID_KINDS = ["quiz", "survey", "application", "checklist"];

/**
 * 종류는 모델이 아니라 사용자 말이 정한다(공개와 같다, #1485). 모델이 kind를 비우거나 general로 두면
 * 이 활동에 대한 말에 든 종류 이름(퀴즈·설문·신청·체크리스트)이 하나일 때 그 종류로 정한다.
 * 「독서 확인 퀴즈 만들어 줘」가 kind 없이 와 일반 활동이 됐고, 퀴즈 정답 계약(specIssue)을 지나쳐
 * 정답 없는 객관식이 나왔다(2026-12-19 측정 activity-reading-quiz). 퀴즈는 고르는 문항이 있을 때만 정한다
 * (없으면 specIssue가 general로 바꾸라 하고, 다시 퀴즈로 정하면 고리가 돈다).
 * @returns {{ kind: string|undefined, note: string }} note는 말로 정했을 때 모델에게 알릴 문장(아니면 "")
 */
export const kindSaid = (spec, request) => {
  if (spec.kind && spec.kind !== "general") return { kind: spec.kind, note: "" };
  const about = sentenceAbout(request, spec.title) || withoutQuoted(request);
  const named = SAID_KINDS.filter((kind) => about.includes(KIND_LABEL[kind]));
  if (named.length !== 1) return { kind: spec.kind, note: "" };
  const [kind] = named;
  if (kind === "quiz" && !(spec.questions || []).some((q) => GRADABLE_TYPES.has(q.type))) return { kind: spec.kind, note: "" };
  return { kind, note: `사용자 말대로 kind를 ${kind}(${KIND_LABEL[kind]})로 정했습니다(바꾸지 마세요).` };
};

const REQUIRED_WORD = "필수";
const occurrences = (text, word) => {
  const found = [];
  for (let at = text.indexOf(word); at >= 0 && word; at = text.indexOf(word, at + word.length)) found.push(at);
  return found;
};
/** 문항 이름부터 다음 문항 이름 또는 괄호 밖 첫 쉼표까지(그 문항을 말한 마디). */
const clauseEnd = (text, from, next) => {
  let depth = 0;
  for (let at = from; at < next; at += 1) {
    const ch = text[at];
    if ("(「『[".includes(ch)) depth += 1;
    else if (")」』]".includes(ch)) depth = Math.max(0, depth - 1);
    else if (depth === 0 && ",.\n".includes(ch)) return at;
  }
  return next;
};

/**
 * 필수는 사용자 말이 정한다(#1918): 「이름(필수 단답)과 간식(객관식, 사과/바나나)」에서 모델이 간식까지 required로 넘겨
 * 두 문항이 다 필수로 저장됐다. 「필수」가 모두 문항마다 말한 마디 안에 있으면(문항별로 정한 말), 그 말이 없는 문항은 필수로 두지 않는다.
 * 「모두 필수로」처럼 마디 밖의 「필수」가 있거나 문항 이름을 말에서 찾지 못하면 모델 값을 그대로 둔다.
 */
export const requiredSaid = (spec, request) => {
  const questions = spec.questions || [];
  // 활동 제목 같은 따옴표 글은 비운다: 「'77R 간식 신청 양식'」의 간식이 문항 「간식」으로 읽히지 않게.
  const text = withoutQuotedExcept(request, questions.map((q) => q.label));
  const words = occurrences(text, REQUIRED_WORD);
  if (!words.length || !questions.some((q) => q.required === true)) return spec;
  const starts = questions.map((q) => text.indexOf(String(q.label ?? "").trim()));
  if (starts.some((at) => at < 0)) return spec;
  const order = [...starts].sort((a, b) => a - b);
  const spans = starts.map((at) => [at, clauseEnd(text, at, order.find((other) => other > at) ?? text.length)]);
  const inside = (at) => spans.some(([from, to]) => at >= from && at < to);
  if (!words.every(inside)) return spec;
  const said = spans.map(([from, to]) => words.some((at) => at >= from && at < to));
  if (!questions.some((q, index) => q.required === true && !said[index])) return spec;
  return { ...spec, questions: questions.map((q, index) => (q.required === true && !said[index] ? { ...q, required: false } : q)) };
};

/** requiredSaid가 선택으로 돌린 문항을 모델에게 알리는 말(#2610: 카드는 선택인데 답 본문은 모델이 넘긴 「필수」를 적었다). */
export const requiredNote = (before, after) => {
  const freed = (after.questions || []).filter((q, i) => q.required === false && before.questions?.[i]?.required === true);
  return freed.length ? ` ${freed.map((q) => `「${q.label}」`).join("·")}은 필수라고 하지 않아 선택으로 둡니다. 답에서도 선택으로 적으세요.` : "";
};

/** 해설을 부탁받았는데 활동에는 담을 칸이 없음을 모델에게 알리는 말(#2874). said는 이번 말과 앞 대화. */
export const explainNote = (said) =>
  asksExplanation(said)
    ? "활동 문항에는 해설·모범 답안 칸이 없어 이 카드와 활동에 들어가지 않습니다. 해설은 답 본문에 문항마다 적고, 활동에는 저장되지 않는다고 한 줄로 알리세요. 카드나 활동에 넣었다고 말하지 마세요."
    : "";

const DATE_TEXT_RE = /^\d{4}-\d{2}-\d{2}( \d{1,2}:\d{2})?$/;

export const activitySpecShape = {
  title: z.string().trim().min(1, "활동 제목이 필요합니다.").max(100),
  description: z.string().max(2000).optional(),
  kind: z.enum(KIND_TYPES).optional(),
  questions: z.array(questionSchema).min(1, "문항이 하나 이상 필요합니다.").max(40),
  openAt: z.string().regex(DATE_TEXT_RE, "시작은 YYYY-MM-DD 또는 YYYY-MM-DD HH:mm입니다.").optional(),
  closeAt: z.string().regex(DATE_TEXT_RE, "마감은 YYYY-MM-DD 또는 YYYY-MM-DD HH:mm입니다.").optional(),
  allowResubmit: z.boolean().optional(),
  allowMultipleResponses: z.boolean().optional(),
  shareResponses: z.boolean().optional(),
  slots: slotsSchema,
};

const at = (index) => `${index + 1}번 문항`;

/** "문항 1", "질문2", "보기 1", "옵션 A"처럼 내용 없이 번호만 있는 틀. 교사가 다시 다 써야 하는 결과다. */
const PLACEHOLDER_RE = /^\s*(문항|질문|항목|보기|옵션|선택지|option|question)\s*[0-9A-Za-z]{0,2}\s*$/i;

/**
 * 코드로 확인할 수 있는 명세 오류. 첫 오류만 돌려준다(모델이 한 번에 고칠 수 있게 무엇을 어떻게 고칠지 적는다).
 * @returns {string} 오류 문장, 없으면 ""
 */
export const specIssue = (spec) => {
  const quiz = spec.kind === "quiz";
  for (const [index, q] of spec.questions.entries()) {
    const options = q.options || [];
    if (PLACEHOLDER_RE.test(q.label) || options.some((one) => PLACEHOLDER_RE.test(one))) {
      return `${index + 1}번 문항이 「${q.label}」처럼 빈 틀입니다. 학생이 바로 답할 수 있게 실제 질문과 보기를 써서 다시 부르세요.`;
    }
    if (CHOICE_TYPES.has(q.type) && options.length < 2) {
      return `${at(index)} ${quoteWith(q.label, "은/는")} 고르는 문항인데 보기가 ${options.length}개입니다. options에 실제 보기를 2개 이상 넣으세요.`;
    }
    if (CHOICE_TYPES.has(q.type) && new Set(options).size !== options.length) {
      return `${at(index)} 「${q.label}」의 보기가 겹칩니다. 서로 다른 보기로 고치세요.`;
    }
    if (!quiz) continue;
    if (!GRADABLE_TYPES.has(q.type)) continue;
    if (q.answer === undefined) {
      return `퀴즈의 ${at(index)} 「${q.label}」에 정답이 없습니다. answer에 정답을 넣으세요(자동 채점에 씁니다).`;
    }
    if (q.type === "number" && !Number.isFinite(Number(q.answer))) {
      return `${at(index)} ${quoteWith(q.label, "은/는")} 숫자 문항이라 answer가 수여야 합니다.`;
    }
    if (q.type === "multiSelect") {
      const answers = Array.isArray(q.answer) ? q.answer : [q.answer];
      const outside = answers.filter((one) => !options.includes(String(one)));
      if (outside.length) return `${at(index)} 정답 ${quoteWith(outside.join(", "), "이/가")} 보기에 없습니다. 정답은 보기 글자 그대로 적으세요.`;
    } else if (q.type !== "number") {
      if (Array.isArray(q.answer)) return `${at(index)} ${quoteWith(q.label, "은/는")} 하나만 고르는 문항이라 정답도 하나여야 합니다.`;
      if (!options.includes(String(q.answer))) {
        return `${at(index)} 정답 ${quoteWith(q.answer, "이/가")} 보기에 없습니다. 정답은 보기 글자 그대로 적으세요.`;
      }
    }
  }
  if (quiz && !spec.questions.some((q) => GRADABLE_TYPES.has(q.type))) {
    return "퀴즈인데 자동 채점할 수 있는 문항(radio·select·multiSelect·number)이 없습니다. 고르는 문항으로 만들거나 kind를 general로 바꾸세요.";
  }
  const slots = slotsIssue(spec.slots);
  if (slots) return slots;
  if (spec.openAt && spec.closeAt) {
    const open = parseSeoulDateTime(spec.openAt, "start");
    const close = parseSeoulDateTime(spec.closeAt, "end");
    if (open && close && open >= close) return "시작 시각이 마감 시각보다 앞서야 합니다.";
  }
  return "";
};

const iso = (text, edge, zone) => {
  if (!text) return "";
  const value = parseSeoulDateTime(text, edge, zone);
  return value ? value.toISOString() : "";
};

/** 퀴즈에서 배점을 따로 말하지 않은 채점 문항은 1점으로 둔다(점수가 0이면 채점에서 빠진다). */
const quizPoints = (spec, q) => {
  if (spec.kind !== "quiz" || !GRADABLE_TYPES.has(q.type)) return q.points;
  return q.points && q.points > 0 ? q.points : 1;
};

const EACH = "각";
const PER_ITEM = "문항당";
const PER_PROBLEM = "문제당";
const SCORE_UNIT = "점";
const scoreAhead = (text) => {
  const digits = /^\d{1,3}/.exec(text)?.[0] || "";
  return digits && text[digits.length] === SCORE_UNIT ? Number(digits) : 0;
};
/**
 * 「각 20점」·「문항당 5점」이라 했는데 배점을 하나도 넣지 않은 퀴즈는 그 점수로 채운다. 빠졌다고 되돌리면 문항을 통째로
 * 다시 써야 했다(측정에서 열두 번 되돌아옴, tc-card-explain). 모델이 하나라도 넣었거나 말한 수가 둘 이상이면 그대로 둔다.
 */
export const pointsSaid = (spec, request) => {
  const questions = spec.questions || [];
  if (spec.kind !== "quiz" || questions.some((q) => Number(q.points) > 0)) return spec;
  const said = String(request || "").replace(/\s+/g, "");
  const each = [EACH, PER_ITEM, PER_PROBLEM].flatMap((word) =>
    said.split(word).slice(1).map(scoreAhead).filter((n) => n > 0 && n <= 100)
  );
  if (new Set(each).size !== 1) return spec;
  return { ...spec, questions: questions.map((q) => (GRADABLE_TYPES.has(q.type) ? { ...q, points: each[0] } : q)) };
};

/** 명세 → 활동 저장 API 본문(제목·설명·문항·설정·루브릭). 비공개 초안으로 만든다. */
export const activityBody = (asked, zone) => {
  const spec = withSlotQuestion(asked);
  const draft = normalizeActivityDraft(
    {
      title: spec.title,
      description: spec.description || "",
      fields: spec.questions.map((q) => ({
        label: q.label,
        type: q.type,
        required: q.required === true,
        options: q.options,
        content: q.content,
        ...(quizPoints(spec, q) !== undefined ? { points: quizPoints(spec, q) } : {}),
        ...(spec.kind === "quiz" && q.answer !== undefined
          ? { correctAnswer: q.type === "number" ? Number(q.answer) : q.answer }
          : {}),
      })),
      settings: {
        quizMode: spec.kind === "quiz",
        assessmentMode: spec.kind === "assessment",
        openAt: iso(spec.openAt, "start", zone),
        closeAt: iso(spec.closeAt, "end", zone),
        allowResubmit: spec.allowResubmit === true,
        allowMultipleResponses: spec.allowMultipleResponses === true,
        shareResponses: spec.shareResponses === true,
      },
    },
    { formType: spec.kind || "general" }
  );
  const settings = { ...draft.settings };
  // 빈 날짜는 넣지 않는다(화면도 비운 날짜는 보내지 않는다).
  if (!settings.openAt) delete settings.openAt;
  if (!settings.closeAt) delete settings.closeAt;
  return {
    title: draft.title,
    description: draft.description,
    fields: markSlotField(draft.fields, spec.slots),
    settings,
    rubrics: draft.rubrics,
    isDraft: true,
  };
};

const questionWord = (body) => {
  return `문항 ${countFormQuestions(body.fields)}개`;
};

/** 확인 카드 문구. 무엇이 어디에 어떤 상태로 생기는지와, 사용자가 고칠 만한 설정만 적는다. */
export const activityCardSummary = ({ boardName, spec, body, publish = false, at: zone = undefined }) => {
  const kind = KIND_LABEL[spec.kind || "general"];
  const total = body.fields.reduce((sum, field) => sum + (Number(field.points) || 0), 0);
  const bits = [questionWord(body)];
  if (spec.kind === "quiz") bits.push(`자동 채점 ${total}점`);
  if (spec.kind === "assessment") bits.push(`루브릭 ${body.rubrics.length}개`);
  if (body.settings.openAt) bits.push(`${wallLabel(new Date(body.settings.openAt), zone)}부터`);
  if (body.settings.closeAt) bits.push(`${wallLabel(new Date(body.settings.closeAt), zone)} 마감`);
  const asked = formQuestions(body.fields);
  const first = asked.length ? ` 첫 문항은 「${clipWords(asked[0].label, 60)}」입니다.` : "";
  return publish
    ? `「${boardName}」 보드에 ${kind} ${quoteWith(body.title, "을/를")} 만들고 바로 공개합니다(${bits.join(", ")}).${first} 공개하면 보드 구성원에게 보이고 응답을 받습니다(보드 알림 설정에 따라 알림).`
    : `「${boardName}」 보드에 ${kind} ${quoteWith(body.title, "을/를")} 비공개로 만듭니다(${bits.join(", ")}).${first} 공개 전에는 나만 봅니다.`;
};

const TYPE_LABEL = {
  radio: "객관식",
  select: "객관식",
  multiSelect: "여러 개 고름",
  checkbox: "체크",
  text: "단답",
  textarea: "서술형",
  number: "숫자",
  date: "날짜",
  time: "시간",
  rating: "별점",
  scale: "척도",
  file: "파일",
  link: "링크",
};
const optionText = (option) => (option && typeof option === "object" ? String(option.label ?? option.value ?? "") : String(option ?? ""));
const answerText = (answer) => (Array.isArray(answer) ? answer.map(optionText).join(", ") : optionText(answer));
const CARD_ROWS = 12;

/**
 * 확인 카드의 표(#706): 누르기 전에 문항·보기·정답을 모두 훑어보게 한다. 요약 글은 첫 문항만 보여
 * 퀴즈 정답·설문 구성을 카드에서 확인할 수 없었다(2026-12-16 기준선 activity-parent-survey·activity-reading-quiz).
 * 카드 표는 12줄까지라 넘치는 문항은 마지막 줄에 수만 적는다.
 */
export const activityCardTable = ({ boardName, spec, body, publish = false, at: zone = undefined }) => {
  // 공개·마감은 문항과 따로 한 줄에(#1758: 마감이 저장되는데 카드에 없어 누르기 전에 확인할 수 없었다). 말하지 않은 값은 「지정 안 함」.
  const when = (value) => (value ? wallLabel(new Date(value), zone) : "지정 안 함");
  const { openAt, closeAt } = body.settings;
  // 값의 시스템 글(종류·공개 상태·날짜)은 종류와 값을 옆에 싣는다(다른 언어 화면용). 글자는 그대로다.
  const period = sayAs(
    `${publish ? "바로 공개" : "비공개 초안"} · 시작 ${when(openAt)} · 마감 ${when(closeAt)}`,
    `say.value.period${openAt && closeAt ? "Both" : openAt ? "Open" : closeAt ? "Close" : "None"}`,
    { stateSay: publish ? "say.word.publishNow" : "say.word.privateDraft", ...(openAt ? { at: new Date(openAt).toISOString() } : {}), ...(closeAt ? { to: new Date(closeAt).toISOString() } : {}) }
  );
  const head = [
    { label: "보드", value: boardName },
    sayField("종류", sayWord(`say.word.kind.${spec.kind || "general"}`)),
    { label: "제목", value: body.title },
    sayField("공개·기간", period),
    ...(spec.slots ? [sayField("예약 자리", slotsText(spec.slots))] : []),
  ];
  const asked = questionLines(spec, body);
  const room = CARD_ROWS - head.length;
  const shown = asked.length > room ? asked.slice(0, room - 1) : asked;
  const rows = shown.map((line, index) => saidField(sayField(say("say.label.questionN", { n: index + 1 }), line)));
  const rest = asked.length - shown.length;
  return { fields: [...head, ...rows, ...(rest > 0 ? [sayField("그 밖", say("say.value.moreQuestions", { n: rest }))] : [])] };
};

/** 문항마다 한 줄: [유형·필수] 문항 · 보기 · 정답. 카드 표와 보드를 묻는 답의 초안이 같은 줄을 쓴다. */
const questionLines = (spec, body) => {
  // 필수·선택은 명세에 적힌 것만 표기한다(#1787: 저장은 되는데 만들기 카드에만 없었다). 말하지 않은 문항은 표기 없음.
  // 저장 본문은 빈 문항을 걸러 낼 수 있어 번호가 아닌 라벨로 명세 문항을 찾는다.
  const stated = new Map((withSlotQuestion(spec).questions || []).map((q) => [String(q.label ?? "").trim(), q.required]));
  return formQuestions(body.fields).map((field) => {
    const required = stated.get(String(field.label ?? "").trim());
    const options = Array.isArray(field.options) && field.options.length ? ` · 보기: ${field.options.map(optionText).join(" / ")}` : "";
    const answer = field.correctAnswer !== undefined && field.correctAnswer !== "" ? ` · 정답: ${answerText(field.correctAnswer)}` : "";
    const need = required === true ? "·필수" : required === false ? "·선택" : "";
    const line = `[${TYPE_LABEL[field.type] || field.type}${need}] ${field.label}${options}${answer}`;
    if (!TYPE_LABEL[field.type]) return line;
    // 줄의 종류와 값(다른 언어 화면용): 유형·필수는 낱말 열쇠로, 문항·보기·정답은 사용자 글 그대로.
    return sayAs(line, `say.value.question${options ? "Options" : ""}${answer ? "Answer" : ""}`, {
      typeSay: `say.word.qtype.${field.type}`,
      ...(required === true ? { needSay: "say.word.required" } : required === false ? { needSay: "say.word.optional" } : { need: "" }),
      label: String(field.label ?? ""),
      ...(options ? { options: field.options.map(optionText).join(" / ") } : {}),
      ...(answer ? { answer: answerText(field.correctAnswer) } : {}),
    }).text;
  });
};

const DRAFT_TEXT_MAX = 2400;

/**
 * 보드가 정해지지 않아 카드를 못 낼 때 답에 먼저 보이는 활동 초안(문항·보기·정답).
 * 2026-12-18 luna 강도 6단계: 「나의 보드에 퀴즈 만들어 줘」·「설문 만들어 줘」에 여섯 단계 모두 보드만 되묻고 멈춰,
 * 모델이 이미 써 둔 문항이 버려졌다(내용 통과 0/12). 재료가 있으면 결과물을 먼저 보이고 놓을 곳만 묻는다.
 * 다음 턴은 이 답을 기록으로 보고 같은 문항으로 카드를 낸다.
 */
export const activityDraftText = (spec, body) => {
  const lines = questionLines(spec, body).map((line, index) => `${index + 1}. ${line}`);
  const head = `${KIND_LABEL[spec.kind || "general"]} ${quoteWith(body.title, "을/를")} 이렇게 준비했어요(아직 저장하지 않았어요).`;
  const text = [head, ...lines].join("\n");
  return text.length > DRAFT_TEXT_MAX ? `${text.slice(0, DRAFT_TEXT_MAX - 1)}…` : text;
};
