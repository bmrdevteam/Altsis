/**
 * 에이전트 프롬프트에 넣을 기억. 본인 기억은 로그인 사용자의 것만 읽는다.
 * 학교 맥락(#878)은 지금 학교에 소속된 사용자에게만 읽는다(다른 학교 것은 읽지 않는다).
 * 읽지 못하면 그것 없이 진행한다(대화를 막지 않는다).
 */

import { logger } from "../../../log/logger.js";
import { countMemories, memoryPromptNote } from "../../../services/alterMemories.js";
import { countSchoolMemories, schoolPromptNote } from "../../../services/alterSchoolMemories.js";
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

export const loadSchoolNote = async (ctx = {}) => {
  const academyId = ctx.academyId;
  const schoolId = ctx.school?._id || ctx.season?.school;
  if (!academyId || !ctx.user || !schoolId || !conn[academyId]) return "";
  try {
    return await schoolPromptNote({ academyId, user: ctx.user, schoolId });
  } catch (err) {
    logger.error(`alter school note: ${err?.message}`);
    return "";
  }
};

/** 본인 기억 뒤에 학교 맥락을 제목과 함께 붙인다. 둘 다 같은 기억 칸에 실린다. */
export const joinSchoolNote = (memory, schoolNote) =>
  schoolNote
    ? [memory, `학교 관리자가 정한 학교 맥락(이 학교 사용자 모두에게 같음):\n${schoolNote}`].filter(Boolean).join("\n\n")
    : memory;

/**
 * 두 저장소의 개수(#1357 #1361). 프롬프트 기억 칸이 비어도 「0개」로 싣게 한다. 읽지 못하면 null(그때는 예전 칸).
 * @returns {Promise<{ personal: number, schoolCount: number|null } | null>}
 */
export const loadMemoryCounts = async (ctx = {}) => {
  const academyId = ctx.academyId;
  const userId = ctx.user?._id;
  if (!academyId || !userId || !conn[academyId]) return null;
  try {
    const schoolId = ctx.school?._id || ctx.season?.school;
    const [personal, schoolCount] = await Promise.all([
      countMemories({ academyId, userId }),
      countSchoolMemories({ academyId, user: ctx.user, schoolId }),
    ]);
    return { personal, schoolCount };
  } catch (err) {
    logger.error(`alter memory counts: ${err?.message}`);
    return null;
  }
};
