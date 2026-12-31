/**
 * 평가 모드 활동의 응답 채점: 문항별 점수·루브릭 수준·코멘트를 확인 카드로 저장한다. 확정은 하지 않는다.
 *
 * 채점은 채점 화면을 열어야만 할 수 있었고, 화면 밖에서 "채점해 줘"는 화면 위치 안내로 끝났다
 * (2026-12-12 네 기둥 평가: review.assess 닿지 않음). 이 도구는 grades 없이 부르면 채점 기준과
 * 학생 답을 읽어 주고(read), grades를 주면 카드를 만든다. 저장은 화면과 같은 updateAssessment를
 * 같은 사용자로 불러 권한(기록 전체를 보는 교사)과 범위 처리가 화면과 같다.
 * 확정된 평가는 고르지 않는다: 화면 패치는 확정을 풀어 버리므로 확정 해제는 교사가 화면에서 한다.
 */

import { givesAnswers } from "../../routing/rules/givenNotes.js";
import { GRADE_HERE } from "../lib/givenAskGuard.js";
import { saidPieces, sayParts } from "../../core/say.js";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";
import {
  buildPatches,
  criteriaLines,
  directiveAnswers,
  directiveCardNote,
  directiveReadNote,
  gradableFields,
  gradeCard,
  gradeSaved,
  isFinalized,
  sheetLines,
} from "../lib/gradeSheet.js";
import { loadReadablePairs, pickReadableForm } from "../lib/readableForm.js";
import { evaluationNamesIn } from "../lib/schoolVocabulary.js";

const GRADE_MAX = 60;
const idText = (value) => String(value?._id ?? value ?? "");

const grade = z
  .object({
    student: z.string().trim().min(1).max(40).describe("학생 이름"),
    response: z.string().trim().max(30).optional(), // 한 학생 응답이 여럿이면 읽기 결과의 응답 번호(r…). 설명은 읽기 결과가 한다(턴 크기)
    question: z
      .union([z.number().int().min(1).max(200), z.string().trim().min(1).max(80)])
      .optional()
      .describe("문항 번호. 비우면 comment가 종합 코멘트"),
    score: z.number().min(0).max(1000).optional().describe("점수 문항의 점수"),
    level: z.string().trim().max(60).optional().describe("루브릭 문항의 수준 이름(루브릭이 여럿이면 '루브릭:수준')"),
    comment: z.string().trim().max(1000).optional(),
  })
  .strict();

const input = z
  .object({
    activity: z.string().trim().max(120).optional().describe("평가 활동 이름. 비우면 지금 화면의 활동"),
    students: z.array(z.string().trim().min(1).max(40)).max(30).optional().describe("읽을 때: 답을 볼 학생(비우면 채점이 남은 학생)"),
    grades: z.array(grade).max(GRADE_MAX).optional().describe("저장할 채점. 비우면 기준과 학생 답을 읽음"),
  })
  .strict();

const loadRows = async (ctx, form) => {
  const find = ctx.deps?.findSheetRows || (await import("../../../controllers/altSheetRows.js")).find;
  const body = await callController(find, {
    user: ctx.user,
    query: { form: idText(form) },
    label: "응답 불러오기",
    forbidden: "이 활동의 응답을 볼 권한이 없습니다.",
  });
  return (Array.isArray(body.rows) ? body.rows : []).filter((row) => !row.isDraft);
};

/**
 * 채점할 활동을 고른다. 이름도 화면 활동도 없으면 내가 볼 수 있는 평가 활동을 직접 찾는다.
 * "학생 답 보여 줘"에 활동 이름이 없으면 되묻기만 했고, 모델은 답이 어디 있는지 지어냈다(2026-12-12 햇살중 실측).
 */
const NO_GRADABLE =
  "내가 응답을 볼 수 있는 보드에 채점 방식(점수·루브릭)을 정한 평가 모드 활동이 없습니다. 보드에는 채점할 학생 답이 없습니다. 학생 답을 받아 채점하려면 있는 활동을 set_grading(mode assessment)으로 평가 활동으로 바꾸거나 create_activity(kind assessment)로 새로 만들 수 있습니다. 사용자에게 어느 쪽인지 제안하고, 화면 위치는 지어내지 마세요.";

