/**
 * A selected draft chip stays on that skill.
 * Web search, image generation, and any other draft are refused before they run.
 */

import { logger } from "../../log/logger.js";
import { asksPublicWeb } from "../routing/rules/webAsk.js";
import { getCapability } from "../skills/catalog.js";
import { recordSkillAudit } from "../skills/auditPort.js";
import { routeTurn } from "../routing/routeTurn.js";
import { asksToWrite, namesDocumentKind } from "../routing/rules/intent.js";

const OPEN_CHIPS = new Set(["", "chat", "agent", "search"]);

const DOCUMENT_CHIP = "document-draft";

const chipSentence = (title) => {
  const name = String(title || "선택한").trim() || "선택한";
  return `'${name}' 스킬이 하지 않는 일입니다. 에이전트로 이어서 할까요?`;
};

/**
 * 기안·신청서처럼 이미 있는 양식에 낼 글을 다른 초안 칩(활동·양식)으로 쓰라는 말.
 * 칩의 낱말(활동·신청서)이 들어 있어도 칩이 맡으면 양식의 칸을 바꾸는 초안이 나온다(#829).
 */
const filingSentence = (title) => {
  const name = String(title || "선택한").trim() || "선택한";
  return `기안·신청서처럼 이미 있는 양식에 내는 글은 그 양식의 응답 화면에서 씁니다. '${name}' 스킬로는 쓰지 않습니다. 에이전트로 이어서 할까요?`;
};

/** 점검 칩에 새 글을 쓰라는 말. 뒤에 「에이전트로」 넘김 카드가 붙는다(routes/alterTurnSkill.js handoffAsk). */
const reportSentence = (title) => `'${String(title || "선택한").trim() || "선택한"}' 칩은 있는 글을 점검해요. 에이전트로 이어서 할까요?`;

/**
 * @returns {Promise<{ text: string, reasonCode: string, blocked: string, handoff?: boolean, offerSkill?: string | null } | null>}
 */
export const lockedChipRefusal = async ({
  skillId,
  message,
  academyId,
  userId,
  role,
} = {}) => {
  const id = String(skillId || "").trim();
  if (!id || OPEN_CHIPS.has(id)) return null;
  const capability = getCapability(id);
  if (!capability || capability.channel !== "dispatch") return null;
  const text = String(message || "");
  const route = routeTurn({ message: text });
  const intent = route.intent;
  if (intent === id) return null;
  const filing = route.flags.writesFiling;
  // 점검만 하는 칩(문서 점검)에 새 글을 쓰라는 말: 칩이 할 수 없는 일이라 점검 답 대신 에이전트로 넘긴다(#2349 뮤즈: 「안내문 써 줘」에 지금 양식 점검이 옴).
  // 낼 양식의 글(기안)을 쓰라는 말도 넘긴다: 응답 화면에서 점검 칩이 「칩을 해제하면 응답 화면 바로가기」라고만 답해 응답 초안에 닿지 못했다(#2385). 넘김 카드가 이 화면의 응답 칩을 권한다.
  const writesHere = asksToWrite(text) && (filing || (namesDocumentKind(text) && !(capability.covers && new RegExp(capability.covers).test(text))));
  if (capability.reports && writesHere) return { text: reportSentence(capability.title), reasonCode: "CHIP_SCOPE", blocked: "write", handoff: true, offerSkill: route.skill || null };
  // 칩이 맡는 일의 말이 있으면 그 칩이 읽는다. 사용자가 칩을 고르고 「초안 작성」을 누른 것이 가장 센 신호다(#807).
  // 웹 검색·그림처럼 칩이 할 수 없는 일만 막는다.
  // 채점은 어느 글쓰기 칩의 일도 아니다. 「이 응답 채점해 줘」는 「응답」이 들어 있어 응답 쓰기로 갔다(#2753 재시험).
  if (!filing && intent !== "assessment-grade" && capability.covers && new RegExp(capability.covers).test(text) && !asksPublicWeb(text) && intent !== "generate_image") return null;
  // 문서 칩으로 품의서를 쓰라는 말은 문서로 쓴다. 문서는 양식의 칸을 바꾸지 않아 막을 까닭(#829)이 없는데 거절만 하고 한 글자도 쓰지 않았다(2026-12-30 sk-doc-proposal).
  if (filing && id === DOCUMENT_CHIP) return null;
  let blocked = "";
  if (asksPublicWeb(text)) blocked = "web_search";
  else if (intent === "generate_image") blocked = "generate_image";
  else if (intent) blocked = intent;
  if (!blocked) return null;
  const sentence = filing ? filingSentence(capability.title) : chipSentence(capability.title);
  logger.info(`alter chip scope deny chip=${id} blocked=${blocked} reason=CHIP_SCOPE`);
  await recordSkillAudit({
    academyId,
    userId: String(userId || ""),
    role: role || "",
    skillId: blocked,
    kind: blocked === "web_search" ? "read" : "draft",
    decision: "deny",
    reasonCode: "CHIP_SCOPE",
  });
  return { text: sentence, reasonCode: "CHIP_SCOPE", blocked, handoff: true, offerSkill: route.skill || null }; // 막힌 말로 끝내지 않고 넘김 카드를 붙인다
};
