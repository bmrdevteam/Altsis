/**
 * MaterialAPI namespace
 * @namespace APIs.MaterialAPI
 * @description 자료 모아보기(#2386). 업무 로직은 services/materials.js에 있다.
 */
import { logger } from "../log/logger.js";
import { signUrl, signUrlForView } from "../_s3/fileBucket.js";
import { FIELD_REQUIRED } from "../messages/index.js";
import { hideMaterialFile, listMaterials, resolveMaterialFile } from "../services/materials.js";
import { listMyResponses } from "../services/myResponses.js";

const SERVER_ERROR = "서버 오류가 발생했습니다.";
const SIGNED_URL_SECONDS = 300;

/** 쿼리에서 문자열 값만 받는다(배열·객체로 온 값은 버린다). */
const textQuery = (query) =>
  Object.fromEntries(Object.entries(query || {}).filter(([, value]) => typeof value === "string"));

/**
 * @memberof APIs.MaterialAPI
 * @function RMaterials API
 * @description 자료 목록 조회. 보드와 채팅에서 나에게 온 파일.
 *
 * @param {"GET"} req.method
 * @param {"/materials"} req.url
 * @param {"board"|"room"|"all"} req.query.scope
 * @param {string} [req.query.board] scope=board일 때 보드 id
 * @param {string} [req.query.room] scope=room일 때 채팅방 id
 * @param {string} [req.query.school] scope=all일 때 학교 id
 * @param {string} [req.query.season] scope=all일 때 학기 id(보드 목록 화면과 같은 보드)
 * @param {"all"|"file"|"image"|"pdf"|"doc"|"sheet"|"slide"|"other"} [req.query.kind="all"]
 * @param {string} [req.query.q] 이름 검색
 * @param {string} [req.query.before] 이 시각보다 오래된 것(앞 쪽의 nextBefore)
 * @param {number} [req.query.limit=30]
 *
 * @param {Object[]} res.items
 * @param {string|null} res.nextBefore 다음 쪽이 없으면 null
 */
export const find = async (req, res) => {
  try {
    const { items, nextBefore, error } = await listMaterials({
      academyId: req.user.academyId,
      user: req.user,
      features: req.materialFeatures,
      query: textQuery(req.query),
    });
    if (error) return res.status(error.status).send({ message: error.message });
    return res.status(200).send({ items, nextBefore });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: SERVER_ERROR });
  }
};

/**
 * @memberof APIs.MaterialAPI
 * @function RMyResponses API
 * @description 내가 낸 활동 응답 목록(작성 화면의 「불러오기」). 응답마다 제목을 붙이고 제목·본문에서 찾는다.
 *
 * @param {"GET"} req.method
 * @param {"/materials/responses"} req.url
 * @param {"board"|"all"} req.query.scope
 * @param {string} [req.query.board] scope=board일 때 보드 id
 * @param {string} [req.query.school] scope=all일 때 학교 id
 * @param {string} [req.query.season] scope=all일 때 학기 id
 * @param {string} [req.query.q] 제목·본문 검색(낱말이 모두 든 응답)
 * @param {string} [req.query.before] 이 시각보다 오래된 것(앞 쪽의 nextBefore)
 * @param {number} [req.query.limit=30]
 *
 * @param {{ id: string, formId: string, formTitle: string, title: string, date: string, boardId: string, boardName: string }[]} res.items
 * @param {string|null} res.nextBefore 다음 쪽이 없으면 null
 */
export const findMyResponses = async (req, res) => {
  try {
    const { items, nextBefore, error } = await listMyResponses({
      academyId: req.user.academyId,
      user: req.user,
      features: req.materialFeatures,
      query: textQuery(req.query),
    });
    if (error) return res.status(error.status).send({ message: error.message });
    return res.status(200).send({ items, nextBefore });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: SERVER_ERROR });
  }
};

/**
 * @memberof APIs.MaterialAPI
 * @function RMaterialFileSignedUrl API
 * @description 자료 파일 내려받기 링크. 자료 id로 권한을 다시 확인한다.
 *
 * @param {"GET"} req.method
 * @param {"/materials/files/signed"} req.url
 * @param {string} req.query.id 목록의 자료 id
 * @param {"true"} [req.query.view] 미리보기용 주소(내려받기 강제 없음)
 *
 * @param {string} res.preSignedUrl
 * @param {string} [res.expiryDate] 내려받기 주소일 때만
 */
export const signFile = async (req, res) => {
  try {
    const { id, view } = textQuery(req.query);
    if (!id) return res.status(400).send({ message: FIELD_REQUIRED("id") });
    const { key, fileName, error } = await resolveMaterialFile({
      academyId: req.user.academyId,
      user: req.user,
      features: req.materialFeatures,
      id,
    });
    if (error) return res.status(error.status).send({ message: error.message });
    // view=true: 미리보기용으로 브라우저에서 바로 여는 주소. 권한 확인은 내려받기와 같다.
    if (view === "true") {
      return res.status(200).send({ preSignedUrl: signUrlForView(key, SIGNED_URL_SECONDS) });
    }
    const { preSignedUrl, expiryDate } = signUrl(key, fileName, SIGNED_URL_SECONDS);
    return res.status(200).send({ preSignedUrl, expiryDate });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: SERVER_ERROR });
  }
};

/**
 * @memberof APIs.MaterialAPI
 * @function DMaterialFile API
 * @description 자료함에서 파일 숨기기. 내가 올린 채팅 파일만.
 *
 * @param {"DELETE"} req.method
 * @param {"/materials/files"} req.url
 * @param {string} req.query.id 목록의 자료 id
 */
export const removeFile = async (req, res) => {
  try {
    const { id } = textQuery(req.query);
    if (!id) return res.status(400).send({ message: FIELD_REQUIRED("id") });
    const { error } = await hideMaterialFile({ academyId: req.user.academyId, user: req.user, id });
    if (error) return res.status(error.status).send({ message: error.message });
    return res.status(200).send({});
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: SERVER_ERROR });
  }
};
