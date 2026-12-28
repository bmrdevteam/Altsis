/**
 * 교과목 항목(교과목의 다국어 이름 등) 읽기와 저장. 학교 관리 > 학기 > 「교과목」과 출력 양식 편집기가 부른다.
 */
import { logger } from "../log/logger.js";
import { FIELD_INVALID, __NOT_FOUND } from "../messages/index.js";
import { fail } from "../messages/sentences.js";
import { School } from "../models/index.js";
import { applySubjectItems, readSubjectItems, subjectItemsInputError } from "../utils/subjectItems.js";

/** 두 사람이 함께 저장할 때 다시 읽고 입히는 횟수 */
const TRIES = 5;

const load = (academyId, _id) => School(academyId).findById(_id).select("subjectItems").lean();

/**
 * @memberof APIs.SchoolAPI
 * @function RSchoolSubjectItems API
 * @description 교과목 항목 조회 API
 *
 * @param {Object} req
 * @param {"GET"} req.method
 * @param {"/schools/:_id/subjectItems"} req.url
 * @param {Object} req.user - "admin"|"manager"
 *
 * @param {Object} res
 * @param {{ labels: string[], names: object[] }} res.subjectItems
 */
export const findSubjectItems = async (req, res) => {
  try {
    const school = await load(req.user.academyId, req.params._id);
    if (!school) return res.status(404).send({ message: __NOT_FOUND("school") });
    return res.status(200).send({ subjectItems: readSubjectItems(school.subjectItems) });
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};

/**
 * @memberof APIs.SchoolAPI
 * @function USchoolSubjectItems API
 * @description 교과목 항목 수정 API. 바꿀 것만 보낸다.
 *
 * @param {Object} req
 * @param {"PUT"} req.method
 * @param {"/schools/:_id/subjectItems"} req.url
 * @param {Object} req.user - "admin"|"manager"
 * @param {Object} req.body
 * @param {string[]} [req.body.labels] - 항목 이름 전체. 빠진 항목은 값까지 지운다
 * @param {{ from: string, to: string }} [req.body.rename] - 항목 이름 바꾸기
 * @param {{ column: string, name: string, values: { label: string, value: string }[] }[]} [req.body.names] - 값을 바꿀 교과목
 *
 * @param {Object} res
 * @param {{ labels: string[], names: object[] }} res.subjectItems
 *
 * @throws {}
 * | status | message          | description                       |
 * | :----- | :--------------- | :-------------------------------- |
 * | 400    | {FIELD}_INVALID  | 항목 이름·값이 잘못됨              |
 * | 404    | SCHOOL_NOT_FOUND | if school is not found            |
 */
export const updateSubjectItems = async (req, res) => {
  try {
    const { academyId } = req.user;
    const { labels, rename, names } = req.body;
    const bad = subjectItemsInputError({ labels, rename, names });
    if (bad) return res.status(400).send({ message: FIELD_INVALID(bad) });

    // 읽은 뒤 다른 사람이 저장했으면(rev가 다르면) 새 값 위에 다시 입힌다.
    for (let i = 0; i < TRIES; i += 1) {
      const school = await load(academyId, req.params._id);
      if (!school) return res.status(404).send({ message: __NOT_FOUND("school") });
      const next = applySubjectItems(school.subjectItems, { labels, rename, names });
      if (next.error) return res.status(400).send({ message: FIELD_INVALID(next.error) });
      const rev = school.subjectItems?.rev ?? null;
      const { matchedCount } = await School(academyId).updateOne(
        { _id: school._id, "subjectItems.rev": rev },
        { $set: { subjectItems: { ...next, rev: (rev || 0) + 1 } } }
      );
      if (matchedCount) return res.status(200).send({ subjectItems: next });
    }
    throw new Error(`subject items: ${TRIES} concurrent writes`);
  } catch (err) {
    logger.error(err.message);
    return fail(res, 500, "serverError");
  }
};
