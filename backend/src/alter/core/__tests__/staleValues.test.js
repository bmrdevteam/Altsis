import { staleValues } from "../staleValues.js";

test("고친 글에서 사라진 값이 다른 글에 남았으면 알린다", () => {
  const edits = [{ before: "비용 18,000원, 2027년 3월 26일(금)까지, 2학년", after: "비용 24,000원, 2027년 4월 2일(금)까지, 2학년" }];
  expect(staleValues(edits, "참가비는 18,000원. 2학년은 2027년 3월 26일에 갑니다.")).toEqual(["18,000원", "2027년 3월 26일"]);
  expect(staleValues(edits, "비용 24,000원")).toEqual([]);
});
