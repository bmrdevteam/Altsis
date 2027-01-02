/**
 * Alter 검색 — 여러 학생의 수강 학점을 한 명 기준과 전체 합으로 센다(#2646).
 *
 * 「2학년 학생들이 듣는 수업과 총 학점」의 결과가 수업 2행(3·2학점)이면 서버 합산이 5만 확정 값으로 줬다.
 * 한 명당 5학점인지 16명을 더한 80학점인지 알 길이 없어 답이 「총 5학점」이라고만 했다.
 * 결과 표는 수업별·학생별로 모양이 달라 그 표로는 셀 수 없다. 그래서 같은 FROM·WHERE의 수강 행을 학생마다 더한다.
 */

import { outerRowsText, readSqlShape } from "./alterSearchSqlShape.js";
import { ENROLLMENTS_TABLE } from "./alterSearchTables.js";

const round = (n) => Math.round(n * 1000) / 1000;

/**
 * @param {{ sql: string, loaded: Array<{ name: string, truncated?: boolean }>, runSelect: Function }} args loaded는 그 SQL이 읽은 표
 * @returns {Promise<null | { students: number, min: number, max: number, total: number }>}
 *   수강 표의 학점을 읽은 검색이 아니거나, 학생이 한 명이거나, 표를 일부만 읽었거나, 세지 못하면 null
 */
export const enrolledCredits = async ({ sql, loaded = [], runSelect }) => {
  const shape = readSqlShape(sql);
  const table = shape.outer.length === 1 ? shape.outer[0].tables.find((one) => one.name.toLowerCase() === "enrollments") : null;
  const rowsText = table && shape.timesNamed("point") ? outerRowsText(sql) : null;
  if (!rowsText || !loaded.length || loaded.some((one) => one.truncated)) return null;
  const col = (name) => `"${table.alias}"."${name}"`;
  try {
    // 다른 표와 이으면 수강 1건이 여러 행이 될 수 있어 수강 id로 한 번만 센다.
    const { rows } = await runSelect(`SELECT DISTINCT ${col("id")} AS id, ${col("student_id")} AS student, ${col("point")} AS credit ${rowsText}`, loaded);
    const byStudent = new Map();
    for (const row of rows || []) if (row.student) byStudent.set(row.student, (byStudent.get(row.student) || 0) + (Number(row.credit) || 0));
    if (byStudent.size < 2) return null;
    const sums = [...byStudent.values()];
    return { students: sums.length, min: round(Math.min(...sums)), max: round(Math.max(...sums)), total: round(sums.reduce((a, b) => a + b, 0)) };
  } catch {
    return null; // 덧붙이는 계산이다. 못 세면 검색 결과만 준다.
  }
};

/** 답이 쓸 줄. 한 명 기준이 먼저, 전체 합은 괄호(사용자가 정한 차례, 2027-01-02). */
export const creditLines = (credits) => {
  if (!credits) return [];
  const { students, min, max, total } = credits;
  const each = min === max ? `${min}학점` : `${min}~${max}학점`;
  return [
    `수강 학점(확정 계산): 한 명당 ${each}(학생 ${students}명 전체 ${total}학점). 수강 기록을 학생마다 더한 값입니다. 학생들의 총 학점을 물었으면 「한 명당 ${each}(${students}명 전체 ${total}학점)」 꼴 그대로 한 명 기준을 먼저, 전체 합은 바로 뒤 괄호 안에만 쓰세요(「전체 합계는 …」 문장을 따로 쓰지 않음). 「총 ${min === max ? min : total}학점」이라고만 쓰지 마세요.`,
  ];
};

/** 학점 칸의 이름: 표의 열 이름, 영어 별칭, 그 열의 설명(모델이 한글 별칭을 붙일 때). */
const CREDIT_NAMES = ["point", "credit", ENROLLMENTS_TABLE.columns.find((column) => column.name === "point").comment];
/** 학생별로 센 값이 있으면 결과 표의 학점 칸을 그대로 더한 합은 뺀다(수업 2행의 3+2=5가 확정 값으로 나가지 않게). */
export const withoutCreditSums = (stats, credits) =>
  credits ? stats.filter(({ column }) => !CREDIT_NAMES.some((name) => column.toLowerCase().includes(name))) : stats;
