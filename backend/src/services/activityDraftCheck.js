/**
 * 활동 초안 점검. 모델이 만든 활동 양식을 받아 바로 쓰기 어려운 곳을 찾고, 한 번 고쳐 쓰게 할 요청 문장을 만든다.
 *
 * 왜 코드로 보나: 저가 모델은 "문항이 겹치지 않게" 같은 규칙을 프롬프트로 받아도 끝에 '전반 만족' 문항을 한 번 더
 * 붙인다(2026-12-11 실측: 학부모 만족도 설문 7문항 중 1번과 6번이 같은 질문). 생성 뒤에 겹침과 척도 섞임을
 * 세고, 문제가 있을 때만 한 번 고쳐 쓰게 한다. 고친 결과는 문제가 줄었을 때만 받는다(aiSkills.js).
 *
 * 퀴즈는 고르는 문항마다 정답과 배점이 있어야 자동 채점된다(services/quizGrade.js). 「정답 표시」라고 부탁한 퀴즈 5문항이
 * 정답 없이 나왔다(2026-12-26 스킬 측정). 정답은 고쳐 쓰게 하고, 배점은 에이전트의 create_activity처럼 1점으로 둔다.
 */
import { QUIZ_GRADABLE_TYPES } from "./quizGrade.js";


const ANSWER_TYPES = new Set(["text", "textarea", "number", "select", "multiSelect", "radio", "date", "file"]);
const CHOICE_TYPES = new Set(["select", "radio"]);

const normalize = (text) =>
  String(text || "")
    .toLowerCase()
    .replace(/[^가-힣a-z0-9]/g, "");

const bigrams = (text) => {
  const t = normalize(text);
  const grams = new Set();
  for (let i = 0; i < t.length - 1; i += 1) grams.add(t.slice(i, i + 2));
  return grams;
};

/** 두 문항 글의 겹침(0~1). 글자 두 개씩 묶어 세는 Dice 계수. */
export const labelOverlap = (a, b) => {
  const A = bigrams(a);
  const B = bigrams(b);
  if (!A.size || !B.size) return 0;
  let shared = 0;
  for (const g of A) if (B.has(g)) shared += 1;
  return (2 * shared) / (A.size + B.size);
};

// 문항 전체를 묻는 말. 이런 문항이 둘이면 같은 것을 두 번 묻는 것이다.
const OVERALL_RE = /(전반|전체적|종합적|총체적|대체로\s*만족)/;

const answerFields = (draft) =>
  (Array.isArray(draft?.fields) ? draft.fields : []).filter(
    (f) => ANSWER_TYPES.has(String(f?.type || "")) && f?.permission !== "owner"
  );

/**
 * 같은 것을 묻는 것으로 보이는 문항 쌍. 겹침이 크거나, 둘 다 '전반' 문항이면 겹침으로 본다.
 * @returns {{ a: string, b: string }[]}
 */
export const duplicateQuestions = (draft) => {
  const fields = answerFields(draft);
  const pairs = [];
  for (let i = 0; i < fields.length; i += 1) {
    for (let j = i + 1; j < fields.length; j += 1) {
      const a = String(fields[i].label || "");
      const b = String(fields[j].label || "");
      if (!a || !b) continue;
      const bothOverall = OVERALL_RE.test(a) && OVERALL_RE.test(b);
      if (bothOverall || labelOverlap(a, b) >= 0.6) pairs.push({ a, b });
    }
  }
  return pairs;
};

/**
 * 척도형 보기(3개 이상인 단일 선택)가 문항마다 다르면 응답을 모아 비교할 수 없다.
 * @returns {string[][]} 서로 다른 보기 묶음들(2개 이상일 때만 문제)
 */
export const mixedScales = (draft) => {
  const sets = new Map();
  for (const f of answerFields(draft)) {
    if (!CHOICE_TYPES.has(String(f.type))) continue;
    const options = Array.isArray(f.options) ? f.options.map((o) => String(o).trim()) : [];
    if (options.length < 3) continue;
    const key = options.join("|");
    if (!sets.has(key)) sets.set(key, options);
  }
  return sets.size > 1 ? [...sets.values()] : [];
};

const OPTION_TYPES = new Set(["select", "radio", "multiSelect"]);
const quizFields = (draft) => (draft?.settings?.quizMode ? answerFields(draft).filter((f) => QUIZ_GRADABLE_TYPES.includes(f.type)) : []);
const answersOf = (field) => (Array.isArray(field.correctAnswer) ? field.correctAnswer : [field.correctAnswer]).map((one) => String(one ?? "").trim()).filter(Boolean);

/** 정답이 없거나 보기에 없는 정답을 적은 퀴즈 문항의 이름. */
export const quizWithoutAnswer = (draft) =>
  quizFields(draft)
    .filter((f) => OPTION_TYPES.has(f.type) && (!answersOf(f).length || answersOf(f).some((one) => !(f.options || []).map(String).includes(one))))
    .map((f) => String(f.label || ""));

