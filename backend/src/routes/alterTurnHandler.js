/**
 * Alter turn HTTP handler. SSE event names stay as they were.
 * error events are { code, message }. The agent skill runs through the chat runner.
 */
import crypto from "crypto";
import { logger } from "../log/logger.js";
import { toPublicAlterError } from "../alter/core/errors.js";
import { publicUsage } from "../alter/core/usage.js";
import { lockedChipRefusal } from "../alter/policy/chipScope.js";
import { attachApplyConfirmation } from "../alter/skills/dispatch.js";
import { chatAnswer, codeOnlyTurn, handoffAsk, isKnownTurnSkill, resolveTurnSkill, screenSkillOffer, turnMessage } from "./alterTurnSkill.js";
import { validateAlterTurnBody } from "./alterTurnInput.js";
import { finishResume } from "../alter/skills/planResume.js";
import { aiTaskTurn } from "../services/alterAiTask.js";
import { keepReplay } from "../services/alterAiTaskKinds.js";
import { askAnsweredIn } from "../services/alterFormResponseAsk.js";
import { cardSteps } from "../alter/tools/lib/planRedeem.js";
import { SKILL_IDS, assertSeasonAiAccess, runAlterSkill } from "../services/aiSkills.js";
import { entryOf } from "../services/aiEntry.js";
import { scopeAlterAttachments } from "../services/alterAttachments.js";
import { appendAlterTurn, appendAlterTurnOrStartNew, setAlterConversationStatus, closeReplacedCard, touchAlterConversationWorking } from "../services/alterConversations.js";
import { normalizeAlterSetup, toLogValue } from "../services/alterSetup.js";
import { WORKING_TOUCH_MS } from "../alter/core/workingLease.js";
import { createThinkingLog, withSaid } from "../alter/core/thinkingSteps.js";
import { carriedFormDraft, carriedImageAttachments, carriedTextAttachments, carriedDressed, carriedNextAsks, carriedOpenCard, carriedSources, carriedWebApp } from "../services/alterCarriedAttachments.js";
import { loadTurnFiles } from "../services/alterTurnFiles.js";
import { isTurnStopped, onTurnStop, runStoppable, stopTurn, throwIfStopped } from "../services/turnStop.js";

/** 진행 단계를 SSE로 보내는 스킬(에이전트로 도는 턴도 SSE). */
const SSE_SKILLS = new Set([
  SKILL_IDS.SYLLABUS_DRAFT, SKILL_IDS.EVALUATION_DRAFT, SKILL_IDS.ARCHIVE_DRAFT, SKILL_IDS.DOCUMENT_DRAFT, SKILL_IDS.DOCUMENT_REVIEW,
  SKILL_IDS.FORM_RESPONSE_DRAFT, SKILL_IDS.ACTIVITY_DRAFT, SKILL_IDS.FORM_DRAFT, SKILL_IDS.DECK_DRAFT, SKILL_IDS.SHEET_DRAFT, SKILL_IDS.SITE_DRAFT, SKILL_IDS.ASSESSMENT_GRADE, SKILL_IDS.SEARCH,
]);

/** 스트림이 조용할 때 연결 유지 줄을 보내는 간격. 앞단 프록시의 유휴 끊김(약 60초)보다 짧게. */
export const SSE_HEARTBEAT_MS = 15_000;

/**
 * Alter 범용 턴 (Skill 라우팅)
 * @memberof APIs.AIAPI
 * @route POST /ai/alter
 * skill=syllabus-draft|evaluation-draft|archive-draft 이면 SSE, chat 이면 JSON
 * conversationId가 있으면(또는 없으면 생성) 유저·AI 메시지를 저장한다.
 */
/**
 * 한 턴의 결과를 화면에 보낼 모양으로. 스트림(done)과 일반 응답이 같은 함수를 쓴다.
 * 필드를 두 곳에 따로 적으면 새 필드가 한쪽에서 빠진다(되묻기 카드가 안 보이던 원인과 같은 꼴).
 */