// 채점할 평가 활동이 없을 때 사용자의 목표(채점)로 가는 다음 할 일. 실행 고리가 답에 제안이 빠지면 한 번 되돌린다.
const SETUP_OFFER = {
  tool: "set_grading",
  text: "있는 활동을 점수·루브릭으로 채점하는 평가 활동으로 바꾸거나(set_grading), 평가 활동을 새로 만들 수 있습니다(create_activity).",
};

// 2026-12-26 teacher 측정 tc-test-pair: 이 대화에서 만든 평가지의 정답표·채점 주의사항을 써 달라는데 채점할 활동을 되물었다.
const NOT_GRADING =
  " 사용자가 학생 응답의 채점이 아니라 이 대화에서 만든 평가지의 정답표·배점표·채점 기준·채점 주의사항 같은 글을 부탁했으면 활동을 찾거나 되묻지 말고 앞 문서의 내용으로 그 글을 바로 쓰세요.";
// 「다시 쓰라」는 명령으로만 적으니 모델이 따르지 않을 안내로 보고, 아직 쓰지 않은 비교표를 「앞서 드렸다」고 답했다(2026-12-26 8차). 사실부터 적는다.
const priorDocFirst = (title) =>
  `채점할 응답을 읽지 않았습니다. 사용자는 활동 이름을 말하지 않았고, 이 대화에는 만든 문서(「${title}」)가 있습니다. 정답표·배점 비교표·채점 기준·채점 주의사항은 학생 응답 없이 앞 문서들의 문항·정답·배점만으로 쓸 수 있고, 사용자에게 아직 준 적이 없는 새 글입니다. 그 글을 부탁한 것이면 앞 문서들을 읽어 write_document로 써서 이번 답에 냅니다. 학생들이 보드 활동에 낸 응답을 채점하는 일이면 grade_responses를 한 번 더 부릅니다.`;
const gradableList = (gradable) =>
  gradable.slice(0, 6).map((pair) => `「${pair.board?.name || "보드"}/${pair.form?.title}」`).join(", ");

const pickAssessment = async (ctx, activity) => {
  const named = String(activity || "").trim() || idText(ctx.pageContext?.formId);
  if (named) {
    const picked = await pickReadableForm(ctx, activity);
    if (picked.code !== "NOT_FOUND") return picked;
    // 이름으로 못 찾으면 되묻기 전에 실제로 있는 평가 활동을 알려 준다.
    // "수행평가"처럼 수업 평가 이름을 활동으로 넘기면 모델이 없는 이름을 계속 되물었다(2026-12-12 햇살중 실측).
    const gradable = picked.visible.filter((pair) => pair.form?.settings?.assessmentMode && gradableFields(pair.form).length);
    const lead = `${picked.error} 학교 평가 항목(수업 평가) 이름이면 get_course_evaluations로 봅니다.`;
    if (!gradable.length) return { error: `${lead} ${NO_GRADABLE} 없는 활동 이름을 사용자에게 되묻지 마세요.`, offer: SETUP_OFFER };
    return { error: `${lead} 채점할 수 있는 평가 활동은 ${gradable.length}개입니다: ${gradableList(gradable)}. 이 중 하나인지 사용자에게 확인하세요.` };
  }
  const { visible } = await loadReadablePairs(ctx);
  const gradable = visible.filter((pair) => pair.form?.settings?.assessmentMode && gradableFields(pair.form).length);
  if (gradable.length === 1) return { pair: gradable[0] };
  if (!gradable.length) return { error: `${NO_GRADABLE}${NOT_GRADING}`, offer: SETUP_OFFER };
  // 「수행평가 채점 도와줘」처럼 학교 수업 평가 항목을 말했으면 보드 활동 목록은 답이 아니다. 이 목록에서 고르라고 되물어
  // 수업 평가 현황(빈 학생)을 놓쳤다(2026-12-12 재측정 eval-grade-help).
  const terms = evaluationNamesIn(ctx.userMessage ?? ctx.message ?? "", ctx.season);
  if (terms.length) {
    return {
      error: `사용자가 말한 ${terms.map((name) => `「${name}」`).join("·")}는 이 학교 수업 평가 항목입니다. 보드 평가 활동을 고르라고 되묻지 말고, get_course_evaluations로 수업 평가 입력 현황(입력된 수·빈 학생)을 보고 답하세요. 보드에서 학생 답을 채점할 수 있는 평가 활동 ${gradable.length}개(${gradableList(gradable)})는 답 끝에 다음에 할 수 있는 일로 한 줄만 알리세요.`,
    };
  }
  return { error: `채점할 수 있는 평가 활동이 ${gradable.length}개입니다: ${gradableList(gradable)}. activity에 활동 이름을 넣어 다시 부르세요.${NOT_GRADING}` };
};

