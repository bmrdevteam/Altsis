import writeDocument from "../defs/writeDocument.tool.js";

// 2026-12-19 피클 #2147: 「웹 문서(HTML)로 만들어 줘」가 글 문서 카드(실행하기 없음)로 나왔다.
describe("HTML로 달라는 말은 웹 문서", () => {
  const userMessage = "간단한 시간표 안내 웹페이지 초안을 웹 문서(HTML)로 만들어 줘. 제목은 「68R 시간표 안내」.";

  test("글 문서로 쓰면 한 번 돌려보내 웹 앱 도구로 가게 한다", async () => {
    const ctx = { userMessage, turnFacts: {} };
    const first = await writeDocument.handler(ctx, { title: "68R 시간표 안내", content: "# 시간표 안내\n\n1교시 국어" });
    expect(first.redo).toBe(true);
    expect(first.summary).toContain("make_web_app");
    const again = await writeDocument.handler(ctx, { title: "68R 시간표 안내", content: "# 시간표 안내\n\n1교시 국어" });
    expect(again.draft?.docType).toBe("general");
  });

  test("HTML을 말하지 않았거나, 본문이 HTML을 다루면 그대로 글 문서", async () => {
    const plain = await writeDocument.handler({ userMessage: "시간표 안내문 써 줘", turnFacts: {} }, { title: "안내", content: "# 안내\n\n1교시 국어" });
    expect(plain.draft?.docType).toBe("general");
    const about = await writeDocument.handler({ userMessage: "HTML 기초 수업 자료 써 줘", turnFacts: {} }, { title: "HTML 기초", content: "# HTML 기초\n\n태그를 배웁니다." });
    expect(about.draft?.docType).toBe("general");
  });
});
