/**
 * 보드 설문(Post.surveys)의 결과·파일을 누가 볼 수 있는지 한 곳에서 정한다.
 *
 * 설문 파일 링크(서명 URL)는 파일 키만으로 발급하지 않는다. 키를 가진 기록(설문 응답 또는 설문 질문의 첨부)을
 * 찾아, 그 기록을 화면에서 볼 수 있는 사람에게만 발급한다.
 *  - 응답 파일: 응답한 본인, 또는 그 설문 결과를 볼 수 있는 사람(canViewSurveyResults)
 *  - 질문 첨부: 그 게시글을 볼 수 있는 보드 구성원
 */
import { Post, SurveyResponse } from "../models/index.js";
import { isAcademyFileKey } from "../utils/academyFileKey.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { boardAccess } from "./boardAccess.js";
import { canUserSeePost } from "./boards.js";
import { isMaker } from "./duty.js";
import { findLiveBoard } from "./liveFormBoard.js";
import { loadLivePostBoard } from "./livePostBoard.js";

const idText = (value) => String(value?._id ?? value ?? "");

/** post.surveys 배열에서 특정 설문 찾기 */
export const findSurveyInPost = (post, surveyId) =>
  post?.surveys?.find((survey) => idText(survey._id) === idText(surveyId));

/**
 * 이 아카데미의 설문 파일 저장 경로에 있는 키인지("{academyId}/survey/..."). 상위 경로·빈 마디는 거절한다.
 * @param {unknown} academyId
 * @param {unknown} key
 */
export const isSurveyFileKey = (academyId, key) => isAcademyFileKey(academyId, "survey", key);

/**
 * 답변에 담긴 파일 키 중 이 아카데미 설문 경로가 아닌 첫 키(없으면 null).
 * 응답에 다른 곳의 파일 키를 넣어 링크를 받지 못하게, 응답을 저장할 때 검사한다.
 * @param {unknown} academyId
 * @param {unknown} answers
 * @returns {string|null}
 */
export const foreignAnswerFileKey = (academyId, answers) => {
  if (!Array.isArray(answers)) return null;
  for (const answer of answers) {
    if (answer?.files === undefined) continue;
    if (!Array.isArray(answer.files)) return String(answer.files);
    for (const file of answer.files) {
      if (!isSurveyFileKey(academyId, file?.key)) return String(file?.key ?? "");
    }
  }
  return null;
};

/** 설문이 달린 보드. 지운 보드(isActive false)는 없는 보드와 같게 본다(livePostBoard). */
const boardOfPost = (user, post) => findLiveBoard(user.academyId, post.board);

/**
 * 설문 결과(응답 목록·통계·응답 파일)를 볼 수 있는지.
 * 작성자·학교 관리자는 항상, showResults가 afterResponse면 응답한 사람도 본다. 지운 보드의 설문은 아무도 못 본다.
 */
export const canViewSurveyResults = async (user, post, survey) => {
  const board = await boardOfPost(user, post);
  if (!board) return false;
  if (isMaker(user, post.author)) return true;
  if (isSchoolManager(user, board.school || board.schoolId)) return true;

  if (survey?.settings?.showResults === "afterResponse") {
    const myResponse = await SurveyResponse(user.academyId).findOne({
      post: post._id,
      surveyId: survey._id,
      respondent: user._id,
    });
    return Boolean(myResponse);
  }
  return false;
};

/** 게시글(과 그 질문 첨부)을 볼 수 있는지: 게시글 화면과 같은 판정(boardAccess의 보드 열람 + 게시글 열람 권한). */
const canSeeSurveyPost = async (user, post) => {
  const board = await boardOfPost(user, post);
  if (!board) return false;
  const { canRead, role } = await boardAccess(user.academyId, board, user);
  return canRead && canUserSeePost(post, user, role);
};

/** 응답 파일: 응답한 본인이거나 그 설문 결과를 볼 수 있을 때. */
const canSeeResponseFile = async (user, response) => {
  if (idText(response.respondent) === idText(user._id)) return true;
  const { post, error } = await loadLivePostBoard(user.academyId, response.post, { lean: true });
  if (error) return false;
  const survey = findSurveyInPost(post, response.surveyId);
  return Boolean(survey) && canViewSurveyResults(user, post, survey);
};

/**
 * 이 사용자에게 이 설문 파일 키의 링크를 발급해도 되는지.
 * 키를 담은 기록을 찾지 못하면(아직 저장 전이거나 없는 키) 발급하지 않는다.
 * @param {object} user - req.user
 * @param {unknown} key
 * @returns {Promise<boolean>}
 */
export const canSignSurveyFile = async (user, key) => {
  if (!isSurveyFileKey(user?.academyId, key)) return false;

  const response = await SurveyResponse(user.academyId)
    .findOne({ "answers.files.key": key })
    .lean();
  if (response && (await canSeeResponseFile(user, response))) return true;

  const post = await Post(user.academyId)
    .findOne({ isActive: true, "surveys.questions.attachments.key": key })
    .lean();
  return Boolean(post) && canSeeSurveyPost(user, post);
};

/**
 * 이 키를 질문 첨부로 새로 적어도 되는지: 이 학원의 설문 파일이고, 아직 어느 글·응답에도 없거나 내가 쓴 글·볼 수 있는 기록의 것.
 * @param {object} user - req.user
 * @param {unknown} key
 * @returns {Promise<boolean>}
 */
export const canUseSurveyFile = async (user, key) => {
  if (!isSurveyFileKey(user?.academyId, key)) return false;
  const inPost = { "surveys.questions.attachments.key": key };
  const [response, post] = await Promise.all([
    SurveyResponse(user.academyId).exists({ "answers.files.key": key }),
    Post(user.academyId).exists(inPost),
  ]);
  if (!response && !post) return true;
  if (await Post(user.academyId).exists({ ...inPost, author: user._id })) return true;
  return canSignSurveyFile(user, key);
};
