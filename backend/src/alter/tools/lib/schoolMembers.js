/**
 * 학기 없이 학교에서 여는 턴(core/place.js)에서 이름으로 사람을 찾는다. 학기 등록 대신 이 학교 소속 계정에서 찾는다.
 * 찾은 줄의 모양은 학기 등록과 같다({ user, userId, userName }).
 */
import { findParentAccountIds } from "../../../services/parentAccounts.js";
import { pickPerson } from "./directRecipients.js";
import { loadSchoolUserRows } from "./schoolUsers.js";

/** 이 학교 소속 계정. 학부모 전용 계정은 학교 구성원이 아니라 뺀다. */
export const loadSchoolMembers = async (ctx) => {
  const schoolId = ctx.school?._id || ctx.schoolId;
  if (!schoolId) return [];
  const { rows } = await loadSchoolUserRows(ctx, schoolId);
  const parents = await findParentAccountIds(ctx.academyId, rows);
  return rows.filter((row) => !parents.has(String(row._id))).map((row) => ({ user: row._id, userId: row.userId, userName: row.userName }));
};

/** findRecipient와 같은 답({ match, candidates, more }). 본인은 뺀다. */
export const findSchoolMember = async (ctx, query) => {
  const text = String(query || "").trim().slice(0, 40);
  if (!text) return { candidates: [] };
  const low = text.toLowerCase();
  const rows = (await loadSchoolMembers(ctx))
    .filter((row) => String(row.user) !== String(ctx.user?._id))
    .filter((row) => row.userId === text || String(row.userName || "").toLowerCase().includes(low));
  return pickPerson(rows, text);
};