/** 활동·문항·응답을 고른다. */
const loadSheet = async (ctx, activity) => {
  const chosen = await pickAssessment(ctx, activity);
  if (chosen.error) return { error: chosen.error, ...(chosen.offer ? { offer: chosen.offer } : {}) };
  if (chosen.none) return { error: chosen.none };
  const { form, board } = chosen.pair;
  const where = `「${board?.name || "보드"}」 보드의 「${form.title}」`;
  if (!form.settings?.assessmentMode) {
    return {
      error: `${where} 활동은 평가 모드가 아니라 문항별 채점이 없습니다. 퀴즈 점수는 read_form_responses로 봅니다. 이 활동을 교사가 채점하게 하려면 set_grading(mode assessment)으로 바꿀 수 있습니다.`,
      offer: { tool: "set_grading", text: `${where} 활동을 교사가 점수·루브릭으로 채점하는 평가 활동으로 바꿀 수 있습니다(set_grading).` },
    };
  }
  const fields = gradableFields(form);
  if (!fields.length) {
    return {
      error: `${where}에 채점 방식(점수·루브릭)이 정해진 문항이 없습니다. set_grading으로 문항 채점 방식(점수·루브릭)을 먼저 정해야 합니다.`,
      offer: { tool: "set_grading", text: `${where} 문항의 채점 방식(점수·루브릭)을 정할 수 있습니다(set_grading).` },
    };
  }
  const rows = await loadRows(ctx, form);
  if (!rows.length) return { error: `${where}에 아직 제출된 응답이 없습니다.` };
  return { form, board, where, fields, rows, note: chosen.note || "" };
};

const bare = (name) => String(name || "").replace(/\[[^\]]*\]/g, "").replace(/\s+/g, "");
const READ_MAX = 15; // 읽기 하나에 보이는 학생 수(lib/gradeSheet.js sheetLines)

/**
 * 채점해 달라는 말의 활동과 학생을 코드가 고르고 기준과 답까지 읽는다. 채점 스킬(runners/chat/gradeDelegate.js)이 모델을 부르기 전에 쓴다.
 * 활동은 앞 카드의 것, 말에 든 이름, 연 화면, 하나뿐인 평가 활동 차례로 본다. 어느 것인지 모르면 null(에이전트가 묻는다).
 * @param {{ message: string, heard?: string, activity?: string, again?: boolean, guess?: boolean }} said again: 이미 채점한 학생도 다시 본다. guess: 이름이 없어도 하나뿐인 평가 활동이면 고른다
 * @returns {Promise<{ activity: string, sheet: string, rest: string[] } | null>}
 */
export const gradeTargets = async (ctx, { message, heard = "", activity = "", again = false, guess = true }) => {
  const { visible = [] } = await loadReadablePairs(ctx);
  const gradable = visible.filter((pair) => pair.form?.settings?.assessmentMode && gradableFields(pair.form).length);
  const named = (text) => gradable.filter((pair) => bare(pair.form.title).length >= 2 && bare(text).includes(bare(pair.form.title)));
  const byId = (id) => gradable.filter((pair) => id && idText(pair.form) === id);
  const pick = [byId(activity), named(message), byId(idText(ctx.pageContext?.formId)), named(heard), guess ? gradable : []].find((some) => some.length === 1);
  if (!pick || (named(message).length > 1 && !byId(activity).length)) return null;
  const sheet = await loadSheet(ctx, idText(pick[0].form));
  if (sheet.error) return null;
  const { form, where, fields, rows } = sheet;
  const called = rows.filter((row) => bare(row._respondentName).length >= 2 && bare(message).includes(bare(row._respondentName)));
  const open = rows.filter((row) => !isFinalized(row));
  const students = (called.length ? called : again ? open : []).map((row) => row._respondentName);
  const read = sheetLines({ fields, rows, students, cap: READ_MAX });
  if (!read.lines.length) return null;
  const warn = directiveReadNote(directiveAnswers({ fields, rows: read.rows }));
  return {
    activity: idText(form),
    sheet: [`${where} 채점 기준(제출 ${rows.length}명):`, ...criteriaLines(fields), "학생의 답:", ...read.lines, warn].filter(Boolean).join("\n"),
    rest: read.rest,
  };
};

