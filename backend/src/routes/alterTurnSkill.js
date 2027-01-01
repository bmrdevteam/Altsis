/**
 * Alter 턴의 스킬 판정. 화면 칩과 사용자 정의 스킬은 에이전트 경로로 돈다.
 * HTTP 처리 없이 값만 정해 단위 테스트로 본다.
 */
import { logger } from "../log/logger.js";
import { HANDOFF_QUESTION, HANDOFF_STAY } from "../alter/core/handoffWords.js";
import { addUsage } from "../alter/core/usage.js";
import { quickAsk } from "../alter/routing/quickAsk.js";
import { paperAsked } from "../alter/runners/chat/chatPapers.js";
import { pickedWith, withMore } from "../alter/core/cardAnswer.js";
import { chipSkillId, getSkill } from "../alter/skills/registry.js";
import { SKILL_CATALOG, SKILL_IDS, detectSkillFromMessage } from "../services/aiSkills.js";
import { filingMaterialGap, filingNeedsJudge } from "../alter/tools/lib/filingAsk.js";
import { lastAssistantText } from "../alter/agent/historyText.js";
import { routeTurn } from "../alter/routing/routeTurn.js";
import { answeredMessage } from "../services/alterFormResponseAsk.js";
import { asksForAgent } from "../services/alterChatBoundary.js";
import { givesNotes } from "../alter/routing/rules/givenNotes.js";
import { asksForWork } from "../alter/routing/rules/asksForWork.js";
import { asksToWrite, isQuestionOrComplaint } from "../alter/routing/rules/intent.js";
import { say } from "../alter/core/say.js";
import { asksForScreen, boardAsked, boardsAsked, screenAsked, guideContentsAsked, screenSkillFor } from "../alter/routing/screenSkill.js";
import { asksDirectRead } from "../alter/routing/directRead.js";
import { boardListPath, boardPath, pageLink } from "../alter/tools/lib/screenPaths.js";
import { DISPATCH_SKILLS } from "../alter/skills/dispatchSkills.js";

/** 예전 이름. 화면이 아직 보낼 수 있다. */
const LEGACY_SKILLS = new Set(["syllabus-review"]);

/** 챗봇·스킬 칩이 에이전트로 넘길 때의 물음과 단추(화면은 되묻기 카드로 보인다). */
export { HANDOFF_QUESTION };
export const HANDOFF_LABEL = "에이전트로";

/** 「에이전트로」를 누른 턴이면 그 앞 사용자 말(단추 뒤에 덧붙인 말 포함). 아니면 빈 글. */
const handedAsk = (message, history) => {
  const more = pickedWith(String(message || "").trim(), HANDOFF_LABEL);
  if (more === null || !lastAssistantText(history).includes(HANDOFF_QUESTION)) return "";
  const rows = Array.isArray(history) ? history : [];
  const at = rows.map((row) => row?.role).lastIndexOf("assistant");
  const before = rows.slice(0, Math.max(0, at)).filter((row) => row?.role === "user" && String(row.content || "").trim());
  const asked = before.length ? String(before[before.length - 1].content).trim() : "";
  return asked && pickedWith(asked, HANDOFF_LABEL) === null ? withMore(asked, more) : "";
};

/** 요청의 skill 값이 Alter가 아는 모드인가. 모르는 값은 chat으로 돌리지 않고 400으로 거절한다. */
export const isKnownTurnSkill = (raw) => {
  const id = String(raw || "").trim();
  if (!id) return false;
  return Object.prototype.hasOwnProperty.call(SKILL_CATALOG, id) || LEGACY_SKILLS.has(id) || !!getSkill(id);
};

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

/**
 * @returns {{ skill: string, chipSkill: string, customSkillId: string, runAs: string }}
 * skill은 저장·거절 판정에 쓰는 이름, runAs는 실제로 실행할 스킬이다.
 */