export const turnReply = (result, conversationId) => ({
  skill: result.skill,
  message: result.text,
  review: result.review || null,
  draft: result.draft || null,
  links: result.links || [],
  images: (result.images || []).map((image) => ({
    url: image.url,
    alt: image.alt || "생성된 이미지",
  })),
  scheduleProposal: result.scheduleProposal || null,
  confirmation: result.confirmation || null, ...(result.aiTask ? { aiTask: result.aiTask } : {}), // AI 작업 요청 카드
  customSkill: result.customSkill || null,
  ...(result.schoolContext ? { schoolContext: true } : {}),
  // 턴 결과 상태(계획 2단계, core/turnOutcome.js). 화면이 답 아래에 「아직 저장하지 않았어요」 줄을 그린다.
  ...(result.outcome?.state ? { outcome: { state: result.outcome.state, ...(result.outcome.card ? { card: result.outcome.card } : {}) } } : {}),
  ask: result.ask || null, ...(result.nextAsk ? { nextAsk: result.nextAsk } : {}), // 빈 입력 칸의 추천 글
  // 남은 단계를 이어 한 턴이면 계획 상태(#866). 기다리는 단계가 있으면 화면이 다음 단계를 잇는다.
  ...(result.plan ? { plan: result.plan } : {}),
  // 측정용 실행 정보: 도구 단계 수와 멈춘 까닭(규칙 이름·도구 이름만, 사용자 글 없음).
  ...(Number.isFinite(result.toolSteps) ? { toolSteps: result.toolSteps } : {}),
  ...(Array.isArray(result.toolNames) ? { toolNames: result.toolNames.slice(0, 40) } : {}),
  ...(result.model ? { model: result.model } : {}),
  ...(result.stop?.rule ? { stop: { rule: result.stop.rule, tool: result.stop.tool || "", count: result.stop.count || 0 } } : {}),
  ...(Array.isArray(result.cost) && result.cost.length ? { cost: result.cost.slice(0, 41) } : {}), // 호출별 단계·토큰 수(agent/turnCost.js)
  ...(result.probe ? { probe: result.probe } : {}), // 턴 살핌: 앞 문서·도구·끊김·초안 출처(alter/core/turnProbe.js)
  ...(result.tokenUsage ? { tokenUsage: publicUsage(result.tokenUsage) } : {}), ...(result.planMiss ? { planMiss: result.planMiss } : {}), // 측정이 Alt와 계획을 버린 까닭(agent/agentPlan.js planMiss)을 본다
  conversationId,
});

