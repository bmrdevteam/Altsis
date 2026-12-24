/**
 * 이미 있는 활동의 채점 방식 정하기 계획. No DB.
 *
 * 퀴즈(정답으로 자동 채점)와 평가(교사가 점수·루브릭으로 채점)는 활동 편집 화면에서만 켤 수 있었다.
 * 그래서 "채점 도와줘"에 채점할 평가 활동이 없으면 Alter는 화면 위치만 말하거나 지어냈다
 * (2026-12-12 햇살중 실측). 모델은 문항 번호와 정답·배점·루브릭만 적고, 저장할 문항 목록·루브릭 id·
 * 모드 설정은 코드가 만든다. 받은 응답이 이어지게 문항 _id와 루브릭 id(같은 제목)는 그대로 둔다.
 */

import { saidPieces, sayParts } from "../../core/say.js";
import { getFieldRubricIds } from "../../../services/altForms.js";
import { quoteWith } from "../../core/particle.js";
import { clipWords } from "../../core/text.js";
import { TYPE_LABEL, findQuestion } from "./activityEdit.js";
import { isFormQuestion } from "../../../utils/formQuestions.js";

const plain = (value) => (value && typeof value.toObject === "function" ? value.toObject() : { ...value });
const squash = (text) => String(text ?? "").replace(/\s+/g, "").toLowerCase();
const short = (label) => clipWords(label, 30);

/** 정답으로 자동 채점하는 형식(화면의 퀴즈 채점과 같다). */
const QUIZ_TYPES = new Set(["radio", "select", "multiSelect", "number"]);
const CHOICE_TYPES = new Set(["radio", "select", "multiSelect"]);
const GRADED = new Set(["manual_score", "completion", "rubric"]);
export const METHODS = { score: "manual_score", rubric: "rubric", completion: "completion", none: "none" };
const METHOD_LABEL = { manual_score: "직접 점수", completion: "완료 점수", rubric: "루브릭", none: "채점 안 함" };
const MAX_AUTO_LINK = 10;

