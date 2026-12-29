import findSettings from "../defs/findSettings.tool.js";

describe("설정 찾기의 Altsis 밖 안내", () => {
  test("설정 찾기가 못 찾으면 Altsis 밖의 방법을 함께 준다", async () => {
    const result = await findSettings.handler({ userMessage: "Alter 답변 글씨 크기 좀 키워 줘" }, { query: "답변 글씨 크기" });
    expect(result.summary).toMatch(/글자 크기 설정이 없습니다/);
    expect(result.summary).toMatch(/Ctrl/);
    expect(result.summary).toMatch(/맞는 설정을 찾지 못했습니다/);
  });
});

describe("설정이 아닌 값도 읽는다(#1356)", () => {
  const planScreen = {
    chatSnapshot: {
      items: [
        {
          title: "플랜",
          fields: {
            "화면 글자": "사용할 AI 모델\n자체 API 키 Google Gemini · gemini-3.5-flash-lite",
            "입력 칸": "자체 API 키 Google Gemini · gemini-3.5-flash-lite: 켜짐\n플랜 기본 모델: 꺼짐\nAI 모델: Gemini 3.5 Flash Lite (gemini-3.5-flash-lite)",
          },
        },
      ],
    },
  };

  test("플랜 화면에서 선택된 AI 모델을 물으면 화면 값과 학원 모델을 준다", async () => {
    const ctx = {
      userMessage: "우리 학교에서 지금 선택된 AI 모델이 뭐야?",
      pageContext: planScreen,
      academy: { aiProvider: "gemini", aiModel: "gemini-3.5-flash-lite" },
    };
    const result = await findSettings.handler(ctx, { query: "AI 모델" });
    expect(result.summary).toContain("「AI 모델: Gemini 3.5 Flash Lite (gemini-3.5-flash-lite)」");
    expect(result.summary).toContain("지금 쓰는 모델: Google Gemini · gemini-3.5-flash-lite");
    expect(result.summary).toContain("기능이 없다고 하지 말고");
    // 꺼진 고르기 칸은 지금 값이 아니다.
    expect(result.summary).not.toContain("플랜 기본 모델: 꺼짐");
  });

  test("모델을 묻지 않고 화면에도 없으면 덧붙이지 않는다", async () => {
    const result = await findSettings.handler({ userMessage: "답변 글씨 크기", academy: { aiProvider: "gemini" } }, { query: "답변 글씨 크기" });
    expect(result.summary).not.toContain("지금 쓰는 모델");
    expect(result.summary).not.toContain("지금 화면에 보이는 값");
  });
});

describe("따옴표 이름은 설정 말이 아니다(#1159 80R)", () => {
  test("「수행평가 결과 통지표」의 평가가 평가 권한 설정을 끌어오지 않고, 자료 값은 검색 표로 안내한다", async () => {
    const result = await findSettings.handler(
      { userMessage: "지금 이 화면 양식 목록(출력 탭)에서 「수행평가 결과 통지표」 양식의 문서 발급 설정을 알려 줘." },
      { query: "수행평가 결과 통지표 문서 발급 설정" }
    );
    expect(result.summary).toMatch(/맞는 설정을 찾지 못했습니다/);
    expect(result.summary).toMatch(/admin_forms 표 issue 열/);
  });
});
