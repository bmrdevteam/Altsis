/**
 * Alter 검색 — 학기 등록 행에 계정 등급(아카데미 관리자·매니저·멤버)을 붙인다.
 *
 * 2026-12-13 #967: "이 학교 교사 목록과 각자 권한"에 학기 역할만 보고 「모두 교사」라고 답해,
 * 관리자 등급 계정 5명의 권한을 줄여 전했다. 계정 등급은 사용자 관리 화면의 「등급」 열과 같은 값이다.
 * 학교 관리자에게만 채운다(사용자 관리 화면을 보는 사람). 그 밖에는 빈 값이다.
 */

import { User } from "../models/index.js";

export const ACCOUNT_GRADE_LABEL = { admin: "관리자", manager: "매니저", member: "멤버" };

const loadAuths = async (academyId, ids) =>
  User(academyId).find({ _id: { $in: ids } }).select("auth").lean();

/**
 * @param {string} academyId
 * @param {Promise<object[]>|object[]} rowsOrPromise registrations 행(user_id 포함)
 * @param {{ staff?: boolean, loadUsers?: Function }} opts
 */
export const withAccountGrade = async (academyId, rowsOrPromise, { staff = false, loadUsers = loadAuths } = {}) => {
  const rows = await rowsOrPromise;
  if (!staff || !rows.length) return rows.map((row) => ({ ...row, account_grade: "" }));
  const ids = [...new Set(rows.map((row) => row.user_id).filter(Boolean))];
  const users = ids.length ? await loadUsers(academyId, ids) : [];
  const auth = new Map((users || []).map((user) => [String(user._id), user.auth]));
  return rows.map((row) => ({ ...row, account_grade: ACCOUNT_GRADE_LABEL[auth.get(row.user_id)] || "" }));
};
