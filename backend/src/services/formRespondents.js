/**
 * 활동 응답 대상 셈. altForms.js가 커서(파일 크기 기준선) 따로 둔다.
 */

import { AltSheetRow, User } from "../models/index.js";
import { submittedSheetRowFilter } from "../utils/sheetRowQuery.js";
import { isAccessListCustom, resolveFormMemberUsers } from "./altForms.js";

const boardRoleEntries = (board) => {
  const raw = board?.altBoardRole;
  if (!raw) return [];
  if (typeof raw.entries === "function") return [...raw.entries()];
  return Object.entries(raw);
};

/** 활동을 만든 사람, 보드를 만든 사람, 보드 운영자·작성자 */
const formStaffIds = (form, board) =>
  new Set([
    ...[form?.creator, board?.creator].filter(Boolean).map(String),
    ...boardRoleEntries(board).filter(([, role]) => role === "admin" || role === "writer").map(([oid]) => String(oid)),
  ]);

const GROUP_ROLES = ["teacher", "student", "parent"];

/** 보드가 그룹(교사·학생·학부모 전체)으로 연 사람 가운데 지금 그 역할로 등록된 사람. 학원 관리자는 뺀다. */
const groupMemberIds = async (academyId, board) => {
  // 문서의 parent 함수를 참으로 읽지 않는다
  const on = GROUP_ROLES.filter((role) => board?.members?.groups?.[role] === true);
  if (!on.length) return [];
  const { getBoardMembers } = await import("./boards.js");
  return (await getBoardMembers(academyId, board))
    .filter((member) => on.includes(member.role) && member.auth !== "admin")
    .map((member) => String(member.user));
};

/**
 * 활동에 응답해야 하는 사람(user _id 문자열). 양식 멤버를 따로 정했으면 그 멤버, 아니면 보드에서 응답자 역할,
 * 그렇게 고른 사람이 없으면 보드 멤버 중 작성자가 아닌 사람. 보드가 그룹으로 연 사람도 함께 센다. 멤버를 따로 정하지 않았으면 만든 사람과 보드
 * 운영자·작성자는 빠진다(할 일의 altForms.js owesForm과 같은 기준). 제출 현황 화면과 Alter가 같은 셈을 쓴다(#1246).
 */
export const formRespondentIds = async (academyId, form, board) => {
  const custom = isAccessListCustom(form?.members) || isAccessListCustom(form?.writers);
  const chosen =
    custom
      ? ((await resolveFormMemberUsers(academyId, form, board)) || []).map((member) => String(member?.user || ""))
      : boardRoleEntries(board)
          .filter(([, role]) => role === "respondent")
          .map(([oid]) => String(oid || ""));
  const staff = isAccessListCustom(form?.members) ? new Set() : formStaffIds(form, board);
  const ids = chosen.filter((oid) => oid && !staff.has(oid));
  const writers = new Set((board?.writers?.users || []).map((row) => String(row?.user || "")));
  const mayOwe = (oid) => oid && !writers.has(oid) && !staff.has(oid);
  const named = ids.length ? ids : (board?.members?.users || []).map((row) => String(row?.user || "")).filter(mayOwe);
  const grouped = custom ? [] : (await groupMemberIds(academyId, board)).filter(mayOwe);
  return [...new Set([...named, ...grouped])];
};

/**
 * 제출한 행을 대상 안·밖으로 나눈다. 사람마다 가장 늦게 낸 행 하나만 남긴다.
 * 제출 현황 화면·Alter 제출 현황·응답 요청 알림이 이 셈 하나를 같이 쓴다(#1159 40R: 화면은 대상 밖 제출을 버려
 * 「총 0명 중 0명 제출 / 모두 제출했습니다!」로 보였는데, Alter는 「대상 밖에서 1명이 냄」으로 답했다).
 */
export const tallyRows = (ids, rows) => {
  const idSet = new Set(ids);
  const latest = (map, key, row) => {
    const prev = map.get(key);
    if (!prev || new Date(row._submittedAt) > new Date(prev._submittedAt)) map.set(key, row);
  };
  const submitted = new Map();
  const outside = new Map();
  for (const row of rows || []) {
    const key = row?._respondent == null ? "" : String(row._respondent);
    if (key) latest(idSet.has(key) ? submitted : outside, key, row);
  }
  return { ids, submitted, outside, missingIds: ids.filter((oid) => !submitted.has(oid)) };
};

/** 활동 하나의 제출 셈: 대상(ids), 대상 안 제출(submitted), 대상 밖 제출(outside), 아직 안 낸 대상(missingIds). */
export const tallySubmissions = async (academyId, form, board) => {
  const ids = await formRespondentIds(academyId, form, board);
  const rows = await AltSheetRow(academyId)
    .find({ form: form._id, ...submittedSheetRowFilter(), _respondent: { $ne: null } })
    .select("_respondent _respondentId _respondentName _submittedAt")
    .lean();
  return tallyRows(ids, rows);
};

/**
 * 고른 사람(userIds) 가운데 이 활동을 아직 내지 않은 응답 대상. 응답 요청 알림을 받을 사람이다.
 * @returns {Promise<{ user: unknown, userId: string, userName: string }[]>}
 */
export const missingAmong = async (academyId, form, board, userIds) => {
  const { missingIds } = await tallySubmissions(academyId, form, board);
  const users = await User(academyId)
    .find({ _id: { $in: missingIds }, userId: { $in: userIds } })
    .select("_id userId userName")
    .lean();
  return users.map(({ _id, userId, userName }) => ({ user: _id, userId, userName }));
};