const plan = async (ctx, data) => {
  const sheet = await loadSheet(ctx, data.activity);
  if (sheet.error) return { error: sheet.error, ...(sheet.offer ? { offer: sheet.offer } : {}) };
  const { form, where, fields, rows, note } = sheet;
  if (!data.grades?.length) {
    const read = sheetLines({ fields, rows, students: data.students || [] });
    const who = data.students?.length ? "고른 학생" : "채점이 남은 학생";
    const more = read.total > read.shown ? ` 앞 ${read.shown}명만 보입니다. 나머지(${read.rest.join(", ")})는 students에 이름을 넣어 다시 읽고, 읽은 학생만 채점하세요.` : "";
    return {
      read: true,
      summary: [
        ...(note ? [note] : []),
        `${where} 채점 기준(제출 ${rows.length}명):`,
        ...criteriaLines(fields),
        read.lines.length ? `${who} ${read.total}명의 답:${more}` : `${data.students?.length ? "고른 학생 중 채점할 학생이" : "채점이 남은 학생이"} 없습니다(모두 채점했거나 확정됨).`,
        ...read.lines,
        ...[directiveReadNote(directiveAnswers({ fields, rows: read.rows }))].filter(Boolean),
        "채점하려면 grades에 학생·문항 번호·점수(루브릭이면 수준)·코멘트를 넣어 다시 부르세요. 같은 학생의 응답이 여럿이면 사용자가 말한 응답의 번호를 response에 넣습니다. 확정은 교사가 화면에서 합니다.",
        "코멘트·종합 코멘트는 확정하면 학생이 그대로 봅니다: 학생에게 하는 말만 쓰고(확정해 달라는 말·요청 대상 설명 같은 교사에게 할 말은 대화 답에), 활동 문항과 같은 언어로 씁니다. 학생이 쓴 말을 짚어 왜 그 점수인지, 그리고 다음에 할 일 하나를 한 문장씩 쓰고 「보완이 필요합니다」처럼 어디인지 모를 말은 쓰지 않습니다. 점수가 애매했던 곳은 대화 답에서 선생님께 알리세요.",
      ].join("\n"),
    };
  }
  const built = buildPatches({ fields, rows, grades: data.grades });
  if (built.error) return { error: built.error };
  const lines = built.patches.map((patch) => `- ${patch.name}: ${patch.lines.join(" · ")}`);
  const people = new Set(built.patches.map((patch) => patch.person)).size; // 한 사람의 응답 둘을 「2명」으로 세지 않는다(#2753)
  const warn = directiveCardNote(directiveAnswers({ fields, rows: built.patches.map((patch) => patch.row) }));
  return {
    // 글자는 전과 같다. 틀 문장·경고·학생별 줄에 종류를 붙인다(줄의 종류는 lib/gradeSheet.js가 줄을 만들 때 기억해 둔다 — core/say.js sayParts·saidPieces).
    summary: sayParts(`${warn ? `${warn}\n` : ""}${where} 응답 ${people}명을 채점합니다(초안, 확정은 하지 않음):\n${lines.join("\n")}`, [...(warn ? saidPieces(warn) : []), ["say.summary.gradeDraft", { board: sheet.board?.name || "보드", title: form.title, n: people }], ...built.patches.flatMap((patch) => [["say.grade.student", { name: patch.name }], ...patch.lines.flatMap(saidPieces)])]),
    input: { ...data, activity: idText(form), students: undefined },
    patches: built.patches,
    card: gradeCard(built.patches, fields),
  };
};