const runTurn = async (req, res) => {
  const {
    season: seasonId,
    skill: rawSkill,
    message = "",
    context = {},
    history = [],
    autoDetectSkill = true,
    conversationId: rawConversationId,
    persist = true,
    customSkillId: rawCustomSkillId,
    setup: rawSetup = null,
    aiTask: aiTaskMode = null, // 「AI 작업 요청」을 켠 턴: 모델 없이 요청만 만든다(services/alterAiTask.js)
  } = req.body || {};

  // 모델·SSE 전에 입력을 본다. 잘못된 요청은 4xx JSON { code, message }로 끝낸다.
  const badInput = validateAlterTurnBody(req.body, { isKnownSkill: isKnownTurnSkill });
  if (badInput) {
    const pub = toPublicAlterError(badInput);
    return res.status(pub.status).send({ code: pub.code, message: pub.message });
  }

  const { skill, chipSkill, customSkillId, runAs } = resolveTurnSkill({
    rawSkill,
    message,
    autoDetectSkill,
    explicitDetect: req.body?.autoDetectSkill === true,
    rawCustomSkillId,
    context,
    history,
  });

  const wantsSse = SSE_SKILLS.has(skill) || runAs === SKILL_IDS.AGENT;

  // 설정 카드 요약: 잘못된 값은 null로 버리고 실행은 계속한다 (기록용이라 실패해도 실행을 막지 않음)
  let setup = null;
  try {
    setup = normalizeAlterSetup(rawSetup, { skill });
  } catch (setupErr) {
    logger.warn(`alter setup dropped: normalize failed: ${toLogValue(setupErr?.message)}`);
  }

  let heartbeat = null;
  // 턴이 살아 있는 동안 대화의 workingAt을 찍는다. 프로세스가 죽으면 찍히지 않아 끊긴 턴으로 보인다(core/workingLease.js).
  let lease = null;
  // SSE는 학기·권한 확인을 통과한 뒤에 연다. 그 전 오류(없는 학기, 권한 없음)는 HTTP 상태로 돌려준다.
  const openSse = () => {
    if (!wantsSse || res.headersSent) return;
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();
    // 모델이 긴 표·양식을 쓰는 동안 이벤트가 1분 넘게 없으면 앞단 프록시가 연결을 끊었다
    // (2026-12-11 5차 측정: 서버는 답을 저장했는데 화면은 network error 3회). 빈 주석 줄로 연결을 살려 둔다.
    heartbeat = setInterval(() => {
      try {
        res.write(": keep-alive\n\n");
      } catch (_) {
        // disconnected client
      }
    }, SSE_HEARTBEAT_MS);
    // 연결 유지 타이머가 프로세스 종료를 막지 않게 하고, 끊긴 연결에서는 바로 멈춘다.
    // 응답 객체에 이벤트가 없어도(테스트용 가짜 응답 등) 턴 자체는 계속 돌아야 한다.
    heartbeat.unref?.();
    if (typeof res.on === "function") res.on("close", () => clearInterval(heartbeat));
  };

  // 생각 과정: 보낸 단계 줄을 모아 답과 함께 저장한다. 다시 열어도 "생각 과정 n단계"가 남게.
  // 도구 줄 문구는 서버가 정해 text로 같이 보낸다(화면과 저장본이 같은 문구).
  const thinking = createThinkingLog();
  const sendEvent = (event, raw) => {
    const data = withSaid(event, raw); // say로 만든 글이면 종류와 값을 붙인다(다른 언어 화면용, 글은 그대로)
    const text = thinking.record(event, data);
    if (!wantsSse || !res.headersSent) return;
    const payload = event === "tool" && text ? { ...data, text } : data;
    // 클라이언트가 닫혀도 서버 작업은 계속 (쓰기 실패는 무시)
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch (_) {
      // disconnected client
    }
  };

  let conversationId = rawConversationId || null;

  try {
    // 쓸 수 없는 사용자의 메시지는 대화로 남기지 않는다. 실행 단계에서도 다시 확인한다.
    await assertSeasonAiAccess(req.user.academyId, req.user, seasonId, entryOf({ skill: runAs, customSkillId }));
    openSse();
    if (wantsSse) sendEvent("step", { message: "설정 확인 중...", transient: true });
    const storedAttachments = scopeAlterAttachments(context.attachments, req.user.academyId);
    // 이번 턴에 글 첨부가 없으면 바로 앞 턴의 글 첨부(표 등)를 다시 읽는다. 되물은 뒤 짧은 답이 표를 잃지 않게(이번 말 저장 전에 찾는다).
    const carriedAttachments = await carriedTextAttachments({
      academyId: req.user.academyId,
      userId: req.user._id,
      conversationId,
      attachments: storedAttachments,
    });
    const turnFiles = await loadTurnFiles({ academyId: req.user.academyId, userId: req.user._id, conversationId, attachments: storedAttachments });
    // 이번 턴에 사진이 없으면 바로 앞 말들의 사진을 다시 보게 한다(#731).
    const carriedImages = await carriedImageAttachments({
      academyId: req.user.academyId,
      userId: req.user._id,
      conversationId,
      attachments: storedAttachments,
    });

    // 같은 대화에서 만든 관리자 양식 초안. 채팅에서 그 초안을 고칠 바탕이 된다(#804). 화면이 보낸 값은 쓰지 않는다.
    const priorFormDraft = await carriedFormDraft({
      academyId: req.user.academyId,
      userId: req.user._id,
      conversationId,
    });
    // 같은 대화의 마지막 웹 앱(alter/core/webApp.js). 화면이 보낸 값은 쓰지 않고, 측정만 서버 안에서 넘긴다(eval/live/inProcessTurn.js).
    const talk = { academyId: req.user.academyId, userId: req.user._id, conversationId };
    const [priorWebApp, priorDressed, borrowedAsks, priorSources] = await Promise.all([req._alterPriorWebApp || carriedWebApp(talk), carriedDressed(talk), carriedNextAsks(talk), req._alterPriorSources || carriedSources(talk)]); // 뒤엣것은 디자인을 입혀 준 앞 문서
    const openCard = await carriedOpenCard({ academyId: req.user.academyId, userId: req.user._id, conversationId, cardId: req._alterOpenCardId }); // 누르지 않은 확인 카드(alter/core/openCard.js)

    if (persist !== false) {
      try {
        const started = await appendAlterTurnOrStartNew({
          academyId: req.user.academyId,
          userId: req.user._id,
          seasonId,
          conversationId: conversationId || null,
          // 이어 하는 턴은 모델용 지시 대신 짧은 표시 글을 남긴다(#1237).
          userMessage: req._alterResume?.label || message,
          assistantMessage: null,
          skill,
          pageType: context.pageType,
          contextLabel: context.classTitle || context.label,
          syllabusId: context.syllabusId,
          attachments: storedAttachments,
          setup,
          markWorking: true,
        });
        conversationId = String(started.conversation._id);
        // 유저 메시지는 시작 시 저장 → 완료 시 중복 저장 방지
        req._alterUserMessageSaved = true;
        // 화면이 연결을 잃어도 이 대화에서 저장된 답을 찾을 수 있게 먼저 알린다.
        sendEvent("conversation", { conversationId });
        const leased = { academyId: req.user.academyId, userId: req.user._id, conversationId };
        lease = setInterval(() => {
          // 찍기 실패가 턴이나 프로세스를 멈추지 않게 한다.
          Promise.resolve()
            .then(() => touchAlterConversationWorking(leased))
            .catch(() => {});
        }, WORKING_TOUCH_MS);
        lease.unref?.();
        onTurnStop(() => setAlterConversationStatus({ ...leased, status: "idle" }).catch((err) => logger.error(`alter stop: ${err.message}`)));
      } catch (persistErr) {
        logger.error(`alter persist start: ${persistErr.message}`);
      }
    }

    throwIfStopped();
    const refusal = await lockedChipRefusal({
      skillId: skill,
      message,
      academyId: req.user.academyId,
      userId: req.user._id,
      role: req.user.auth,
    });
    const result = refusal
      ? {
          skill,
          text: refusal.text,
          review: null,
          draft: null,
          tokenUsage: null,
          links: [],
          confirmation: null, ...(refusal.handoff ? { ask: handoffAsk(screenSkillOffer({ message, pageContext: context, routeSkill: refusal.offerSkill })) } : {}), // 점검 칩에 쓰기 말: 이 화면 칩(응답 등)과 「에이전트로」(#2385)
        }
      : codeOnlyTurn({ skill, history, runAs, message, aiTaskMode, pageContext: context }) || // 재료 없는 응답 초안 되묻기·챗봇 「에이전트로」 단추(Alt 0)
        (await aiTaskTurn({ academyId: req.user.academyId, user: req.user, seasonId, conversationId, mode: aiTaskMode, message, history, context: { ...context, attachments: storedAttachments } })) ||
        chatAnswer(runAs, await runAlterSkill({
          academyId: req.user.academyId,
          user: req.user,
          skill: runAs,
          skillId: chipSkill || undefined,
          customSkillId: customSkillId || undefined,
          seasonId,
          context: {
            ...context,
            attachments: storedAttachments,
            ...(carriedAttachments?.length ? { carriedAttachments } : {}),
            turnFiles,
            ...(carriedImages?.length ? { carriedImages } : {}),
            priorFormDraft: priorFormDraft || undefined,
            evalDeps: req._alterEvalDeps || undefined, priorWebApp: priorWebApp || undefined, priorDressed: priorDressed || undefined, priorSources: priorSources || undefined, openCard: openCard || undefined, askAnswered: askAnsweredIn(history) || undefined, pickedSkill: skill !== runAs && skill !== SKILL_IDS.CHAT ? skill : undefined, // 응답 초안: 앞 답이 되묻기면 다시 묻지 않기. pickedSkill: 고른 스킬을 에이전트가 맡을 때(#2407)
            borrowedAsks, // 이 대화의 추천 글(alter/core/nextAsk.js). 화면이 보낸 값은 늘 덮는다
            // 남은 단계 이어 하기(#866): 서버가 만든 쓰기 상태. 화면이 보낸 같은 이름의 값은 위에서 덮인다.
            resumeTurn: req._alterResume?.writeTurn,
            // 이 턴이 저장되는 대화(#1306). 확인 카드·작업 사본이 이 id를 지녀야 대화를 지울 때 함께 닫힌다.
            conversationId: conversationId || "",
          },
          message: turnMessage(runAs, message, history), // 「에이전트로」를 누른 턴은 앞 질문, 되묻기에 답한 응답 초안은 처음 요청과 합친 말
          history,
          onEvent: sendEvent,
        }), { message, pageContext: context }); // 넘김 카드에 이 화면 스킬 칩도 권한다
    throwIfStopped(); // 멈춘 턴의 답과 확인 카드는 남기지 않는다
    if (chipSkill && result && !result.aiTask && result.draft?.source !== "aiTask") result.skill = chipSkill;
    if (req._alterResume) {
      const plan = await finishResume({ academyId: req.user.academyId, resume: req._alterResume, ok: !!result }).catch((err) => logger.error(`alter resume finish: ${err.message}`));
      if (plan && result) result.plan = plan;
    }
    // 이 턴의 카드에 걸린 남은 단계(#866). 카드를 누르기 전에 무엇이 이어지는지 답과 함께 보낸다.
    if (result?.confirmation?.id && !result.confirmation.steps) {
      const steps = await cardSteps(req.user.academyId, result.confirmation.id).catch(() => []);
      if (steps.length) result.confirmation = { ...result.confirmation, steps };
    }

    const confirmOnApply = new Set([
      SKILL_IDS.SYLLABUS_DRAFT,
      SKILL_IDS.EVALUATION_DRAFT,
      SKILL_IDS.ARCHIVE_DRAFT,
      SKILL_IDS.DOCUMENT_DRAFT,
      SKILL_IDS.DOCUMENT_REVIEW,
      SKILL_IDS.FORM_RESPONSE_DRAFT,
      SKILL_IDS.ACTIVITY_DRAFT,
      SKILL_IDS.FORM_DRAFT,
      SKILL_IDS.ASSESSMENT_GRADE,
    ]);
    if (confirmOnApply.has(skill) && result?.draft && !result.confirmation) {
      const attached = await attachApplyConfirmation({
        academyId: req.user.academyId,
        actorId: req.user._id,
        skillId: skill,
        request: message,
        draft: result.draft,
        summary: result.text,
      });
      result.draft = attached.draft;
      result.confirmation = attached.confirmation;
    }

    // 예약 제안 카드에 id를 붙여 대화에 저장한다. 저장·취소는 이 id로 하고 새로고침 뒤에도 남는다.
    if (result.scheduleProposal && result.scheduleProposal.saved !== true) {
      result.scheduleProposal = { ...result.scheduleProposal, id: crypto.randomBytes(16).toString("hex") };
    }

    if (result?.confirmation?.replaces) await closeReplacedCard({ academyId: req.user.academyId, userId: req.user._id, confirmationId: result.confirmation.replaces });

    let savedConversationId = conversationId;
    const nextAsk = result.nextAsk; result.nextAsk = ""; // 저장한 추천만 화면에 보낸다: 서버가 모르는 추천은 다음 턴에 사용자의 말로 보인다
    if (persist !== false) {
      try {
        const saved = await appendAlterTurn({
          academyId: req.user.academyId,
          userId: req.user._id,
          seasonId,
          conversationId,
          userMessage: req._alterUserMessageSaved ? null : req._alterResume?.label || message,
          assistantMessage: result.text || "",
          skill,
          pageType: context.pageType,
          contextLabel: context.classTitle || context.label,
          syllabusId: context.syllabusId,
          attachments: req._alterUserMessageSaved ? undefined : storedAttachments,
          setup: req._alterUserMessageSaved ? null : setup,
          tokenUsage: result.tokenUsage,
          review: result.review || null,
          draft: result.draft || null,
          confirmation: result.confirmation || null, aiTask: result.aiTask,
          customSkill: result.customSkill || null,
          schoolContext: result.schoolContext === true, outcome: result.outcome || null, nextAsk,
          scheduleProposal: result.scheduleProposal || null,
          ask: result.ask || null,
  // 남은 단계를 이어 한 턴이면 계획 상태(#866). 기다리는 단계가 있으면 화면이 다음 단계를 잇는다.
  ...(result.plan ? { plan: result.plan } : {}),
          links: result.links || [],
          thinking: thinking.list(), thinkingItems: thinking.items(),
          assistantAttachments: (result.images || [])
            .filter((image) => image?.key)
            .map((image) => ({
              kind: "image",
              name: image.name || image.alt || "생성된 이미지",
              key: image.key,
              mimeType: image.mimeType || "image/png",
            })),
          markWorking: false,
        });
        savedConversationId = String(saved.conversation._id); result.nextAsk = nextAsk; if (result.aiTask) result.aiTask = { ...result.aiTask, messageId: String(saved.messages?.find((row) => row.role === "assistant")?._id || "") };
        if (result.aiTaskReplay) await keepReplay(req.user.academyId, result.aiTask?.messageId, result.aiTaskReplay); // 넓힌 일: 답을 같은 스킬로 다시 읽을 재료
      } catch (persistErr) {
        logger.error(`alter persist done: ${persistErr.message}`);
      }
    }

    clearInterval(lease);
    if (wantsSse) {
      clearInterval(heartbeat);
      sendEvent("done", {
        ...turnReply(result, savedConversationId),
        setup,
      });
      return res.end();
    }

    return res.status(200).send({ ...turnReply(result, savedConversationId), setup });
  } catch (err) {
    clearInterval(lease);
    if (isTurnStopped()) {
      // 화면은 이미 연결을 끊었고, 대화는 멈출 때 풀어 두었다(onTurnStop).
      clearInterval(heartbeat);
      return res.headersSent ? res.end() : res.status(200).send({ stopped: true, conversationId });
    }
    logger.error(err.message);
    if (persist !== false && conversationId) {
      try {
        await setAlterConversationStatus({
          academyId: req.user.academyId,
          userId: req.user._id,
          conversationId,
          status: "error",
        });
      } catch (_) {
        // ignore
      }
    }
    const pub = toPublicAlterError(err);
    clearInterval(heartbeat);
    if (wantsSse && res.headersSent) {
      sendEvent("error", { code: pub.code, message: pub.message, conversationId });
      return res.end();
    }
    return res.status(pub.status).send({ code: pub.code, message: pub.message, conversationId });
  }
};

/** 턴을 돌린다. 본문에 turnId가 있으면 stopAlter로 멈출 수 있다. */
export const runAlter = (req, res) => runStoppable({ userId: String(req.user._id), turnId: req.body?.turnId }, () => runTurn(req, res));

/**
 * 도는 턴 멈추기(본인 것만). 이미 끝났으면 stopped: false.
 * @route POST /ai/alter/stop
 */
export const stopAlter = async (req, res) =>
  res.status(200).send({ stopped: await stopTurn({ userId: String(req.user._id), turnId: String(req.body?.turnId || "") }) });
