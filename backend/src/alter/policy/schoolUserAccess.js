/**
 * 학교 사용자 명단(이름·아이디·등급·학기 역할)을 읽을 수 있는 사람과, 명단에 적을 등급(#1159 P0-2).
 *
 * 화면 기준: 학교 상세 「사용자」 탭은 그 학교의 학교 관리자(아카데미 관리자 포함)만 연다.
 * 도구의 명단은 학기 역할·학년·반까지 적으므로 학교 관리자에게만 연다. 화면의 GET /users가 사람마다 보내는 항목은
 * utils/userVisibility.js가 따로 정한다(같은 학교 구성원에게는 고르기 항목만).
 * 다른 학교 소속은 아카데미 관리자 화면(관리자 › 사용자, isAdmin)에서만 보이므로 아카데미 관리자에게만 적는다.
 */

import { isSchoolManager } from "../../utils/schoolManager.js";

export const canReadSchoolUsers = (user, schoolId) => Boolean(user && schoolId) && isSchoolManager(user, schoolId);

export const seesOtherSchools = (user) => String(user?.auth || "") === "admin";

/**
 * 그 학교에서의 등급. 계정 등급(owner·admin)이 먼저고, 아니면 그 학교 소속 줄(schoolAuth)로 학교 관리자인지 본다.
 * @returns {"owner"|"admin"|"manager"|"member"}
 */
export const schoolLevelOf = (user, schoolId) => {
  const auth = String(user?.auth || "");
  if (auth === "owner" || auth === "admin") return auth;
  return isSchoolManager(user, schoolId) ? "manager" : "member";
};

/**
 * 학교 관리자 지정·해제(#1159 P0-3): 화면의 관리자 메뉴 「사용자」 학교 탭과 같은 기준이다.
 * 그 화면이 부르는 PUT /users/:_id/schools(users.updateSchool)는 isAdmin(아카데미 관리자)만 통과한다.
 * 학교 관리자는 명단을 읽을 수 있어도 다른 사람의 등급은 바꾸지 못한다(권한을 스스로 넓히지 않게).
 */
export const canChangeSchoolLevel = (user) => String(user?.auth || "") === "admin";
