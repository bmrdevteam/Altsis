/**
 * 관리자 양식(Form: 시간표·강의계획서·출력·문서 양식)을 다룰 수 있는지. 화면 API와 같은 규칙이다:
 * routes/forms.js의 isAdManager(학교 관리자 역할이 하나라도 있음)와 requireFormSchoolManager(양식에 학교가 있으면 그 학교 관리자).
 * Alter는 컨트롤러를 직접 부르므로 라우트 미들웨어를 거치지 않는다. 그래서 카드를 만들 때와 누를 때 이것으로 다시 본다.
 */

import { hasAnySchoolManagerRole, isSchoolManager } from "../../utils/schoolManager.js";

/** 관리자 양식 목록을 다룰 수 있는 사람인가. */
export const canManageAdminForms = (user) => Boolean(user) && hasAnySchoolManagerRole(user);

/** 이 양식 하나를 고치거나 복사·보관할 수 있는가. */
export const canManageAdminForm = (user, form) => {
  if (!canManageAdminForms(user) || !form) return false;
  return !form.school || isSchoolManager(user, form.school);
};