export const resolveTurnSkill = ({
  rawSkill,
  message = "",
  autoDetectSkill = true,
  explicitDetect = false,
  rawCustomSkillId,
  context = {},
  history = [],
} = {}) => {
  let skill = rawSkill;
  // 기본 챗봇(chat)을 보내면서 자동 감지를 분명히 켠 턴도 감지한다. 화면은 autoDetectSkill=false로 보낸다.
  // explicitDetect는 요청 본문에 autoDetectSkill: true가 실제로 들어 있을 때만 참이다.
  const detect = (!skill && autoDetectSkill) || (skill === SKILL_IDS.CHAT && explicitDetect === true);
  if (detect) skill = detectSkillFromMessage(message, { allowAgent: true });
  skill = skill || SKILL_IDS.CHAT;
  // 사용자 정의 스킬은 24자리 문자열 id 하나만 받는다. 고른 턴은 에이전트 턴으로 저장하고 초안 칩 거절도 보지 않는다.
  const customSkillId =
    typeof rawCustomSkillId === "string" && OBJECT_ID_RE.test(rawCustomSkillId) ? rawCustomSkillId : "";
  // 「에이전트로」를 누른 턴은 에이전트다. 화면이 되물은 스킬로 답을 보내, 거절한 칩이 그 말을 다시 받았다(문서 점검 칩이 안내문을 또 점검함).
  if (customSkillId || handedAsk(message, history)) skill = SKILL_IDS.AGENT;
  // 화면 칩으로 고른 학교 업무 스킬은 에이전트 경로로 돌리고, 그 스킬의 도구와 절차만 쓴다.
  const chipSkill = customSkillId ? "" : chipSkillId(skill);
  // 응답 초안 칩인데 화면에 넣을 재료(첨부·이미 쓴 칸)가 없으면 실행기를 바로 부르지 않고 에이전트가 사용자 말에서
  // 내용을 material로 옮기게 한다. 모든 길이 같은 재료 계약(tools/lib/filingAsk.js)을 지난다.
  const filing = skill === SKILL_IDS.FORM_RESPONSE_DRAFT && filingNeedsJudge({ page: context, priorAnswer: lastAssistantText(history) });
  const runAs = chipSkill || customSkillId || filing || skill === SKILL_IDS.IMAGE_DRAFT ? SKILL_IDS.AGENT : skill; // 이미지 스킬도 에이전트 길에서 그림 카드로 끝난다(runners/chat/run.js)
  return { skill, chipSkill, customSkillId, runAs };
};

/**
 * 챗봇이 일을 넘길 때 함께 권할 이 화면의 스킬 칩(시안 「챗봇」: 「응답」·「에이전트로」). 화면 스킬은 Alt가 적게 든다.
 * 말이 가리킨 스킬이 이 화면 칩이면 그것, 아니면 쓰라는 말일 때 이 화면의 글 쓰는 칩이 하나뿐이면 그것. 점검만 하는 칩과 방금 이 말을 못 한다고 한 칩(refusedBy)은 권하지 않는다.
 * @returns {{ id: string, title: string } | null}
 */
export const screenSkillOffer = ({ message = "", pageContext = null, routeSkill = null, refusedBy = "" } = {}) => {
  const pageType = String(pageContext?.pageType || "");
  const here = DISPATCH_SKILLS.filter((s) => !s.reports && s.id !== refusedBy && Array.isArray(s.screens) && s.screens.includes(pageType));
  const pick = here.find((s) => s.id === routeSkill) || (here.length === 1 && asksToWrite(message) ? here[0] : null);
  return pick ? { id: pick.id, title: pick.title } : null;
};

/**
 * 넘김 카드의 보기: 이 화면 스킬 칩(있으면)과 「에이전트로」. 챗봇이 묻는 카드에는 「챗봇으로 답하기」도 둔다(stay).
 * 점검 칩이 쓰기 말을 넘길 때도 쓴다(policy/chipScope.js). agent: 학원이 에이전트를 껐으면 false이고, 권할 칩이 없으면 카드도 없다.
 */
export const handoffAsk = (offer = null, { stay = false, agent = true } = {}) => (!agent && !offer ? null : {
  id: `handoff-${Date.now()}`,
  question: HANDOFF_QUESTION,
  options: [...(offer ? [{ label: offer.title, skill: offer.id }] : []), ...(agent ? [{ label: HANDOFF_LABEL }] : []), ...(stay ? [{ label: HANDOFF_STAY }] : [])],
  multiple: false,
  allowText: false,
  decideForMe: false,
});

