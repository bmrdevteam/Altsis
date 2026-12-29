/**
 * 학교 기록 양식(School.formArchive) 정의를 고칠 수 있는 사람(#1159 P0-1).
 *
 * 화면 기준: 학교 상세 「기록」 탭이 부르는 PUT /schools/:_id/formArchive 와
 * PUT /schools/:_id/deletedFormArchive/:label/restore 는 isAdManager(어느 학교든 학교 관리자) 다음에
 * requireSchoolManagerParam(그 학교의 학교 관리자, 아카데미 관리자 포함)을 거친다.
 * Alter 도구는 라우트 미들웨어를 거치지 않으므로 같은 판정을 여기서 다시 한다.
 */

import { hasAnySchoolManagerRole, isSchoolManager } from "../../utils/schoolManager.js";

/** isAdManager 짝: 어느 학교든 학교 관리자이거나 아카데미 관리자. */
export const canManageRecordForms = (user) => hasAnySchoolManagerRole(user);

/** requireSchoolManagerParam 짝: 그 학교의 학교 관리자(아카데미 관리자 포함). */
export const canManageRecordForm = (user, schoolId) =>
  Boolean(user && schoolId) && canManageRecordForms(user) && isSchoolManager(user, schoolId);
