/**
 * 학사 검색에서 학교 화면 밖(아카데미 관리)의 표: 관리자 양식(#1242), 학원의 학교 목록(#1220).
 * 검색 목록(alterSearchCatalog.js)은 줄 수 상한에 닿아 있어 표 정의와 읽기는 각 파일에 두고 여기서 묶는다.
 */

import { ADMIN_FORMS_TABLE, loadAdminFormRows } from "./alterSearchAdminForms.js";
import { searchTimeColumns } from "./alterSearchSql.js";
import { SCHOOLS_TABLE, loadSchoolRows } from "./alterSearchSchools.js";

/** @param {Function} spec 검색 표 정의 함수(searchTableSpec) */
export const academyTableSpecs = (spec, { academyId, user, school, zone }) => [
  // 양식 목록 화면의 시간표·강의계획서·출력 틀. 학교 관리자만 행이 있다.
  spec(ADMIN_FORMS_TABLE.name, ADMIN_FORMS_TABLE.description, searchTimeColumns(ADMIN_FORMS_TABLE.columns, zone), () => loadAdminFormRows({ academyId, user, zone })),
  // 학교 목록 화면 API처럼 누구나 학교 이름·아이디를 본다.
  spec(SCHOOLS_TABLE.name, SCHOOLS_TABLE.description, SCHOOLS_TABLE.columns, () => loadSchoolRows({ academyId, user, school })),
];
