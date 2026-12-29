/**
 * 휴지통의 기록 양식을 완전히 지운다: 학생마다 그 항목의 값을 지우고, 모두 지운 뒤에 양식을 휴지통에서 뺀다.
 *
 * 전에는 양식을 먼저 빼고 updateMany로 data.<항목>을 $unset했다. data는 암호화되어 DB에는 그 칸이 없으므로
 * 아무것도 지워지지 않았고, 같은 이름으로 양식을 다시 만들면 옛 값이 되살아났다.
 * 중간에 실패하면 양식이 휴지통에 남아, 다시 누르면 남은 학생부터 이어 지운다.
 */

import _ from "lodash";
import { Archive } from "../models/Archive.js";
import { School } from "../models/School.js";
import { removeArchiveHistory } from "./archiveHistory.js";
import { changeArchive } from "./archiveStore.js";

/** 409: 완전 삭제를 시작한 기록 양식이라 복원할 수 없음 */
export const FORM_ARCHIVE_PURGING = "FORM_ARCHIVE_PURGING";

const PARALLEL = 10;

/** 한 학생 기록에서 그 항목만 지운다. 그사이 다른 항목이 저장됐으면 그 글을 남긴다(changeArchive). */
const removeLabel = (academyId, archiveId, label) =>
  changeArchive(academyId, archiveId, (data) => {
    if (!Object.prototype.hasOwnProperty.call(data, label)) return null;
    const { [label]: _removed, ...rest } = data;
    return rest;
  });

/**
 * @param {{ academyId: string, schoolId: unknown, label: string }} args
 * @returns {Promise<object|null>} 양식을 뺀 학교. 휴지통에 그 양식이 없으면 null
 */
export const purgeArchiveForm = async ({ academyId, schoolId, label }) => {
  // 지우는 동안 복원하면 일부 학생 값만 남은 양식이 된다. 표시해 두고 restoreFormArchive가 막는다.
  const marked = await School(academyId).findOneAndUpdate(
    { _id: schoolId, "deletedFormArchive.label": label },
    { $set: { "deletedFormArchive.$.purgingAt": new Date() }, $inc: { __v: 1 } }
  );
  if (!marked) return null;

  const archives = await Archive(academyId).find({ school: marked._id }).select("_id").lean();
  for (const chunk of _.chunk(archives, PARALLEL)) {
    await Promise.all(chunk.map((archive) => removeLabel(academyId, archive._id, label)));
  }
  // 지운 글이 이력에 남지 않게 한다.
  await removeArchiveHistory(academyId, marked._id, label);

  return School(academyId).findOneAndUpdate(
    { _id: marked._id },
    { $pull: { deletedFormArchive: { label } }, $inc: { __v: 1 } },
    { new: true }
  );
};

/**
 * 기록 양식에도 휴지통에도 없는 이름으로 남은 값을 센다(scripts/countLeftoverArchiveData.js). 읽기만 한다.
 * @param {AsyncIterable<{ data?: object }>} archives 한 학교의 기록 문서들
 * @param {{ formArchive?: Array<{ label: string }>, deletedFormArchive?: Array<{ label: string }> }} school
 * @returns {Promise<Map<string, number>>} 항목 이름 → 값이 남은 학생 수
 */
export const countLeftoverLabels = async (archives, school) => {
  const known = new Set([...(school.formArchive ?? []), ...(school.deletedFormArchive ?? [])].map((item) => item.label));
  const counts = new Map();
  for await (const archive of archives) {
    for (const label of Object.keys(archive.data ?? {})) {
      if (!known.has(label)) counts.set(label, (counts.get(label) ?? 0) + 1);
    }
  }
  return counts;
};
