/**
 * 기본 템플릿 「강의계획서 (한 학기)」. 칸 이름은 양식 안에서 겹치지 않는다(강의계획서는 칸 이름으로 값을 저장한다).
 * 아홉 주 과정은 양식 세트 「프로젝트 학교 방식 (고등)」에 담겨 있어 따로 두지 않는다.
 */
import { blank, createBlocks, head, text } from "./blocks.js";

const WEEKS = 17;
const input = (name, extra = {}) => ({ type: "input", data: { text: "" }, name, required: false, ...extra });
/** 이름 칸과 넓은 입력 칸 한 줄 */
const wide = (name, extra) => [head(name), input(name, { colSpan: 3, ...extra }), blank(), blank()];

export const SEMESTER_SYLLABUS_TITLE = "강의계획서 (한 학기)";
export const SEMESTER_SYLLABUS_DESCRIPTION = "수업 목표, 17주 계획, 평가 비율과 수행평가 기준을 적는 강의계획서";

export const buildSemesterSyllabus = () => {
  const { section, table } = createBlocks("sem");
  return {
    type: "syllabus",
    title: SEMESTER_SYLLABUS_TITLE,
    data: [
      section("수업 개요"),
      table({
        columns: [1, 2, 1, 2],
        rows: [
          [head("수강 대상"), input("수강 대상", { required: true }), head("교재"), input("교재")],
          wide("수업 소개", { required: true }),
          wide("수업 목표", { required: true }),
          wide("수업 방법"),
        ],
      }),
      section("주차별 계획"),
      table({
        columns: [1, 4, 3],
        rows: [[head("주차"), head("학습 내용"), head("활동과 과제")], ...Array.from({ length: WEEKS }, (_, i) => [text(`${i + 1}주차`, { align: "center" }), input(`${i + 1}주차 학습 내용`), input(`${i + 1}주차 활동과 과제`)])],
      }),
      section("평가 계획"),
      table({
        columns: [2, 1, 4, 1],
        rows: [
          [head("구분"), head("비율(%)"), head("평가 내용"), head("시기")],
          ...["지필평가", "수행평가 1", "수행평가 2", "수행평가 3"].map((name) => [text(name, { align: "center" }), input(`${name} 비율`), input(`${name} 내용`), input(`${name} 시기`)]),
        ],
      }),
      section("수행평가 기준"),
      table({
        columns: [2, 3, 3, 3],
        rows: [[head("평가 요소"), head("상"), head("중"), head("하")], ...[1, 2, 3].map((n) => [input(`평가 요소 ${n}`), ...["상", "중", "하"].map((level) => input(`평가 요소 ${n} 성취 수준 ${level}`))])],
      }),
      section("알아 둘 것"),
      table({ columns: [1, 5], rows: [[head("준비물"), input("준비물")], [head("약속"), input("약속")]] }),
    ],
  };
};