/** 넘김 카드 턴 결과. tokenUsage는 넘김을 정한 모델 호출이 있었으면 그 값. */
const handoffResult = (tokenUsage = null, offer = null) => ({
  skill: SKILL_IDS.CHAT,
  text: HANDOFF_QUESTION,
  review: null,
  draft: null,
  tokenUsage,
  links: [],
  confirmation: null,
  ask: handoffAsk(offer, { stay: true }),
});

/**
 * 챗봇 턴을 모델 없이 에이전트로 넘길지(계획 3단계 챗봇 되살리기). 규칙이 바로 넘기는 초안 스킬, 또는 업무 갈래에서
 * 무엇을 바꾸라고 시키는 말만 코드가 넘긴다. 갈래(families)는 도구를 실을 때 쓰는 넓은 신호라 그것만 보면
 * 「상담 질문 추천해 줘」·「루브릭 짤 때 주의할 점」도 넘어갔다(2026-12-21 측정 준비). 묻는 말은 챗봇이 답하고,
 * 이 사람 자료가 있어야 답하는 말이면 챗봇이 표시를 적어 chatAnswer가 넘긴다(services/alterChatBoundary.js).
 * @returns {null | object} 턴 결과(모델 호출 없음, Alt 0)
 */
export const chatHandoff = ({ runAs, message = "", aiTaskMode = null, pageContext = null, stop = "" } = {}) => {
  if (runAs !== SKILL_IDS.CHAT || aiTaskMode || stop) return null; // stop: 에이전트를 쓰지 않는 턴(alterTurnAgentSwitch.js)
  if (asksForScreen(message)) return null; // 화면을 열라는 말은 quickFirst가 안내 스킬에 맡긴다
  const route = routeTurn({ message, pageContext });
  const doesWork = route.families.length > 0 && asksForWork(message); // 글만 써 달라는 말·묻는 말은 챗봇이 받는다
  if (!doesWork && givesNotes(message)) return null; // 메모를 적어 주고 문장을 써 달라는 말은 챗봇이 쓴다(#2850·#2847: 넘기기만 해 글이 없었다)
  return route.skill || (route.intent && !isQuestionOrComplaint(message)) || doesWork ? handoffResult(null, screenSkillOffer({ message, pageContext, routeSkill: route.skill })) : null;
};

/**
 * 응답 초안 칩인데 화면에도 사용자 말에도 칸에 넣을 내용이 없으면 모델 없이 채울 칸을 묻는다(Alt 0). 같은 재료 계약
 * (tools/lib/filingAsk.js filingMaterialGap)을 칩 길은 사용자 말 그대로로 지난다. 내용이 있으면 null이고, 에이전트가
 * 내용을 material로 옮기며 빠진 사실(missing)을 본다(2026-12-21 측정 sk-resp-thin: 되묻기 하나에 3.38 Alt).
 */
export const filingAskTurn = ({ skill, message = "", pageContext = {}, history = [] } = {}) => {
  if (skill !== SKILL_IDS.FORM_RESPONSE_DRAFT) return null;
  const gap = filingMaterialGap({ page: pageContext || {}, material: String(message || ""), priorAnswer: lastAssistantText(history) });
  return gap ? { skill, text: gap.ask.question, review: null, draft: null, tokenUsage: null, links: [], confirmation: null, ask: gap.ask } : null;
};

/**
 * 응답 칩의 첫 말이면 응답 스킬이 먼저 쓰고, 찾아볼 것이 있다고 넘기면(passed) 에이전트가 한다. 이어지는 말은 앞 대화를 읽어야 해서 바로 에이전트다.
 * @param {(args: object) => Promise<object>} run runAlterSkill
 */
export const filingFirst = (run, { skill, runAs, history = [] }) => async (args) => {
  const first = skill === SKILL_IDS.FORM_RESPONSE_DRAFT && runAs === SKILL_IDS.AGENT && !lastAssistantText(history) && !isQuestionOrComplaint(args.message);
  const drafted = first ? await run({ ...args, skill, context: { ...args.context, mayPass: true } }) : null;
  return drafted && !drafted.passed ? drafted : run(args);
};