const newId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `r_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

/** "3번 「문항」" 뒤에 조사를 붙인다(받침은 문항 글로 고른다). */
const at = (index, field, pair = "") => (pair ? `${index + 1}번 ${quoteWith(short(field.label), pair)}` : `${index + 1}번 「${short(field.label)}」`);
/** 문항 줄의 값(다른 언어 화면용): 번호와 문항 글. */
const atOf = (index, field) => ({ no: index + 1, q: short(field.label) });
const answerWord = (answer) => (Array.isArray(answer) ? answer.join(", ") : String(answer));
const rubricMax = (rubric) => Math.max(0, ...(rubric?.levels || []).map((level) => Number(level.points) || 0));

/** 지금 채점 방식: 퀴즈·평가·없음. */
export const gradingMode = (form) =>
  form?.settings?.quizMode ? "quiz" : form?.settings?.assessmentMode ? "assessment" : "none";

const MODE_LABEL = { quiz: "퀴즈(정답으로 자동 채점)", assessment: "평가(교사가 점수·루브릭으로 채점)", none: "채점 없음" };

/** 모델이 고칠 곳을 고를 수 있게 보여 주는 지금 채점 상태(문항마다 형식·정답·배점·방식, 루브릭). */
export const gradingLines = (form) => {
  const mode = gradingMode(form);
  const rubrics = (form?.rubrics || []).map(plain);
  const lines = [`지금: ${MODE_LABEL[mode]}`];
  (form?.fields || []).map(plain).forEach((field, index) => {
    const bits = [`${index + 1}. [${TYPE_LABEL[field.type] || field.type}] ${clipWords(field.label, 60)}`];
    if (Array.isArray(field.options) && field.options.length) bits.push(`보기: ${field.options.join(" / ")}`);
    if (mode === "quiz" && field.correctAnswer !== undefined && field.correctAnswer !== null) {
      bits.push(`정답: ${answerWord(field.correctAnswer)}`);
    }
    if (mode === "quiz" && Number(field.points) > 0) bits.push(`${field.points}점`);
    if (mode === "assessment" && GRADED.has(field.gradingMethod)) {
      const used = getFieldRubricIds(field)
        .map((id) => rubrics.find((one) => String(one.id) === id))
        .filter(Boolean);
      bits.push(
        field.gradingMethod === "rubric"
          ? `루브릭 ${used.map((one) => `「${one.title}」`).join(", ") || "(연결 없음)"}`
          : `${METHOD_LABEL[field.gradingMethod]} ${Number(field.points) || 0}점`
      );
    }
    lines.push(bits.join(" · "));
  });
  if (rubrics.length) {
    lines.push(
      `루브릭: ${rubrics
        .map((one) => `「${one.title}」(${(one.levels || []).map((level) => `${level.label} ${Number(level.points) || 0}점`).join(" / ")})`)
        .join(", ")}`
    );
  }
  return lines;
};

/** 퀴즈 정답이 문항에 맞는가. 틀리면 고칠 말. */
const answerIssue = (field, answer, index) => {
  const options = (field.options || []).map(String);
  if (field.type === "number") {
    return Number.isFinite(Number(answer)) && !Array.isArray(answer)
      ? ""
      : `${at(index, field, "은/는")} 숫자 문항이라 answer가 수여야 합니다.`;
  }
  if (field.type === "multiSelect") {
    const outside = (Array.isArray(answer) ? answer : [answer]).map(String).filter((one) => !options.includes(one));
    return outside.length ? `${at(index, field)}의 정답 ${quoteWith(outside.join(", "), "이/가")} 보기에 없습니다. 보기 글자 그대로 적으세요.` : "";
  }
  if (Array.isArray(answer)) return `${at(index, field, "은/는")} 하나만 고르는 문항이라 정답도 하나여야 합니다.`;
  if (CHOICE_TYPES.has(field.type) && !options.includes(String(answer))) {
    return `${at(index, field)}의 정답 ${quoteWith(String(answer), "이/가")} 보기에 없습니다. 보기: ${options.join(" / ")}`;
  }
  return "";
};

/** 고른 문항(번호·글) → [{ index, change }]. 같은 문항을 두 번 적었으면 오류. */
const pickQuestions = (fields, questions = []) => {
  const picks = [];
  for (const change of questions) {
    const found = findQuestion(fields, change.question);
    if (found.error) return { error: found.error };
    if (fields[found.index].type === "content") return { error: `${at(found.index, fields[found.index], "은/는")} 안내 글이라 채점할 수 없습니다.` };
    if (picks.some((one) => one.index === found.index)) return { error: `${found.index + 1}번 문항을 두 번 적었습니다. 한 번만 적으세요.` };
    picks.push({ index: found.index, change });
  }
  return { picks };
};

/** 루브릭을 더하거나 같은 제목을 바꾼다. 같은 제목이면 id를 두어 이미 매긴 수준이 이어진다. */
const mergeRubrics = (current, given = []) => {
  const rubrics = current.map(plain);
  for (const raw of given) {
    const levels = raw.levels.map((level) => ({
      id: newId(),
      label: level.label,
      description: level.description || "",
      points: level.points,
    }));
    const same = rubrics.findIndex((one) => squash(one.title) === squash(raw.title));
    if (same >= 0) rubrics[same] = { ...rubrics[same], title: raw.title, levels };
    else rubrics.push({ id: newId(), title: raw.title, levels });
  }
  return rubrics;
};

/** 문항에 붙일 루브릭 id. 이름이 없으면 루브릭이 하나일 때만 그것. */
const rubricIdsFor = (rubrics, name, index, field) => {
  if (!rubrics.length) return { error: `${at(index, field, "을/를")} 루브릭으로 채점하려면 rubrics에 루브릭(제목·수준별 점수)을 함께 주세요.` };
  if (!name) {
    if (rubrics.length === 1) return { ids: [String(rubrics[0].id)] };
    return { error: `루브릭이 ${rubrics.length}개입니다(${rubrics.map((one) => `「${one.title}」`).join(", ")}). ${at(index, field)}의 rubric에 제목을 적으세요.` };
  }
  const want = squash(name);
  const hit = rubrics.filter((one) => squash(one.title) === want || squash(one.title).includes(want));
  if (hit.length !== 1) {
    return { error: `${quoteWith(name, "이/가")} 맞는 루브릭이 ${hit.length ? "여럿" : "없음"}입니다. 있는 루브릭: ${rubrics.map((one) => `「${one.title}」`).join(", ") || "없음"}.` };
  }
  return { ids: [String(hit[0].id)] };
};

const quizPlan = ({ form, fields, picks }) => {
  const next = fields.map((field) => {
    const copy = { ...field };
    delete copy.gradingMethod;
    delete copy.rubricIds;
    delete copy.rubricId;
    return copy;
  });
  const lines = [];
  for (const { index, change } of picks) {
    const field = next[index];
    if (!QUIZ_TYPES.has(field.type)) {
      return {
        error: `${at(index, field, "은/는")} [${TYPE_LABEL[field.type] || field.type}] 문항이라 정답으로 자동 채점할 수 없습니다. 이런 문항을 채점하려면 mode를 assessment로 정해 점수나 루브릭으로 교사가 채점하세요.`,
      };
    }
    const answer = change.answer !== undefined ? change.answer : field.correctAnswer;
    if (answer === undefined || answer === null || answer === "") return { error: `${at(index, field)}의 정답이 없습니다. answer에 정답을 넣으세요.` };
    const issue = answerIssue(field, answer, index);
    if (issue) return { error: issue };
    const points = change.points !== undefined ? change.points : Number(field.points) > 0 ? Number(field.points) : 1;
    if (!(points > 0)) return { error: `${at(index, field)}의 배점이 0입니다. 0점이면 채점에서 빠지니 1점 이상으로 적으세요.` };
    next[index] = { ...field, correctAnswer: field.type === "number" ? Number(answer) : answer, points };
    delete next[index].gradingMethod;
    delete next[index].rubricIds;
    delete next[index].rubricId;
    lines.push(sayParts(`${at(index, field)} 정답 ${answerWord(answer)}, ${points}점`, [["say.grading.answer", { ...atOf(index, field), answer: answerWord(answer), points }]]));
  }
  const graded = next
    .map((field, index) => ({ field, index }))
    .filter(({ field }) => QUIZ_TYPES.has(field.type) && field.correctAnswer !== undefined && field.correctAnswer !== null && Number(field.points) > 0);
  if (!graded.length) {
    return { error: "자동 채점할 문항이 없습니다. questions에 고르는 문항·숫자 문항의 정답(answer)과 배점(points)을 담아 다시 부르세요." };
  }
  const gradedIds = new Set(graded.map(({ index }) => index));
  const manual = next.filter((field, index) => isFormQuestion(field) && !gradedIds.has(index)).length;
  return {
    fields: next,
    // 공개 시점이 없으면 화면의 기본값(점수 바로, 정답은 마감 뒤)을 둔다.
    settings: {
      quizMode: true,
      assessmentMode: false,
      quizSettings: form.settings?.quizSettings
        ? plain(form.settings.quizSettings)
        : { scoreReveal: "immediately", answerReveal: "afterDeadline", showWrongMarks: true },
    },
    total: graded.reduce((sum, { field }) => sum + Number(field.points), 0),
    count: graded.length,
    manual,
    lines,
  };
};

const assessmentPlan = ({ form, fields, picks, data }) => {
  const rubrics = mergeRubrics(form.rubrics || [], data.rubrics || []);
  const next = fields.map((field) => ({ ...field }));
  const lines = [];
  let targets = picks;
  // 문항을 적지 않았고 아직 채점 문항이 없으면, 루브릭이 하나일 때 답을 쓰는 문항 모두에 그 루브릭을 단다.
  if (!targets.length && !next.some((field) => GRADED.has(field.gradingMethod))) {
    if (rubrics.length !== 1) {
      return { error: "어느 문항을 어떻게 채점할지 questions에 담아 다시 부르세요(method: score 점수, rubric 루브릭, completion 냈으면 만점)." };
    }
    targets = next
      .map((field, index) => ({ field, index }))
      .filter(({ field }) => isFormQuestion(field))
      .slice(0, MAX_AUTO_LINK)
      .map(({ index }) => ({ index, change: { method: "rubric" } }));
  }
  for (const { index, change } of targets) {
    const field = next[index];
    const method =
      METHODS[change.method] ||
      (change.rubric ? "rubric" : change.points !== undefined ? "manual_score" : rubrics.length ? "rubric" : "");
    if (!method) return { error: `${at(index, field, "을/를")} 어떻게 채점할지 method(score·rubric·completion)를 적으세요.` };
    const copy = { ...field, gradingMethod: method };
    delete copy.rubricId;
    if (method === "rubric") {
      const linked = rubricIdsFor(rubrics, change.rubric, index, field);
      if (linked.error) return { error: linked.error };
      copy.rubricIds = linked.ids;
      const used = rubrics.find((one) => String(one.id) === linked.ids[0]);
      lines.push(sayParts(`${at(index, field)} 루브릭 「${used.title}」(최고 ${rubricMax(used)}점)`, [["say.grading.rubric", { ...atOf(index, field), rubric: used.title, max: rubricMax(used) }]]));
    } else {
      delete copy.rubricIds;
      if (method === "none") {
        lines.push(sayParts(`${at(index, field)} 채점 안 함`, [["say.grading.none", atOf(index, field)]]));
      } else {
        const points = change.points !== undefined ? change.points : Number(field.points) > 0 ? Number(field.points) : method === "completion" ? 1 : 0;
        if (!(points > 0)) return { error: `${at(index, field)}의 만점(points)을 적으세요.` };
        copy.points = points;
        lines.push(sayParts(`${at(index, field)} ${METHOD_LABEL[method]} ${points}점`, [[method === "completion" ? "say.grading.completion" : "say.grading.manual", { ...atOf(index, field), points }]]));
      }
    }
    next[index] = copy;
  }
  const graded = next.filter((field) => GRADED.has(field.gradingMethod));
  if (!graded.length) return { error: "채점하는 문항이 하나도 없습니다. questions에 채점할 문항과 방식을 담으세요." };
  const unscored = rubrics.find((one) => (one.levels || []).length < 2 || rubricMax(one) <= 0);
  if (unscored && graded.some((field) => getFieldRubricIds(field).includes(String(unscored.id)))) {
    return { error: `루브릭 「${unscored.title}」에 점수 있는 수준이 2개 이상 있어야 합니다. levels에 수준 이름과 점수를 적으세요.` };
  }
  const total = graded.reduce((sum, field) => {
    if (field.gradingMethod !== "rubric") return sum + (Number(field.points) || 0);
    return sum + getFieldRubricIds(field).reduce((one, id) => one + rubricMax(rubrics.find((r) => String(r.id) === id)), 0);
  }, 0);
  const settings = {
    quizMode: false,
    assessmentMode: true,
    assessmentSettings: plain(form.settings?.assessmentSettings || {}).finalEvaluation
      ? plain(form.settings.assessmentSettings)
      : { revealOn: "finalized", finalEvaluation: { mode: "both" } },
  };
  return { fields: next, rubrics, settings, total, count: graded.length, lines, rubricsChanged: Boolean(data.rubrics?.length) };
};

/**
 * @param {{ form: object, data: { mode?: string, questions?: object[], rubrics?: object[] } }} input
 * @returns {{ error?: string, mode?: string, fields?: object[], rubrics?: object[], settings?: object, total?: number, count?: number, lines?: string[] }}
 */
export const planGrading = ({ form, data }) => {
  const fields = (form.fields || []).map(plain);
  const mode = data.mode || gradingMode(form);
  if (!data.mode && mode === "none") {
    return { error: "이 활동은 지금 채점이 없습니다. mode를 quiz(정답으로 자동 채점) 또는 assessment(교사가 점수·루브릭으로 채점)로 적어 다시 부르세요." };
  }
  if (mode === "none") {
    if (data.questions?.length || data.rubrics?.length) {
      return { error: "mode none은 채점을 끄는 것입니다. 문항별 채점을 정하려면 mode를 quiz 또는 assessment로 적으세요." };
    }
    return { mode, settings: { quizMode: false, assessmentMode: false }, lines: [] };
  }
  if (mode === "quiz" && data.rubrics?.length) {
    return { error: "루브릭은 평가(mode assessment)에서 씁니다. 퀴즈는 문항마다 정답(answer)과 배점(points)만 적으세요." };
  }
  const picked = pickQuestions(fields, data.questions || []);
  if (picked.error) return { error: picked.error };
  const plan = mode === "quiz" ? quizPlan({ form, fields, picks: picked.picks }) : assessmentPlan({ form, fields, picks: picked.picks, data });
  return plan.error ? plan : { mode, ...plan };
};

/** 확인 카드 문구: 어느 활동이 어떤 채점이 되는지, 이미 받은 응답은 어떻게 되는지. */
export const gradingSummary = ({ boardName, form, plan, responses = 0 }) => {
  const where = `「${boardName}」 보드의 ${quoteWith(form.title, "을/를")}`;
  const at = { board: boardName, title: form.title };
  if (plan.mode === "none") {
    return sayParts(`${where} 채점 없는 활동으로 바꿉니다(퀴즈·평가 모드 끔). 이미 매긴 점수는 활동에서 보이지 않게 됩니다.`, [["say.summary.gradingNone", at]]);
  }
  const quiz = plan.mode === "quiz";
  const head = quiz
    ? `${where} 퀴즈로 정합니다: 정답으로 자동 채점하는 문항 ${plan.count}개, 총 ${plan.total}점.`
    : `${where} 평가 활동으로 정합니다: 교사가 채점하는 문항 ${plan.count}개, 만점 ${plan.total}점.`;
  const shown = plan.lines.slice(0, 8);
  const more = plan.lines.length > shown.length ? `\n그 밖에 ${plan.lines.length - shown.length}개 문항` : "";
  // said: 다른 언어 화면용 조각(core/say.js sayParts). 문항별 줄의 종류는 줄을 만들 때 기억해 둔 것이다(saidPieces).
  const said = [[quiz ? "say.summary.gradingQuiz" : "say.summary.gradingAssessment", { ...at, n: plan.count, total: plan.total }], ...shown.flatMap(saidPieces), more ? ["say.grading.more", { n: plan.lines.length - shown.length }] : ""];
  const tail = [];
  const note = (text, piece) => (tail.push(text), said.push(piece));
  if (quiz && plan.manual) note(`나머지 ${plan.manual}개 문항은 자동 채점에서 빠집니다.`, ["say.note.gradingManualLeft", { n: plan.manual }]);
  if (plan.mode === "assessment") note("채점은 평가를 확정해야 학생에게 보입니다.", ["say.note.gradingConfirmNeeded"]);
  if (responses > 0) {
    note(
      quiz ? `이미 받은 응답 ${responses}개는 자동 채점되지 않고, 이제부터 내는 응답부터 점수가 매겨집니다.` : `이미 받은 응답 ${responses}개도 채점할 수 있습니다.`,
      [quiz ? "say.note.gradingExistingQuiz" : "say.note.gradingExistingAssessment", { n: responses }]
    );
  }
  return sayParts([head, shown.join("\n") + more, tail.join(" ")].filter(Boolean).join("\n"), said);
};