/** 정답은 있는데 배점을 말하지 않은 문항은 1점. 배점이 없으면 자동 채점되지 않는다. */
export const withQuizPoints = (draft) => {
  const unscored = new Set(quizFields(draft).filter((f) => f.points === undefined && answersOf(f).length));
  return unscored.size ? { ...draft, fields: draft.fields.map((f) => (unscored.has(f) ? { ...f, points: 1 } : f)) } : draft;
};

/** 답 끝에 붙일 말. 정답이 다 있으면 "". */
export const quizAnswerNote = (draft) => {
  const left = quizWithoutAnswer(draft);
  return left.length ? `정답을 정하지 못한 문항이 있으니 편집 화면에서 골라 주세요: ${left.map((label) => `「${label}」`).join(", ")}` : "";
};

/**
 * 문항마다 잡을 실수를 문항보다 먼저 정하게 한다. 견본이 있어도 「자주 틀리는 걸 짚어 주는 퀴즈」에 뜻과 기본 계산만 물었다(2026-12-30 측정).
 * 저장되는 칸이 아니라 초안을 쓸 때만 쓰고, 선생님에게는 답에서 보인다(quizChecksNote).
 */
export const QUIZ_CHECKS_RULE = `
- 퀴즈 문항마다 label보다 먼저 "checks"를 쓰세요: 이 내용을 배운 학생이 실제로 하는 실수와, 그 실수를 하면 고르거나 쓰게 되는 답. 그다음 그 실수가 드러나는 문항과 보기를 만드세요. checks는 교사만 봅니다.
- 문항마다 잡는 실수가 서로 달라야 합니다. 낱말의 뜻이나 이름만 묻는 문항은 절반을 넘기지 말고, 나머지는 새 상황에 적용하거나 까닭을 가리게 하세요. 정답과 checks의 계산은 직접 풀어 확인하세요.
- 일반 규칙으로 정답을 정할 때는 문항에 나온 바로 그 대상에서도 성립하는지 따져 보세요. 배울 때 예외로 다루는 대상이면 규칙대로인 다른 대상으로 바꾸거나, 예외인 사실을 정답으로 삼으세요.`;

/** 답에 붙일 「문항마다 살피는 것」. 두 문항보다 적으면 "". */
export const quizChecksNote = (parsed) => {
  const asked = (Array.isArray(parsed?.fields) ? parsed.fields : []).filter((f) => QUIZ_GRADABLE_TYPES.includes(f?.type));
  const lines = asked.map((f, at) => [at + 1, String(f.checks || "").replace(/\s+/g, " ").trim().slice(0, 160)]).filter(([, text]) => text);
  return lines.length > 1 ? `\n문항마다 살피는 것\n${lines.map(([n, text]) => `- ${n}번: ${text}`).join("\n")}` : "";
};

/** 설문의 겹침·척도와 퀴즈의 빠진 정답. 다른 활동 형태는 빈 목록. */
export const activityDraftProblems = (draft, formType) => {
  const unanswered = quizWithoutAnswer(draft).map((label) => ({ kind: "answer", text: `「${label}」 문항에 correctAnswer가 없거나 보기와 다릅니다.` }));
  if (unanswered.length) return unanswered;
  if (String(formType || "") !== "survey") return [];
  const problems = [];
  for (const pair of duplicateQuestions(draft)) {
    problems.push({ kind: "duplicate", text: `「${pair.a}」와 「${pair.b}」가 같은 것을 묻는 것 같습니다.` });
  }
  const scales = mixedScales(draft);
  if (scales.length) {
    problems.push({
      kind: "scale",
      text: `척도 보기가 문항마다 다릅니다(${scales.map((s) => s.join("/")).join(" · ")}).`,
    });
  }
  return problems;
};

/** 고쳐 쓰기 요청. 문제가 없으면 빈 문자열. */
export const activityRepairRequest = (draft, formType) => {
  const problems = activityDraftProblems(draft, formType);
  if (!problems.length) return "";
  if (problems[0].kind === "answer") {
    return [
      "만든 퀴즈를 다시 보세요. 아래가 걸립니다.",
      ...problems.map((p) => `- ${p.text}`),
      "고르는 문항마다 correctAnswer에 맞는 보기 글을 options에 쓴 그대로 적으세요(multiSelect는 배열). 문항과 보기는 바꾸지 마세요.",
      "고친 활동 전체를 같은 출력 형식(<<<JSON>>> … <<<END>>>)으로 다시 출력하세요.",
    ].join("\n");
  }
  return [
    "만든 설문을 다시 보세요. 아래가 걸립니다.",
    ...problems.slice(0, 8).map((p) => `- ${p.text}`),
    "같은 것을 묻는 문항은 하나만 남기고, 빈 자리는 아직 묻지 않은 다른 영역 문항으로 바꾸세요. 실제로 다른 것을 묻는 문항이면 그대로 두세요.",
    "척도형 문항은 모두 같은 보기를 쓰세요.",
    "고친 활동 전체를 같은 출력 형식(<<<JSON>>> … <<<END>>>)으로 다시 출력하세요.",
  ].join("\n");
};
