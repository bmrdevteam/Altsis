/**
 * A selected draft chip stays on that skill.
 * Web search, image generation, and any other draft are refused before they run.
 */

import { logger } from "../../log/logger.js";
import { asksPublicWeb } from "../../services/alterChatWeb.js";
import { getCapability } from "../skills/catalog.js";
import { recordSkillAudit } from "../skills/auditPort.js";
import { matchDispatchIntent, writesFiling } from "../skills/intent.js";

const OPEN_CHIPS = new Set(["", "chat", "agent", "search"]);

const chipSentence = (title) => {
  const name = String(title || "선택한").trim() || "선택한";
  return `지금은 '${name}' 스킬로 제한된 대화라 이 기능은 실행하지 않았습니다. 칩을 해제하거나 다른 칩을 선택해 주세요.`;
};

/**
 * 기안·신청서처럼 이미 있는 양식에 낼 글을 다른 초안 칩(활동·양식)으로 쓰라는 말.
 * 칩의 낱말(활동·신청서)이 들어 있어도 칩이 맡으면 양식의 칸을 바꾸는 초안이 나온다(#829).
 */
const filingSentence = (title) => {
  const name = String(title || "선택한").trim() || "선택한";
  return `기안·신청서처럼 이미 있는 양식에 내는 글은 그 양식의 응답 화면에서 씁니다. 지금은 '${name}' 스킬로 제한된 대화라 쓰지 않았습니다. 칩을 해제하고 다시 말씀하시면 응답 화면 바로가기를 드립니다.`;
};

/**
 * @returns {Promise<{ text: string, reasonCode: string, blocked: string } | null>}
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
  const intent = matchDispatchIntent(text);
  if (intent === id) return null;
  const filing = intent === "form-response-draft" && writesFiling(text);
  // 칩이 맡는 일의 말이 있으면 그 칩이 읽는다. 사용자가 칩을 고르고 「초안 작성」을 누른 것이 가장 센 신호다(#807).
  // 웹 검색·그림처럼 칩이 할 수 없는 일만 막는다.
  if (!filing && capability.covers && new RegExp(capability.covers).test(text) && !asksPublicWeb(text) && intent !== "generate_image") return null;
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
    query: text,
  });
  return { text: sentence, reasonCode: "CHIP_SCOPE", blocked };
};
