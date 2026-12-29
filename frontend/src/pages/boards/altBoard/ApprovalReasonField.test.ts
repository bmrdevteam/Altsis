import { confirmDecisionReason } from "./ApprovalReasonField";
import { orphanAnswersOf } from "./OrphanAnswers";

test("의견 없이 반려하면 안내하고 멈춘다. 승인과 승인취소는 의견이 없어도 된다", () => {
  const alert = jest.spyOn(window, "alert").mockImplementation(() => undefined);
  expect(confirmDecisionReason("rejected", "  ")).toBe(false);
  expect(alert).toHaveBeenCalledTimes(1);
  expect(confirmDecisionReason("rejected", "날짜를 고쳐 주세요")).toBe(true);
  expect(confirmDecisionReason("approved", "")).toBe(true);
  expect(confirmDecisionReason("cancelled", "")).toBe(true);
  expect(alert).toHaveBeenCalledTimes(1);
  alert.mockRestore();
});

test("지운 문항의 답만 고르고, 파일·숫자·모르는 모양도 글로 보인다", () => {
  const data = {
    kept: "남은 문항",
    _quiz_score: 5,
    text: "예전 답",
    number: 0,
    empty: "",
    files: [{ key: "a/b.pdf", originalName: "동의서.pdf" }],
    map: { lat: 1, lng: 2 },
  };
  expect(orphanAnswersOf([{ _id: "kept" }], data)).toEqual([
    { key: "text", text: "예전 답" },
    { key: "number", text: "0" },
    { key: "files", text: "동의서.pdf" },
    { key: "map", text: '{"lat":1,"lng":2}' },
  ]);
  expect(orphanAnswersOf([], undefined)).toEqual([]);
});
