/**
 * 학사 검색의 학교 표(#1220).
 * "우리 학원에 소속된 학교 목록"을 물으면 학사 검색에 학교 표가 없어, 학교 단위 사용자 명단(search_school_users)으로 답하며
 * 지금 학교 하나만 있다고 했다(아카데미 관리자 > 학교 목록 화면에는 2개). 학교 목록 화면 API(GET /schools)와 같은 범위로
 * 이 학원의 모든 학교를 둔다: 로그인한 사람은 누구나 학교 이름·아이디를 본다. 내가 속한 학교·지금 학교를 함께 적는다.
 */

import { School } from "../models/index.js";

export const SCHOOLS_TABLE = {
  name: "schools",
  description: "이 학원(아카데미)에 속한 학교 목록(학교 목록 화면과 같음). 학교 수·이름·아이디를 물으면 이 표.",
  columns: [
    { name: "id", type: "TEXT", comment: "학교 id" },
    { name: "school_name", type: "TEXT", comment: "학교 이름" },
    { name: "school_code", type: "TEXT", comment: "학교 아이디(주소에 쓰는 값)" },
    { name: "is_member", type: "INTEGER", comment: "내가 속한 학교면 1" },
    { name: "is_current", type: "INTEGER", comment: "지금 보고 있는 학교면 1" },
  ],
};

const idStr = (value) => String(value?._id ?? value ?? "");

/** 이 학원의 학교 행. load는 시험용. */
export const loadSchoolRows = async ({ academyId, user, school, cap = 200, load } = {}) => {
  const rows = load ? await load() : await School(academyId).find({}).select("_id schoolId schoolName").sort({ schoolName: 1 }).limit(cap).lean();
  const mine = new Set((user?.schools || []).map((one) => idStr(one.school)));
  const current = idStr(school);
  return rows.map((one) => ({
    id: idStr(one),
    school_name: one.schoolName || "",
    school_code: one.schoolId || "",
    is_member: mine.has(idStr(one)) ? 1 : 0,
    is_current: current && idStr(one) === current ? 1 : 0,
  }));
};
