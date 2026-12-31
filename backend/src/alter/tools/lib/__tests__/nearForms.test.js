/** 과목으로 부른 과제: 꼭 맞는 양식 이름이 아니어도 보드나 가까운 활동을 준다. */
import { nearForms } from "../nearForms.js";

const fold = (value) => String(value || "").replace(/\s+/g, "").toLowerCase();
const pair = (title, id, name) => ({ form: { title }, board: { _id: id, name } });
const PAIRS = [
  pair("생태계 관찰 보고서", "b1", "과학"),
  pair("실험실 안전 서약", "b1", "과학"),
  pair("모둠 자료 조사 계획서", "b2", "창의융합 프로젝트"),
  pair("시 낭송 녹음", "b3", "국어"),
];
const titles = (rows) => rows.map((row) => row.form.title);

test("과목 이름이 보드 하나와 맞으면 그 보드의 활동을 모두 준다", () => {
  expect(titles(nearForms(PAIRS, ["2-1", "과학", "과제"], fold))).toEqual(["생태계 관찰 보고서", "실험실 안전 서약"]);
  expect(titles(nearForms(PAIRS, ["과학", "관찰", "과제"], fold))).toHaveLength(2);
});

test("보드가 둘이거나 다른 보드의 활동이 더 가까우면 많이 겹치는 것만 알린다", () => {
  expect(nearForms(PAIRS, ["과학", "창의융합"], fold)).toHaveLength(3);
  expect(titles(nearForms(PAIRS, ["과학", "낭송", "녹음"], fold))).toEqual(["시 낭송 녹음"]);
});

test("겹치는 말이 없으면 빈 채로 둔다", () => {
  expect(nearForms(PAIRS, ["수학여행"], fold)).toEqual([]);
});
