import findSettings from "../defs/findSettings.tool.js";

describe("설정 찾기의 Altsis 밖 안내", () => {
  test("설정 찾기가 못 찾으면 Altsis 밖의 방법을 함께 준다", async () => {
    const result = await findSettings.handler({ userMessage: "Alter 답변 글씨 크기 좀 키워 줘" }, { query: "답변 글씨 크기" });
    expect(result.summary).toMatch(/글자 크기 설정이 없습니다/);
    expect(result.summary).toMatch(/Ctrl/);
    expect(result.summary).toMatch(/맞는 설정을 찾지 못했습니다/);
  });
});
