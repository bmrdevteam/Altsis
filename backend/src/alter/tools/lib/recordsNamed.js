/**
 * 말에 이름이 나온 학교 기록 항목. 항목 이름은 학교가 짓는 것이라 낱말 목록으로는 알 수 없다: 새로 만든 항목의 기록 수를 물으니
 * 리마인더·일정·활동에서 찾고 「0건」이라고 답했다(2026-12-31 피클 126묶음). 이름만 맞춘다. 읽어도 되는지는 get_student_records가 정한다.
 */

import { isPiiArchiveLabel } from "../../../services/alterSearchCatalog.js";

const RECORD = "기록";
/** 이보다 짧은 이름(「상담」)은 기록이라고 말했을 때만 항목 이름으로 본다. */
const CLEAR_CHARS = 4;
const bare = (text) => String(text || "").replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();

export const labelsIn = (message, items = []) => {
  const said = bare(message);
  const labels = items.map((item) => String(item?.label || "")).filter((label) => bare(label).length >= 2 && !isPiiArchiveLabel(label));
  return labels.filter((label) => said.includes(bare(label)) && (bare(label).length >= CLEAR_CHARS || said.includes(RECORD)));
};

/** 항목 이름과 「기록」을 뺀 말. 「기록이 몇 건이야?」의 기록은 적어 달라는 말이 아니다. */
export const withoutRecordNames = (message, labels = []) =>
  labels.length ? [...labels, RECORD].reduce((text, word) => text.replaceAll(word, " "), String(message)) : message;

const loadItems = async ({ academyId, schoolId }) => {
  const { School } = await import("../../../models/index.js");
  return (await School(academyId).findById(schoolId).select("formArchive").lean())?.formArchive || [];
};

/** @returns {Promise<string[]>} 찾지 못하거나 읽지 못하면 빈 배열 */
export const recordsNamed = async (ctx = {}, message = "") => {
  const schoolId = ctx.school?._id;
  if (!ctx.academyId || !schoolId || !message) return [];
  try {
    return labelsIn(message, await (ctx.loadRecordItems || ctx.deps?.loadRecordItems || loadItems)({ academyId: ctx.academyId, schoolId }));
  } catch {
    return [];
  }
};
