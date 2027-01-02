/**
 * Chat runner. Builds the agent input and calls runAlterAgent in chat mode.
 * SSE delivery stays on the HTTP handler.
 */

import { screenDraftSkill, talkOf, withConversation } from "../../skills/screenDraft.js";
import { guardAlterAgent } from "../../../services/alterAgent.js";
import { runAlterAgent } from "../../agent/runAlterAgent.js";
import { routeTurn } from "../../routing/routeTurn.js";
import { answersLeads } from "../../core/draftLeads.js";
import { dispatchTurn } from "../../skills/dispatch.js";
import { draftAppliesHere } from "../../skills/catalog.js";
import { polishDraft } from "../../agent/outputCheck.js";
import { workProcedureNote } from "../../skills/registry.js";
import { prepareGatedTurn } from "../skill/run.js";
import { toRuntimeCustomSkill } from "../../skills/customSkill.js";
import { loadCustomSkillForTurn } from "../../../services/alterCustomSkills.js";
import { startShadowRoute } from "./shadowRoute.js";
import { EMPTY_ANSWER_FALLBACK } from "../../core/emptyAnswer.js";
import { lastAssistantText } from "../../agent/historyText.js";
import { withPlanUsage } from "../../agent/agentPlan.js";
import { letterAnswer } from "./letterAnswer.js";
import { runBest, secondTryCtx, triesTwice } from "./pickBest.js";
import { asksToWrite, isQuestionOrComplaint } from "../../routing/rules/intent.js";
import { asksToAct } from "../../tools/lib/externalGuard.js";
import { dropCard } from "../../tools/lib/openCardRevise.js";
import { findApp, writeApp } from "./appDelegate.js";
import { ACTIVITY_MISS, APP_MISS, delegatesDoc, editableDoc, tellsDocCells, workOnPriorDoc, writeDelegated } from "./docDelegate.js";
import { findActivity, makeActivity, withActivity } from "./activityDelegate.js";
import { findData, findTalk, workOnData } from "./dataDelegate.js";
import { findFiling, writeFiling } from "./filingDelegate.js";
import { findGrading, gradeNow } from "./gradeDelegate.js";
import { addUsage } from "../../core/usage.js";
import { loadSchoolSheet } from "../../tools/lib/schoolSheet.js";
import { PANEL_WORDS } from "../../core/panelWords.js";
import { namesGoogle } from "../../routing/rules/googleAsk.js";
import { deepComplete, defaultComplete, planTurn } from "./planTurn.js";
import { findRecord, writeRecord } from "./recordDelegate.js";
import { openBoard, openScreen } from "./boardOpen.js";
import { directClosed } from "./directClosed.js";
import { paperAsked, writePaper } from "./chatPapers.js";
import { answerFromGuide, findGuide } from "./guideDelegate.js";
import { answerFromReads, findReads } from "./readDelegate.js";
import { findQuick, makeQuickCard } from "./quickDelegate.js";
import { runPlanned } from "./planRetry.js";

/** 고른 사용자 정의 스킬을 이 학교·이 사용자 기준으로 읽는다. 못 읽으면 404. */
const loadCustomSkill = async (args) => {
  if (!args.customSkillId) return null;
  const load = args.loadCustomSkill || loadCustomSkillForTurn;
  const doc = await load({
    academyId: args.academyId,
    userId: args.user?._id,
    schoolId: args.school?._id || args.season?.school,
    id: args.customSkillId,
  });
  return toRuntimeCustomSkill(doc);
};

const idleResult = (text, extra = {}) => ({
  text: text || EMPTY_ANSWER_FALLBACK,
  links: extra.links || [],
  images: [],
  proposals: [],
  scheduleProposal: null,
  toolNames: extra.toolNames || [],
  toolSteps: extra.toolSteps || 0,
  tokenUsage: extra.usage || null,
  usage: extra.usage || null,
  trace: [],
  draft: extra.draft || null,
  images: extra.images || [],
  confirmation: extra.confirmation || null,
  ask: extra.ask || null,
  ...(extra.readStudentData ? { readStudentData: true } : {}),
  ...(extra.outcome ? { outcome: extra.outcome } : {}),
});

