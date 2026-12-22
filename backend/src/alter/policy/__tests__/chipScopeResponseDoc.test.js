import { lockedChipRefusal } from "../chipScope.js";

// 2026-12-22 피클 #2407: 응답 화면 「응답」 칩으로 「표의 빈 칸을 채워 문서 초안을 작성해 줘」라고 하면
// 문서 초안(document-draft)의 말로 보아 「응답 스킬로 제한된 대화」라고 거절했다. 응답의 문서 칸을 채우는 것은 이 칩의 일이다.
describe("응답 칩: 문서 칸 채우기는 칩의 일", () => {
  test("빈 칸을 채워 문서 초안을 써 달라는 말은 막지 않는다", async () => {
    const message = "이 표의 빈 칸을 채워 문서 초안을 작성해 줘. 제목은 「12월 시험 시간표」, 1교시는 국어, 2교시는 수학, 3교시는 영어야.";
    expect(await lockedChipRefusal({ skillId: "form-response-draft", message })).toBeNull();
  });

  test("웹 검색은 여전히 막는다", async () => {
    const refusal = await lockedChipRefusal({ skillId: "form-response-draft", message: "인터넷에서 최신 뉴스 검색해서 문서 초안 써 줘" });
    expect(refusal?.reasonCode).toBe("CHIP_SCOPE");
  });
});
