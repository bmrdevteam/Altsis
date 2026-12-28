/**
 * 보드에서 쓰는 AI(활동 AI 대화·보드 AI 채팅·AI 대화 칸 넣기)가 어느 학기의 AI 설정을 따르는지.
 *
 * 화면이 보내는 학기는 「지금 보고 있는 학기」라는 바람이고, 어느 학기의 설정을 따를지는 서버가 정한다.
 *  1. 학기 보드는 늘 그 보드의 학기. 보낸 학기는 보지 않는다.
 *  2. 학교 보드는 보낸 학기가 이 학교의 것이고 본인이 등록된 활성 학기일 때만 그 학기(학교 관리자는 등록이 없어도 된다).
 *  3. 그 밖에는 이 학교에서 가장 최근에 등록된 활성 학기.
 */

import { Registration, Season } from "../models/index.js";
import { isSeasonScopedBoard } from "../utils/boardSeasonScope.js";
import { isSchoolManager } from "../utils/schoolManager.js";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** 요청이 보낸 학기 id. 글자가 아니거나(조건 객체 등) 모양이 틀리면 보내지 않은 것으로 본다. */
const requestedId = (value) => (typeof value === "string" && OBJECT_ID.test(value) ? value : "");

const requestedSeason = async (academyId, board, user, seasonId) => {
  const season = await Season(academyId).findOne({ _id: seasonId, school: board.school });
  if (!season || isSchoolManager(user, board.school)) return season;
  const registered = await Registration(academyId).exists({ season: season._id, user: user._id, isActivated: true });
  return registered ? season : null;
};

/**
 * @param {string} academyId
 * @param {Object} board
 * @param {Object} user
 * @param {unknown} [seasonId] 화면이 보낸 학기
 * @returns {Promise<Object|null>} 학기 문서. 정할 수 없으면 null(부르는 쪽이 학기 없이 쓰는 사람인지 services/schoolRole.js로 본다)
 */
export const resolveBoardAiSeason = async (academyId, board, user, seasonId) => {
  if (!board?.school) return null;
  if (isSeasonScopedBoard(board)) return Season(academyId).findById(board.season);

  const wanted = requestedId(seasonId);
  const season = wanted ? await requestedSeason(academyId, board, user, wanted) : null;
  if (season) return season;

  const latest = await Registration(academyId)
    .findOne({ user: user._id, school: board.school, isActivated: true })
    .sort({ createdAt: -1 });
  return latest?.season ? Season(academyId).findById(latest.season) : null;
};