/** 화면의 「이미지」 스킬(services/aiDrafts/kernel/ids.js IMAGE_DRAFT) */
const IMAGE_CHIP = "image-draft";
const EVALUATION_DRAFT = "evaluation-draft";

/** 규칙이 짐작한 스킬을 이 사람 역할이 못 쓸 때의 거절. 거절로 끝내지 않고 모델 고리로 간다. */
const RULE_GUESS_DENIALS = new Set(["ROLE_DENIED", "STUDENT_DENIED", "SEASON_REQUIRED"]);

/** 스킬이 제 일이 아니라고 넘긴 까닭들. 이 뒤에만 말로 답하는 스킬에 한 번 묻는다. */
const TALK_AFTER = new Set(["doc:pass", "doc:told", "doc:pass-read", "doc:judge", "doc:judge-other", "doc:brief"]);

export const runChatAgent = (args = {}) =>
  guardAlterAgent(async () => {
    const customSkill = await loadCustomSkill(args);
    const turned = prepareGatedTurn({ ...args, mode: "chat", customSkill });
    const message = turned.prepared.input.message;
    // 모델 라우터 그림자 호출(#871): 켜진 학원에서만 응답과 따로 돌고, 결과는 감사 로그에만 남는다. 기다리지 않는다.
    startShadowRoute({
      prepared: turned.prepared,
      chip: turned.skillGate.chip || (args.skillId ? { id: args.skillId } : null),
      customSkill,
      deps: args.shadowDeps,
    });
    // 화면 칩이나 사용자 정의 스킬을 고른 턴은 초안 스킬로 넘기지 않는다.
    const drawing = turned.prepared.ctx?.pageContext?.pickedSkill === IMAGE_CHIP; // 이미지 스킬을 고른 턴은 무슨 말이든 그림 카드
    // 보드나 화면을 이름으로 불러 열어 달라는 말은 모델 없이 그리로 간다(boardOpen.js). 보드 이름의 「가정통신문」을 문서 부탁으로 읽기 전에 본다.
    const board = args.skillId || customSkill || drawing ? null : (await openBoard(turned).catch(() => null)) || openScreen(turned) || directClosed(turned);
    if (board) return idleResult(board.text, board);
    if (turned.prepared.ctx?.pageContext?.quickOnly === "open") return { ...idleResult("", {}), passed: true }; // 초안 스킬을 고른 화면에서 이름으로 부른 화면만 찾아 본 턴(routes/alterTurnSkill.js)
    const { history } = turned.prepared.input;
    const priorAnswer = lastAssistantText(history);
    // 근거를 채워 보낸 말(「남구름: 표를 다시 그림」)은 멈춘 평가 초안을 잇는다. 이름만 든 다른 부탁이나 물음은 아니다.
    const lead = args.skillId || customSkill || drawing ? null : answersLeads(message, priorAnswer);
    const resumed = lead && (lead.memo || !(asksToAct(message) || isQuestionOrComplaint(message))) ? lead : null;
    const matched = args.skillId || customSkill ? null : drawing ? "generate_image" : resumed ? EVALUATION_DRAFT : routeTurn({ message, chip: turned.skillGate.chip }).skill;
    const ruled = matched ? screenDraftSkill({ skillId: matched }, turned.prepared.ctx?.pageContext, message).skillId : null;
    // 지금 화면에 반영할 수 없는 초안(화면 밖 활동 초안)은 규칙으로 넘기지 않고 모델이 저장 도구로 하게 한다.
    const intent = ruled && draftAppliesHere(ruled, turned.prepared.ctx?.pageContext) ? ruled : null;
    const dispatched = intent
      ? await dispatchTurn({
          skillId: intent,
          request: resumed?.request || message,
          hints: resumed ? { course: resumed.course } : undefined,
          skillGate: turned.skillGate,
          // 바로 앞 답(되묻기에 답한 말인지 문맥 단계가 본다, tools/lib/filingAsk.js).
          ctx: withConversation(intent, { ...turned.prepared.ctx, priorAnswer, priorAsks: (history || []).filter((row) => row?.role === "user").map((row) => String(row.content || "")) }, talkOf(turned.prepared.input)),
        })
      : null;
    // 어느 수업인지처럼 문맥을 못 찾았으면 규칙 답을 그대로 내보내지 않고 모델이 대화로 묻게 한다.
    // 규칙이 짐작한 스킬이 이 사람 역할에 없으면(학생의 「결석계 써 줘」) 거절하지 않고 모델이 할 수 있는 길로 간다.
    // 사용자가 고른 스킬이 아니라 규칙의 짐작이라, 짐작이 틀린 값을 사용자에게 거절로 보이면 안 된다.
    // 문맥 단계가 코드로 되묻기를 정했으면(기안문 빠진 날짜·금액, #2291) 모델을 부르지 않고 그 카드로 끝낸다.
    if (dispatched?.ask) return idleResult(dispatched.ask.question || dispatched.text, { ask: dispatched.ask });
    if (dispatched && dispatched.reasonCode !== "NEED_CONTEXT" && !RULE_GUESS_DENIALS.has(dispatched.reasonCode)) {
      return idleResult(dispatched.text, {
        toolNames: dispatched.executed ? ["use_skill"] : [],
        toolSteps: dispatched.executed ? 1 : 0,
        // 스킬이 바로 만든 초안(활동·양식)도 대화 초안과 같은 마지막 손질(요일)을 거친다.
        draft: dispatched.draft ? polishDraft(dispatched.draft) : dispatched.draft,
        images: dispatched.images,
        confirmation: dispatched.confirmation,
        usage: dispatched.usage,
      });
    }
    // 칩·사용자 스킬을 고르지 않은 교사 턴에는 학교 업무 절차를 함께 준다(칩을 에이전트로 합침).
    const plain = !args.skillId && !customSkill && turned.skillGate?.actor?.student !== true;
    // 초안 단계가 멈춘 이유(어느 수업인지 모름, 칸이 모두 채워짐 등)는 코드가 확인한 사실이다. 모델 고리로 넘길 때 버리면
    // 모델이 같은 일을 처음부터 다시 짐작했다(2026-12-12 햇살중: 빈 칸 없는 강의계획서에 "덮어써도 될까요?").
    const dispatchNote = dispatched?.reasonCode === "NEED_CONTEXT" && dispatched.text ? `초안 단계가 먼저 확인한 사실: ${dispatched.text}` : "";
    const withNote = dispatchNote ? { ...turned.prepared, input: { ...turned.prepared.input, dispatchNote } } : turned.prepared;
    const prepared = plain
      ? {
          ...withNote,
          input: {
            ...withNote.input,
            guidelines: [withNote.input.guidelines, workProcedureNote()].filter(Boolean).join("\n\n"),
          },
        }
      : withNote;
    // 말한 사람·반·수업의 시간표와 쉬는 날을 코드가 한 장으로 모아 모든 스킬과 에이전트에 준다(tools/lib/schoolSheet.js).
    if (plain) prepared.ctx = { ...prepared.ctx, schoolSheet: await loadSchoolSheet(prepared.ctx, { message, history }) };
    // 새 문서 한 편만 쓰면 끝나는 말은 문서 스킬에 맡긴다(docDelegate.js). 스킬도 두 번 써서 나은 쪽을 고르고, 초안이 안 나오면 아래에서 에이전트가 한다.
    // 기안은 규칙이 응답 초안으로 읽지만 응답 화면이 아니면 위에서 끝나지 않고 내려온다. 낼 양식이 없으면 여기서 맡긴다.
    // 규칙이 짚은 초안 스킬을 이 화면에서 쓸 수 없으면 짚지 않은 말과 같다. 「공지 하나 써 줘」·「회의록 써 줘」가 문서 편집 화면의 스킬로 읽혀 문서 스킬도 고치기 스킬도 건너뛰고 에이전트로 갔다(mixV5 vs-v24 14.6 Alt).
    const free = !matched || (ruled && !intent) || matched === "form-response-draft" || matched === "assessment-grade" || Boolean(dispatched?.byDoc);
    const dropLost = (lost) => dropCard(prepared.ctx?.academyId, lost.confirmation?.id);
    const cheap = plain && free ? args.planComplete || defaultComplete(prepared.provider) : null;
    // 구글 캘린더·드라이브는 에이전트만 읽는다. 쓰는 법을 묻는 말(「구글 캘린더는 어디서 연결해?」)만 안내 스킬이 그대로 답한다.
    const small = namesGoogle(message) ? null : cheap;
    // 일정·알림·설정은 그 자리에서 확인 카드 한 장으로 끝낸다(quickDelegate.js). 챗봇은 이 스킬만 돌려 보고, 맡지 않으면 「에이전트로」를 묻는다.
    const onlyReads = prepared.ctx?.pageContext?.quickOnly === "read"; // 챗봇이 이미 받아 보고 넘긴 말(routes/alterTurnSkill.js chatOrRead)
    const quick = small && !onlyReads && !tellsDocCells(prepared) ? findQuick({ prepared, skillGate: turned.skillGate }) : null;
    const quickly = quick ? await makeQuickCard({ prepared, skillGate: turned.skillGate, complete: small, quick }).catch(() => null) : null;
    if (quickly?.text) return { ...idleResult(quickly.text, { ...quickly, toolSteps: 1 }), model: String(prepared.provider?.model || "") };
    // 쓰는 법과 화면 자리를 묻는 말은 안내를 읽고 답한다(guideDelegate.js). 챗봇이 받은 「○○ 화면 열어 줘」도 여기서 끝난다.
    const asked = cheap && !onlyReads ? findGuide({ prepared, skillGate: turned.skillGate }) : null;
    let guideUsage = quickly?.usage || null;
    const byGuide = async () => {
      prepared.onEvent?.("step", { message: PANEL_WORDS.stepMessage.writingAnswer.ko });
      const out = await answerFromGuide({ prepared, skillGate: turned.skillGate, complete: cheap, guide: asked }).catch(() => null);
      if (out?.text) return { ...idleResult(out.text, { ...out, toolSteps: 1 }), model: String(prepared.provider?.model || "") };
      guideUsage = addUsage(guideUsage, out?.usage);
      return null;
    };
    if (prepared.ctx?.pageContext?.quickOnly) {
      const told = asked?.first ? await byGuide() : null;
      if (told) return withPlanUsage(told, quickly?.usage, "handoff");
      // 학생 기록을 묻는 말도 「에이전트로」를 묻지 않고 읽기 스킬이 바로 답한다. 기록이 아닌 자료를 묻는 말은 챗봇이 먼저 받는다.
      const seen = small ? await findReads({ prepared, skillGate: turned.skillGate }).catch(() => null) : null;
      const found = onlyReads || seen?.named ? seen : null;
      if (found) prepared.onEvent?.("step", { message: PANEL_WORDS.stepMessage.readingRecords.ko });
      const read = found ? await answerFromReads({ prepared, skillGate: turned.skillGate, complete: deepComplete(small), reads: found }).catch(() => null) : null;
      if (read?.text) return withPlanUsage({ ...idleResult(read.text, { ...read, toolSteps: 1 }), model: String(prepared.provider?.model || "") }, guideUsage, "handoff");
      let spent = addUsage(guideUsage, read?.usage);
      // 챗봇이 넘긴 말 가운데 준 말과 학생 명단으로 되는 것(「2학년 1반 2반 전원으로 6팀 짜 줘」)도 묻지 않고 셈 스킬이 답한다(#2847 177·178묶음).
      const sums = onlyReads && small ? findData({ prepared, skillGate: turned.skillGate }) || findTalk({ prepared, skillGate: turned.skillGate }) : null;
      if (sums) {
        prepared.onEvent?.("step", { message: PANEL_WORDS.stepMessage.calculating.ko });
        const out = await workOnData({ prepared, skillGate: turned.skillGate, complete: deepComplete(small), data: sums }).catch(() => null);
        if (out?.text) return withPlanUsage({ ...idleResult(out.text, { ...out, toolSteps: 1 }), model: String(prepared.provider?.model || "") }, spent, "handoff");
        spent = addUsage(spent, out?.usage);
      }
      if (onlyReads || !small || !paperAsked({ ...prepared.input, pageContext: prepared.ctx?.pageContext })) return { ...idleResult("", { usage: spent }), passed: true };
      // 이름을 말한 문서와 앞 문서를 고치는 말은 챗봇에서도 문서 스킬이 쓴다(chatPapers.js).
      prepared.onEvent?.("step", { message: PANEL_WORDS.stepMessage.writingDocument.ko });
      const { made, usage, toAgent, miss: planMiss } = await writePaper({ prepared, skillGate: turned.skillGate, complete: small });
      let all = addUsage(spent, usage);
      // 「미제출 학생 찾고 학부모에게 보낼 문자 써 줘」는 가정통신문으로 읽혀 문서 스킬이 먼저 받는다. 찾아볼 것이 있다고 넘기면 읽기 스킬이 읽고 쓴다(147묶음).
      const letter = !made && seen?.letters ? await answerFromReads({ prepared, skillGate: turned.skillGate, complete: deepComplete(small), reads: seen }).catch(() => null) : null;
      if (letter?.text) return withPlanUsage({ ...idleResult(letter.text, { ...letter, toolSteps: 1 }), model: String(prepared.provider?.model || ""), planMiss }, all, "handoff");
      all = addUsage(all, letter?.usage);
      return made ? withPlanUsage({ ...idleResult(made.text, { ...made, usage: made.tokenUsage, toolSteps: 1 }), model: String(prepared.provider?.model || "") }, all, "handoff") : { ...idleResult("", { usage: all }), passed: true, toAgent, planMiss };
    }
    // 채점은 무엇을 채점할지 코드가 먼저 정하고 채점 스킬이 점수를 매긴다(gradeDelegate.js).
    const grading = small ? await findGrading({ prepared, skillGate: turned.skillGate }) : null;
    // 적어 준 관찰 메모로 세특·종합의견을 쓰는 일은 기록 스킬이 한다(recordDelegate.js).
    const record = small && !grading ? findRecord({ prepared }) : null;
    const open = small && !grading && !record ? editableDoc(prepared) : null;
    // 낼 양식이 정해진 기안·신청서는 채워 내기 스킬이 칸을 쓰고 확인 카드까지 낸다(filingDelegate.js).
    const filing = small && !open && !grading && !record ? await findFiling({ prepared, skillGate: turned.skillGate }) : null;
    // 쓰는 법과 화면 자리를 묻는 말. 자리를 물으면 먼저, 다른 물음은 다른 스킬이 맡지 않았을 때 본다.
    const guide = open || filing || grading || record ? null : asked;
    const shown = guide?.first ? await byGuide() : null;
    if (shown) return withPlanUsage(shown, quickly?.usage, "handoff");
    // 활동 하나를 만들라는 말은 활동 스킬이 문항을 쓰고 확인 카드까지 낸다(activityDelegate.js).
    const handed = open || filing || grading || record || !small ? { yes: false, usage: null } : await delegatesDoc({ prepared, complete: small }); // 문서와 활동을 함께 부탁한 말인지 먼저 본다
    if (guideUsage) handed.usage = addUsage(handed.usage, guideUsage);
    // 새 웹 앱을 만들거나 이 대화의 앱을 고치는 말은 앱 스킬이 HTML을 쓴다(appDelegate.js).
    const app = small && !open && !filing && !grading && !record && !handed.yes ? findApp({ prepared, skillGate: turned.skillGate, made: handed.miss === APP_MISS }) : null;
    const activity = small && !open && !filing && !grading && !record && !handed.yes && !app ? findActivity({ prepared, skillGate: turned.skillGate, made: handed.miss === ACTIVITY_MISS }) : null;
    // 첨부한 파일이나 적어 준 수로 셈해 답하는 일은 셈 스킬이 한다(dataDelegate.js).
    const data = small && !open && !filing && !grading && !record && !handed.yes && !app && !activity ? findData({ prepared, skillGate: turned.skillGate }) : null;
    // 수업 평가와 활동 응답을 읽어 답하는 말은 읽기 스킬이 한다(readDelegate.js).
    // 점검해 달라는 말을 규칙이 평가 초안으로 읽었다가 문맥이 없어 내려온 것도 여기서 맡는다.
    const reader = small || (plain && matched === EVALUATION_DRAFT ? args.planComplete || defaultComplete(prepared.provider) : null);
    const reads = reader && !open && !filing && !grading && !record && !handed.yes && !app && !activity && !data ? await findReads({ prepared, skillGate: turned.skillGate, doc: String(handed.miss || "").startsWith("doc:judge-lookup") }) : null;
    const makesCard = Boolean(filing || activity || grading || record || data || reads);
    const byDocSkill = async (work, talk = false) => {
      prepared.onEvent?.("step", { message: PANEL_WORDS.stepMessage[talk ? "writingAnswer" : app ? "writingApp" : reads ? "readingRecords" : data ? "calculating" : grading ? "checkingGrading" : record ? "writingRecord" : filing ? "preparingResponse" : activity ? "preparingActivity" : open ? "refiningDocument" : "writingDocument"].ko });
      let miss = "";
      const spent = []; // 초안 없이 끝난 시도가 쓴 양. 에이전트가 이어서 해도 이 턴의 비용이다.
      const write = async () => {
        const wrote = await work();
        const out = letterAnswer(wrote, message);
        if (!wrote?.draft && !((makesCard || talk || out?.told) && out?.text)) {
          spent.push(out?.usage);
          miss = out?.why || "no-draft";
          throw new Error("document skill made no draft");
        }
        return idleResult(out.text, { ...out, toolNames: out.toolNames || ["use_skill"], toolSteps: 1 });
      };
      const made = await (triesTwice(prepared) ? runBest({ run: write, message, history: prepared.input.history, complete: reader, drop: dropLost }) : write()).catch(() => null);
      const usage = spent.reduce(addUsage, null);
      return made ? { made: withPlanUsage({ ...made, model: String(prepared.provider?.model || "") }, usage, "handoff"), usage } : { usage, miss: `doc:${miss}` };
    };
    if (open || app || makesCard || handed.yes) {
      const common = { prepared, skillGate: turned.skillGate, complete: deepComplete(reader) }; // 웹 앱은 코드가 길어 깊이 생각하게 하지 않는다
      const { made, usage, miss } = await byDocSkill(() => (app ? writeApp({ ...common, complete: reader, app }) : reads ? answerFromReads({ ...common, reads }) : data ? workOnData({ ...common, data }) : grading ? gradeNow({ ...common, grading }) : record ? writeRecord({ ...common, record }) : filing ? writeFiling({ ...common, filing }) : open ? workOnPriorDoc({ ...common, doc: open }) : activity ? makeActivity({ ...common, prior: activity.prior }) : withActivity({ ...common, name: handed.activity, write: () => writeDelegated({ ...common, parts: handed.parts, activity: handed.activity }) })));
      if (made) return withPlanUsage(dispatched?.byDoc && made.draft ? { ...made, text: `${dispatched.byDoc}\n\n${made.text}` } : { ...made, ...(handed.miss ? { planMiss: handed.miss } : {}) }, handed.usage, "handoff");
      const by = app ? "app" : reads ? "reads" : data ? "data" : activity ? "activity" : filing ? "filing" : grading ? "grading" : record ? "record" : ""; // 측정 기록이 어느 스킬이 넘겼는지 남긴다
      Object.assign(handed, { usage: addUsage(handed.usage, usage), miss, trail: [handed.trail || handed.miss, by ? `${miss}@${by}` : miss].filter(Boolean).join(">") });
    }
    // 먼저 받은 스킬이 제 일이 아니라고 넘기면 에이전트로 가기 전에 읽기 스킬과 대화 스킬이 이어 본다.
    // 「안전 서약 안 낸 애들 알려 주고 문자도 써 줘」는 양식 내기가, 「보고서는 각자 채점해서 11점」은 채점이 먼저 받았다가 넘겼다(13·29 Alt, mixA5).
    const early = activity || filing || grading;
    const given = Boolean(data || (early && findData({ prepared, skillGate: turned.skillGate }))); // 수를 다 적어 준 말은 읽지 않고 대화 스킬이 답한다
    const after = early && !given && handed.miss === "doc:pass" ? await findReads({ prepared, skillGate: turned.skillGate, doc: String(handed.trail).startsWith("doc:judge-lookup") }) : null;
    if (after) {
      const { made, usage, miss } = await byDocSkill(() => answerFromReads({ prepared, skillGate: turned.skillGate, complete: deepComplete(reader), reads: after }), true);
      if (made) return withPlanUsage({ ...made, planMiss: handed.trail }, handed.usage, "handoff");
      Object.assign(handed, { usage: addUsage(handed.usage, usage), miss, trail: `${handed.trail}>${miss}@reads` });
    }
    if (guide && !guide.first && (!handed.miss || TALK_AFTER.has(handed.miss))) {
      guideUsage = null;
      const told = await byGuide();
      if (told) return withPlanUsage(told, handed.usage, "handoff");
      handed.usage = addUsage(handed.usage, guideUsage);
    }
    // 아무 스킬도 맡지 않은 말 가운데 준 말만으로 답이 되는 것(답장·피드백·질문·앞 답을 두고 묻는 말). 스킬이 하다 만 일과 찾아 읽어야 하는 일은 에이전트가 한다.
    // 수를 적어 준 상담 부탁(「30점 중 발표 18점, …. 학부모께 뭐라고 할까」)은 셈 스킬이 제 일이 아니라고 넘긴 뒤에 여기서 한 번 더 본다(vs-v22 10 Alt).
    // 앞 문서로 보낼 글을 쓰는 말(「못 온 선생님께 보낼 요약도 써 줘」)은 고치기 스킬이 넘긴 뒤 여기서 쓴다. 바탕이 앞 문서에 다 있으니 갈래로 막지 않는다(vs-v08 17.6 Alt).
    const fromDoc = Boolean(open) && handed.miss === "doc:pass" && asksToWrite(message);
    const talk = small && (!data || handed.miss === "doc:pass") && (!handed.miss || TALK_AFTER.has(handed.miss)) ? findTalk({ prepared, skillGate: turned.skillGate, given: given || fromDoc || handed.miss === "doc:told" }) : null;
    if (talk) {
      const { made, usage, miss } = await byDocSkill(() => workOnData({ prepared, skillGate: turned.skillGate, complete: deepComplete(small), data: talk }), true);
      if (made) return withPlanUsage({ ...made, ...(handed.miss ? { planMiss: handed.trail || handed.miss } : {}) }, handed.usage, "handoff");
      Object.assign(handed, { usage: addUsage(handed.usage, usage), miss, trail: [handed.trail || handed.miss, miss].filter(Boolean).join(">") });
    }
    // 에이전트 계획 카드(agent/agentPlan.js): 일을 시키는 말은 계획 카드로 끝내고, 「진행」 턴은 카드의 도구만 싣는다.
    const planned = plain ? await planTurn({ prepared, skillGate: turned.skillGate, complete: args.planComplete }) : null;
    if (planned?.card) return { ...withPlanUsage(planned.card, handed.usage, "handoff"), model: String(prepared.provider?.model || "") };
    const ready = planned?.prepared || prepared;
    const run = (tools, first = true) => runAlterAgent({ ...ready, ...(first ? {} : { onEvent: undefined, ctx: secondTryCtx(ready.ctx) }), ...(tools ? { tools, spareTools: planned.spareTools } : {}), skillGate: turned.skillGate });
    // 두 번 해 보고 나은 쪽을 고른다(pickBest.js). 시험 대본·바꿔 끼운 모델, 「진행」 턴, 앞 확인 카드를 고치는 턴이면 한 번만 한다.
    const pick = plain && !planned?.go && triesTwice(ready) ? defaultComplete(ready.provider) : null;
    const once = (first) => runPlanned((tools) => run(tools, first), planned?.tools, { go: planned?.go }); // 계획이 도구를 잘못 골라 막히면 한 번 더(planRetry.js)
    const ran = await (pick ? runBest({ run: once, message: ready.input.message, history: ready.input.history, complete: pick, drop: dropLost }) : once(true));
    // 답한 모델 이름을 싣는다(측정 기록이 어느 모델로 잰 것인지 남긴다). 계획 호출 비용도 이 턴에 더한다.
    const result = withPlanUsage(withPlanUsage({ ...ran, model: String(prepared.provider?.model || ""), ...(planned?.miss || handed.miss ? { planMiss: [handed.trail || handed.miss, planned?.miss].filter(Boolean).join(">") } : {}) }, planned?.usage), handed.usage, "handoff");
    // 고른 사용자 정의 스킬의 이름을 답에 붙여 말풍선과 기록에 보여 준다(실행 당시 이름).
    return customSkill
      ? { ...result, customSkill: { id: customSkill.customId, name: customSkill.name } }
      : result;
  });