/**
 * 붙인 파일을 양식의 파일 칸에 넣기만 하는 턴(Alt 0). 넣는 일은 열린 양식을 아는 화면이 한다(프런트 alterUi/formFileAttach.ts).
 * 서버는 말과 첨부를 대화에 남기기만 한다: 화면이 복사를 부탁할 때 그 기록으로 내 첨부인지 본다(services/alterAttachmentToForm.js).
 */
export const filesOnlyTurn = ({ skill, pageContext = {} } = {}) => {
  const files = Array.isArray(pageContext?.attachments) ? pageContext.attachments : [];
  // filesEarlier: 이번 말이 아니라 이 대화의 앞에서 올린 파일을 넣는다(「첨부는 안 들어갔어요」).
  if (pageContext?.filesOnly !== true || !(pageContext.filesEarlier === true || files.some((one) => one?.key))) return null;
  const { text, i18n } = say("say.turn.filesOnly");
  return { skill, text, said: [i18n], review: null, draft: null, tokenUsage: null, links: [], confirmation: null };
};

/**
 * 화면이 따로 있는 일이면 그 화면을 열어 그 화면의 스킬이 잇게 한다(alter/routing/screenSkill.js). 챗봇과 에이전트(내 스킬·업무 칩 제외)가 받은 말만 본다.
 * 화면은 open을 읽어 옮겨 간다. 다시 연 대화에는 바로가기 칩이 남는다. 붙인 파일이 있으면 그 파일을 읽을 수 있는 지금 길로 둔다.
 */
export const openScreenTurn = ({ skill, runAs, chipSkill = "", customSkillId = "", message = "", pageContext = null, registration = null } = {}) => {
  const agent = skill === SKILL_IDS.AGENT && !chipSkill && !customSkillId;
  if (!registration || !(runAs === SKILL_IDS.CHAT || agent) || pageContext?.attachments?.length) return null;
  const to = screenSkillFor({ message, pageContext, fullAnswers: agent });
  if (!to) return null;
  const allowed = registration[to.permission] === true;
  const plain = registration.role === "student" && !to.students; // 그 화면은 쓸 수 있지만 스킬은 못 쓰는 사람: 화면만 연다
  const ask = plain ? "" : to.ask;
  const { text, i18n } = say(`say.turn.${to.words}${!allowed ? "Denied" : plain ? "Plain" : ask ? "Ask" : ""}`);
  return {
    skill, text, said: [i18n], review: null, draft: null, tokenUsage: null, confirmation: null,
    links: allowed ? [{ ...pageLink(say(`say.link.${to.words}`).text, to.path), ...(ask ? { ask } : {}) }] : [],
    ...(allowed ? { open: { path: to.path, pageType: to.pageType, skill: plain ? "" : to.skill, ask } } : {}),
  };
};

/** 부른 보드 하나의 주소이거나, 이름 없이 부른 보드 화면의 주소인가. */
const opensBoard = (message, path = "") => (boardAsked(message) ? String(path).startsWith(boardPath("")) : Boolean(boardsAsked(message)) && path === boardListPath());
/** 켤 스킬이 없는 화면. 화면 쪽은 지금 종류와 이 값이 다르면 옮겨 간다(alterUi/useOpenScreen.ts). */
const ASKED_PAGE = "asked";
/**
 * 「출석부 화면 열어 줘」에 답과 함께 옮겨 갈 화면: 답이 읽은 안내의 첫 바로가기. 볼 수 없는 화면은 바로가기부터 붙지 않는다(services/alterGuideLinks.js).
 * 되묻거나 카드·초안을 낸 답은 옮기지 않는다.
 */
export const openAsked = (result, message) => {
  const [first, second] = result.links || [];
  if (result.open || result.ask || result.confirmation || result.draft || first?.kind !== "page" || (second && boardAsked(message)) || !(asksForScreen(message) || guideContentsAsked(message) || opensBoard(message, first.path))) return result;
  return { ...result, open: { path: first.path, pageType: ASKED_PAGE, skill: "", ask: "" } };
};

