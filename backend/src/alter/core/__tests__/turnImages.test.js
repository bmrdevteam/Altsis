import { carriedImagesApply, turnImageNote, userTurnContent } from "../turnImages.js";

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

describe("앞 사진과 지금 화면(#812)", () => {
  test("지금 화면을 묻고 사진을 말하지 않으면 앞 사진을 싣지 않는다", () => {
    expect(carriedImagesApply("이 화면 과학실 시간표에서 수요일 비는 교시 알려줘")).toBe(false);
    expect(carriedImagesApply("아까 사진에서 1번 문제 풀어줘")).toBe(true);
    expect(carriedImagesApply("2번도 풀어줘")).toBe(true);
    const img = { data: "AAA", mimeType: "image/png", name: "a.png", carried: true };
    expect(userTurnContent("이 화면 표 요약해 줘", [img])).toBe("이 화면 표 요약해 줘");
    const now = { ...img, carried: false };
    expect(Array.isArray(userTurnContent("이 화면 표 요약해 줘", [now]))).toBe(true);
  });
  test("앞 사진 안내에는 화면이 아니라고 적는다", () => {
    expect(turnImageNote([{ name: "a.png", data: "AAA", carried: true }])).toContain("지금 화면이 아니니");
  });
});