const controllers = async (ctx) => ctx.deps?.sheetRowControllers || (await import("../../../controllers/altSheetRows.js"));

export default defineTool({
  name: "grade_responses", mcp: "off", studentData: true,
  label: "채점 저장",
  activity: "채점하는 중",
  description:
    "평가 활동 응답 채점. grades 없으면 기준과 학생 답을 읽고, grades를 주면 점수·수준·코멘트를 확인 카드로 저장합니다(확정은 교사).",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "boards",
  untrustedOutput: true,
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    costTier: "low",
  },
  promptHints: ["채점 화면 밖 채점은 grade_responses(먼저 grades 없이 읽고 채점)."],
  include: (deps = {}) => wantsBoardWork(deps, "form"),
  async propose(ctx, data) {
    // 채점할 글을 이번 말에 붙여 주었으면 학교 활동을 찾지 않고 답에서 채점한다(2026-12-26 teacher 측정 tc-grade-essays).
    if (ctx.turnFacts && !ctx.turnFacts.gradeHere && givesAnswers(ctx.userMessage ?? ctx.message ?? "")) {
      ctx.turnFacts.gradeHere = true;
      return { error: "INVALID_INPUT", summary: GRADE_HERE };
    }
    // 이 대화에 만든 문서가 있고 활동을 말하지 않았으면 그 문서의 채점 글(정답표·주의사항)을 부탁한 것일 수 있다. 활동 목록을 주면
    // 그 목록에서 고르라고 되물어(2026-12-26 tc-test-pair 두 번), 목록 없이 앞 문서부터 가리킨다. 학생 응답 채점이면 다시 부른다.
    if (ctx.priorDoc?.title && ctx.turnFacts && !ctx.turnFacts.gradePriorAsked && !data.activity && !data.grades?.length && !ctx.pageContext?.formId) {
      ctx.turnFacts.gradePriorAsked = true;
      const note = priorDocFirst(ctx.priorDoc.title);
      return { error: "INVALID_INPUT", summary: note, redo: true, redoWith: "write_document" };
    }
    const result = await plan(ctx, data);
    if (result.read) return { read: true, summary: result.summary };
    if (result.error) return { error: "INVALID_INPUT", summary: result.error, ...(result.offer ? { offer: result.offer } : {}) };
    return { summary: result.summary, input: result.input, card: result.card };
  },
  async commit(ctx, data) {
    // 카드를 만든 뒤 누가 확정했거나 응답이 바뀌었으면 지금 응답으로 다시 맞춰 본다.
    const result = await plan(ctx, data);
    if (result.error || result.read) throw new AlterError("CHANGED_SINCE_CARD", 409, result.summary || result.error || "채점할 응답이 바뀌었습니다.");
    const api = await controllers(ctx);
    for (const patch of result.patches) {
      await callController(api.updateAssessment, {
        user: ctx.user,
        params: { _id: idText(patch.row) },
        body: { byField: patch.byField, ...(patch.final ? { final: patch.final } : {}) },
        label: "채점 저장",
        forbidden: "이 활동을 채점할 권한이 없습니다(기록 전체를 보는 교사만 채점합니다).",
      });
    }
    return {
      summary: `${result.patches.length}명의 채점을 저장했습니다. 확정은 채점 화면에서 선생님이 합니다.`,
      refresh: "boards",
      expect: { rows: result.patches.map((patch) => ({ id: idText(patch.row), byField: patch.byField })) },
    };
  },
  // 저장 뒤 다시 읽기(#879): 응답을 다시 읽어 채점한 점수·수준·코멘트가 그대로 있는지 본다.
  async verify(ctx, data, done) {
    const want = done?.expect?.rows || [];
    if (!want.length) return null;
    const sheet = await loadSheet(ctx, data.activity);
    if (sheet.error) return null;
    const byId = new Map(sheet.rows.map((row) => [idText(row), row]));
    const miss = want.filter((one) => !byId.has(one.id) || !gradeSaved(byId.get(one.id), one.byField)).length;
    return miss ? { ok: false, note: `채점 ${miss}명이 저장한 값과 다릅니다.` } : { ok: true };
  },
});
