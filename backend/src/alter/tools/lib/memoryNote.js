/**
 * 에이전트 프롬프트에 넣을 본인 기억. 로그인 사용자의 것만 읽는다.
 * 읽지 못하면 기억 없이 진행한다(대화를 막지 않는다).
 */

import { logger } from "../../../log/logger.js";
import { memoryPromptNote } from "../../../services/alterMemories.js";
import { conn } from "../../../_database/mongodb/index.js";

export const loadMemoryNote = async (ctx = {}) => {
  const academyId = ctx.academyId;
  const userId = ctx.user?._id;
  if (!academyId || !userId || !conn[academyId]) return "";
  try {
    return await memoryPromptNote({ academyId, userId });
  } catch (err) {
    logger.error(`alter memory note: ${err?.message}`);
    return "";
  }
};
