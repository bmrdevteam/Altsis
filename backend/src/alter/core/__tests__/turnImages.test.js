import { turnImageNote, userTurnContent } from "../turnImages.js";

describe("첨부 사진을 이번 말과 함께 보낸다 (#731)", () => {
  test("사진이 없으면 글 그대로", () => {
    expect(userTurnContent("안녕", [])).toBe("안녕");
    expect(userTurnContent("안녕", [{ name: "빈 사진" }])).toBe("안녕");
  });

  test("앞 말의 사진이면 그렇다고 알린다", () => {
    expect(turnImageNote([{ data: "x", name: "안내문.png", carried: true }])).toContain("앞서 이 대화에 첨부한 사진 1장");
  });

  test("사진은 세 장까지", () => {
    const parts = userTurnContent("봐 줘", Array.from({ length: 5 }, (_, i) => ({ data: `d${i}`, name: `${i}.png` })));
    expect(parts.filter((p) => p.type === "image")).toHaveLength(3);
  });
});
