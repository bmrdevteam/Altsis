import { savedCardText } from "../historyText.js";

test("사용자가 카드를 눌러 저장한 답만 모은다", () => {
  const history = [
    { role: "assistant", content: "「상담」 저장\n[확인 카드: 사용자가 눌러 반영함]" },
    { role: "assistant", content: "「회의」 카드\n[확인 카드: 사용자가 취소함, 반영되지 않음]" },
    { role: "user", content: "[확인 카드: 사용자가 눌러 반영함]" },
  ];
  expect(savedCardText(history)).toContain("상담");
  expect(savedCardText(history)).not.toContain("회의");
  expect(savedCardText(undefined)).toBe("");
});
