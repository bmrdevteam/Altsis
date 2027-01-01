import { approvalInsteadOfBoard } from "./outsideApprovalPath";

test("들어갈 수 없는 보드의 응답 주소는 결재 창으로 간다", () => {
  const to = "/boards?approvalBoard=b1&approval=r1#todos";
  expect(approvalInsteadOfBoard(403, "b1", "?sheet=f1&row=r1")).toBe(to);
  expect(approvalInsteadOfBoard(403, "b1", "?approval=r1")).toBe(to);
});

test("응답이 없는 주소와 다른 오류는 그대로 알린다", () => {
  expect(approvalInsteadOfBoard(403, "b1", "?sheet=f1")).toBeNull();
  expect(approvalInsteadOfBoard(404, "b1", "?sheet=f1&row=r1")).toBeNull();
  expect(approvalInsteadOfBoard(undefined, "b1", "?row=r1")).toBeNull();
});