/** 모델 없이 끝나는 턴: 파일만 넣기, 일하는 화면 열기, 응답 초안 되묻기, 챗봇의 「에이전트로」 넘김. 모두 아니면 null. */
export const codeOnlyTurn = ({ skill, history = [], ...rest } = {}) =>
  (rest.aiTaskMode ? null : filesOnlyTurn({ skill, pageContext: rest.pageContext }) || openScreenTurn({ skill, ...rest }) || filingAskTurn({ skill, message: rest.message, pageContext: rest.pageContext, history })) || chatHandoff(rest);

const IMAGE_SKILL = "generate_image";
const RECORD = "기록";
/** 학생 기록을 묻는 말일 수 있는가. 항목 이름은 학교가 짓는 것이라 자료를 봐야 안다(tools/lib/recordsNamed.js). 여기서는 넓게 넘기고 읽기 스킬이 모델 없이 가른다. */
const asksForRecord = (message) => {
  const { families, flags } = routeTurn({ message });
  return message.includes(RECORD) || flags.showSaved || families.includes("record");
};

/** 부른 이름의 화면·보드만 열어 보라는 quickOnly 값(runners/chat/run.js). 모델을 부르지 않는다. */
const OPEN_ONLY = "open";
/**
 * 초안·점검 스킬이 잡힌 화면에서 「설정 화면 열어 줘」라고 해도 그 화면을 연다. 스킬이 만들 것의 주제로 읽고
 * 「이 도구에서 열 수 없다」거나 무엇을 만들지 되물었다(#3223 164~166묶음, 문서 점검·활동·양식 칩).
 */
const openFirst = async (run, runAs, message, args) => {
  const named = screenAsked(message) || boardAsked(message) || boardsAsked(message);
  const out = named ? await run({ ...args, skill: SKILL_IDS.AGENT, skillId: undefined, context: { ...args.context, quickOnly: OPEN_ONLY } }).catch(() => null) : null;
  return { result: out && !out.passed ? { ...out, skill: runAs } : null, spent: null };
};

/**
 * 챗봇이 받은 일정·알림·설정 말은 「에이전트로 이어서 할까요?」를 묻지 않고 일정·설정 스킬이 바로 확인 카드를 낸다(runners/chat/quickDelegate.js).
 * 에이전트 길의 접근 확인과 도구 권한을 그대로 지난다. 스킬이 맡지 않으면 null이고 예전처럼 넘김 카드나 챗봇이 받는다. spent: 맡지 않고 끝난 호출의 비용.
 * 「○○ 화면 열어 줘」는 안내 스킬이 답하고 화면을 연다(guideDelegate.js, openAsked).
 * 학생 기록을 묻는 말은 읽기 스킬이 바로 읽고 답한다(readDelegate.js).
 * 이름을 말한 문서를 써 달라는 말과 앞 문서를 고치는 말은 문서 스킬이 쓴다(chatPapers.js).
 * 그림 한 장을 그려 달라는 말도 같다: 챗봇이든 글쓰기 칩(refusal.blocked)이든 모델 없이(Alt 0) 이미지 생성 카드를 낸다.
 * @param {(args: object) => Promise<object>} run runAlterSkill
 */
