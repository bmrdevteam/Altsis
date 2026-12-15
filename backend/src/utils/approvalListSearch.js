/**
 * 결재 보기 검색에서 긴 글 칸(기안문 등)을 DB에서 찾는다.
 *
 * 응답 한 건의 대부분은 기안문 본문이다(붙여 넣은 이미지가 base64로 들어 있으면 수십 KB).
 * 키워드·항목 필터가 있을 때 응답 전부를 본문까지 받아 서버에서 훑으면, 요청마다
 * 양식 전체(별무리 결재 양식 약 24MB)를 DB에서 꺼내야 했다.
 * 긴 글 칸은 DB에서 정규식으로 맞는 행 id만 받고, 나머지 칸은 짧으니 그대로 받아 JS로 거른다.
 * 긴 글 칸 값은 문자열이라 `readable(value).toLowerCase().includes(kw)`와 대소문자 무시 정규식이 같은 결과를 낸다.
 */
import { approvalListDataFieldIds } from "./sheetApprovalList.js";

/** 값이 길어질 수 있는 글 칸 */
export const LONG_TEXT_FIELD_TYPES = new Set(["textarea", "docResponse"]);

/** 목록 칸만 받을 때 늘 받는 행 정보 */
const LIST_ROW_KEYS = ["_respondent", "_respondentId", "_respondentName", "_submittedAt", "createdAt", "isDraft"];

const idOf = (field) => String(field?._id ?? "");

export const escapeRegExp = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * DB에서 찾을 긴 글 칸 id. 목록에 쓰는 칸(제목 후보)은 어차피 받으므로 뺀다.
 * @param {object[]} searchFields - 보는 사람에게 보이고 검색 대상인 칸 (content 제외)
 * @param {object[]} fields - 양식 전체 칸
 */
export function dbSearchedLongTextIds(searchFields = [], fields = []) {
  const listIds = new Set(approvalListDataFieldIds(fields));
  return searchFields
    .filter((f) => LONG_TEXT_FIELD_TYPES.has(f.type))
    .map(idOf)
    .filter((id) => id && !listIds.has(id));
}

/** 양식 칸 중 긴 글 칸 id (보는 사람과 상관없이, 받지 않을 칸을 고르는 데 쓴다) */
const allLongTextIds = (fields = []) =>
  fields.filter((f) => LONG_TEXT_FIELD_TYPES.has(f.type)).map(idOf).filter(Boolean);

/**
 * 결재 목록 조회의 DB 투영.
 * - 검색·항목 필터가 없으면 목록 칸만 받는다.
 * - 있으면 긴 글 칸(목록 칸 제외)만 빼고 받는다. 긴 글 칸은 matchLongTextRowIds로 DB에서 찾는다.
 */
export function approvalListProjection(fields = [], { searching = false } = {}) {
  if (!searching) {
    return {
      ...Object.fromEntries(LIST_ROW_KEYS.map((k) => [k, 1])),
      ...Object.fromEntries(approvalListDataFieldIds(fields).map((id) => [`data.${id}`, 1])),
    };
  }
  const listIds = new Set(approvalListDataFieldIds(fields));
  const skip = allLongTextIds(fields).filter((id) => !listIds.has(id));
  return skip.length ? Object.fromEntries(skip.map((id) => [`data.${id}`, 0])) : undefined;
}

/** 한 글자 이상 검색어 → 대소문자 무시 정규식 조건 (긴 글 칸 여럿 중 하나라도) */
export function longTextMatchCondition(fieldIds, needle) {
  const text = String(needle || "").trim();
  if (!text || fieldIds.length === 0) return null;
  const regex = { $regex: escapeRegExp(text), $options: "i" };
  return {
    $or: fieldIds.flatMap((id) => [{ [`data.${id}`]: regex }, { [`data.${id}.value`]: regex }]),
  };
}

/**
 * 긴 글 칸에서 검색어가 나오는 행 id를 DB에서 찾는다.
 * @param {(query: object) => Promise<{ _id: any }[]>} findIds - 조건에 맞는 행의 _id만 돌려주는 함수
 * @param {object} baseQuery - 권한 범위 조건
 * @param {object} opts - { q, textFilters } (parseApprovalListQuery 결과)
 * @param {string[]} longIds - dbSearchedLongTextIds 결과
 * @returns {Promise<{ keyword: Set<string> | null, fields: Record<string, Set<string>> }>}
 */
export async function matchLongTextRowIds(findIds, baseQuery, { q = "", textFilters = {} } = {}, longIds = []) {
  const toSet = (rows) => new Set(rows.map((r) => String(r._id)));
  const lookup = async (ids, needle) => {
    const cond = longTextMatchCondition(ids, needle);
    return cond ? toSet(await findIds({ $and: [baseQuery, cond] })) : null;
  };
  const filterKeys = Object.keys(textFilters || {}).filter(
    (key) => longIds.includes(key) && String(textFilters[key] || "").trim()
  );
  const [keyword, ...filterSets] = await Promise.all([
    lookup(longIds, q),
    ...filterKeys.map((key) => lookup([key], textFilters[key])),
  ]);
  return {
    keyword,
    fields: Object.fromEntries(filterKeys.map((key, i) => [key, filterSets[i]])),
  };
}
