import { changedEvaluation } from "./evaluationChanges";

test("서버 값과 다른 항목만 고른다", () => {
  expect(changedEvaluation({ 가: "글", 나: "A" }, { 가: "글", 나: "B" })).toEqual({ 나: "B" });
});

test("안 쓴 칸의 빈 글과 숫자의 글 모양은 고친 것이 아니다", () => {
  expect(changedEvaluation({ 가: null, 다: 85 }, { 가: "", 나: "", 다: "85", 라: undefined })).toEqual({});
  expect(changedEvaluation(undefined, { 가: "", 나: 0 })).toEqual({ 나: 0 });
});

test("지운 글은 빈 값으로 보낸다", () => {
  expect(changedEvaluation({ 가: "글", 나: 3 }, { 가: "", 나: null })).toEqual({ 가: "", 나: null });
});