export const quickFirst = async (run, { runAs, aiTaskMode = null, message = "", history = [], openCard = null, refusal = null, stop = "" }, args = {}) => {
  const page = args.context || {};
  const chat = runAs === SKILL_IDS.CHAT;
  if (!chat && !refusal && !aiTaskMode && runAs !== SKILL_IDS.AGENT && !page.filesOnly && !page.attachments?.length) return openFirst(run, runAs, message, args);
  if (!(refusal ? refusal.blocked === IMAGE_SKILL : chat) || aiTaskMode || page.filesOnly || page.attachments?.length) return { result: null, spent: null };
  const image = Boolean(refusal) || routeTurn({ message }).skill === IMAGE_SKILL;
  if (!image && !openCard && !asksForRecord(message) && !paperAsked({ message, history, pageContext: page }) && !asksForScreen(message) && !guideContentsAsked(message) && !boardAsked(message) && !boardsAsked(message) && !asksDirectRead(message) && !quickAsk({ message, history, pageContext: page })) return { result: null, spent: null };
  const out = await run({ ...args, skill: SKILL_IDS.AGENT, skillId: undefined, context: { ...page, quickOnly: true } }).catch((err) => {
    logger.warn(`alter quick skill: ${err?.message}`);
    return null;
  });
  if (out?.toAgent && !stop) return { result: { ...handoffResult(out.tokenUsage || null, screenSkillOffer({ message, pageContext: page, routeSkill: routeTurn({ message, pageContext: page }).skill })), planMiss: out.planMiss }, spent: null }; // 넘긴 까닭은 측정이 본다
  return out && !out.passed ? { result: { ...out, skill: chat ? SKILL_IDS.CHAT : SKILL_IDS.AGENT }, spent: null } : { result: null, spent: out?.tokenUsage || null, ...(out?.planMiss ? { planMiss: out.planMiss } : {}) };
};

/** 챗봇이 답 대신 넘김 표시를 적었으면 그 턴을 「에이전트로」 단추로 바꾼다. 다른 턴은 그대로. */
export const chatAnswer = (runAs, result, { message = "", pageContext = null } = {}) =>
  runAs === SKILL_IDS.CHAT && result && asksForAgent(result.text)
    ? handoffResult(result.tokenUsage || null, screenSkillOffer({ message, pageContext, routeSkill: routeTurn({ message, pageContext }).skill }))
    : result;

/** 읽기 스킬만 돌려 보라는 quickOnly 값(runners/chat/run.js) */
const READ_ONLY = "read";

/**
 * 챗봇이 넘김 표시를 적었는데 읽어서 답하면 되는 말이면(오늘 일정, 결재 대기, 수강생 수) 카드를 묻지 않고 읽기 스킬이 답한다.
 * 학교 자료가 있어야 하는 말인지는 챗봇이, 읽기만 하면 되는지는 스킬이 가른다. 스킬이 맡지 않으면 예전처럼 「에이전트로」를 묻는다.
 */
export const chatOrRead = async (run, turn, args, result) => {
  if (turn.runAs !== SKILL_IDS.CHAT || !asksForAgent(result?.text)) return chatAnswer(turn.runAs, result, turn);
  const read = await run({ ...args, skill: SKILL_IDS.AGENT, skillId: undefined, context: { ...args.context, quickOnly: READ_ONLY } }).catch((err) => {
    logger.warn(`alter read skill: ${err?.message}`);
    return null;
  });
  const tokenUsage = addUsage(result.tokenUsage || null, read?.tokenUsage || null);
  return read && !read.passed ? { ...read, skill: SKILL_IDS.CHAT, tokenUsage } : chatAnswer(turn.runAs, { ...result, tokenUsage }, turn);
};

/** 쓰기 전에 묻는 초안 스킬(services/alterFormResponseAsk.js·alterSkillAskFirst.js). 답만 온 턴은 처음 요청과 합친다. */
const ASKING_SKILLS = new Set([SKILL_IDS.FORM_RESPONSE_DRAFT, SKILL_IDS.DOCUMENT_DRAFT, SKILL_IDS.ACTIVITY_DRAFT, SKILL_IDS.FORM_DRAFT, SKILL_IDS.SYLLABUS_DRAFT, SKILL_IDS.DECK_DRAFT, SKILL_IDS.SHEET_DRAFT, SKILL_IDS.SITE_DRAFT]);

/**
 * 이번 턴 실행기에 넘길 말. 「에이전트로」를 누른 턴은 그 앞 사용자 말을, 응답 초안의 되묻기에 답한 턴은 처음 요청과 합친 말을 넘긴다.
 * 대화에는 사용자가 누른 말 그대로 남는다.
 */
export const turnMessage = (runAs, message = "", history = []) => {
  const asked = handedAsk(message, history);
  if (asked) return asked;
  return ASKING_SKILLS.has(runAs) ? answeredMessage(message, history) : message;
};
