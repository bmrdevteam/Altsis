/**
 * 활동 응답 대상 셈. altForms.js가 커서(파일 크기 기준선) 따로 둔다.
 */

import { isAccessListCustom, resolveFormMemberUsers } from "./altForms.js";

const boardRoleEntries = (board) => {
  const raw = board?.altBoardRole;
  if (!raw) return [];
  if (typeof raw.entries === "function") return [...raw.entries()];
  return Object.entries(raw);
};

/**
 * 활동에 응답해야 하는 사람(user _id 문자열). 양식 멤버를 따로 정했으면 그 멤버, 아니면 보드에서 응답자 역할,
 * 그렇게 고른 사람이 없으면 보드 멤버 중 작성자가 아닌 사람. 제출 현황 화면과 Alter가 같은 셈을 쓴다(#1246).
 */
export const formRespondentIds = async (academyId, form, board) => {
  const chosen =
    isAccessListCustom(form?.members) || isAccessListCustom(form?.writers)
      ? ((await resolveFormMemberUsers(academyId, form, board)) || []).map((member) => String(member?.user || ""))
      : boardRoleEntries(board)
          .filter(([, role]) => role === "respondent")
          .map(([oid]) => String(oid || ""));
  const ids = chosen.filter(Boolean);
  if (ids.length) return ids;
  const writers = new Set((board?.writers?.users || []).map((row) => String(row?.user || "")));
  return (board?.members?.users || [])
    .map((row) => String(row?.user || ""))
    .filter((oid) => oid && !writers.has(oid));
};
