import changeSetting from "../defs/changeSetting.tool.js";
import findSettings from "../defs/findSettings.tool.js";
import { namedAiFeatures, onlyAiSwitch, wrongWholeAi } from "../lib/aiFeatureScope.js";
import { getSetting, matchSettings } from "../lib/settingsCatalog.js";

// #1027 2026-12-14 햇살중: 플랜 화면에서 "'이미지 생성' 기능을 꺼 줘"가 학교 AI 기능(학교 전체 Alter 중단) 카드가 됐다.
const ASKED =
  "지금 화면에서 ALT·SHIFT·CTRL 사용량과 AI 기능 9개 켜짐 상태, 사용할 AI 모델을 알려줘. 그리고 '이미지 생성' 기능을 꺼 줘. 저장 전에 확인 카드를 먼저 띄워 줘.";

describe("학원 AI 기능 스위치는 학교 AI 전체 설정이 아니다", () => {
  test("기능 이름을 말하면 잡고, 학교 AI 전체를 말하면 잡지 않는다", () => {
    expect(namedAiFeatures({ userMessage: ASKED })).toEqual(["이미지 생성", "AI 모델"]);
    expect(namedAiFeatures({ userMessage: "웹 검색만 꺼 줘" })).toEqual(["웹 검색"]);
    expect(namedAiFeatures({ userMessage: "외부 MCP 서버 꺼 줘" })).toEqual(["외부 MCP"]);
    expect(namedAiFeatures({ userMessage: "학교 AI 기능 꺼 줘, 이미지 생성도 안 되게" })).toEqual([]);
    expect(namedAiFeatures({ userMessage: "AI 기능 꺼 줘" })).toEqual([]);
    expect(wrongWholeAi(getSetting("school.aiEnabled"), { userMessage: ASKED })).toBe(true);
    expect(wrongWholeAi(getSetting("school.chatEnabled"), { userMessage: "이미지 생성 꺼 줘" })).toBe(false);
    expect(wrongWholeAi(getSetting("school.aiEnabled"), { userMessage: "학교 AI 기능 꺼 줘" })).toBe(false);
  });

  test("설정 찾기는 학교 AI 기능을 빼고 바꿀 수 없다고 알린다", async () => {
    const result = await findSettings.handler({ userMessage: ASKED }, { query: "AI 기능 이미지 생성" });
    expect(result.settings.map((s) => s.id)).not.toContain("school.aiEnabled");
    expect(result.summary).toMatch(/'이미지 생성'은 학원 Alter 기능 스위치라 Alter가 바꿀 수 없습니다.*AI 모델은 아카데미 관리자의 「플랜」/);
    expect(result.summary).toContain("아카데미 관리자가 「플랜」의 「Alter 기능」에서 켜고 끕니다");
  });

  test("맞는 설정이 없어도 켜는 곳과 지금 상태를 말한다(#3223 98~100묶음)", async () => {
    // 모델이 「공개」를 붙여 찾으면 활동 공개 설정이 잡혔다. 사용자 말로 본다.
    for (const [userMessage, query] of [["웹 검색 켜 줄 수 있어?", "공개 웹 검색"], ["웹 검색 어떻게 켜?", "웹 검색 활성화"]]) {
      const result = await findSettings.handler({ userMessage, academy: { webSearchEnabled: true } }, { query });
      expect(result.summary).toContain("'웹 검색'(지금 켜짐)은 학원 Alter 기능 스위치");
      expect(result.summary).toContain("학원 소유자가 아카데미의 「AI」에 있는 「Alter 기능」에서");
      expect(result.summary).not.toContain("찾지 못했습니다");
    }
  });

  test("다른 설정도 함께 말하면 그 설정을 찾는다", () => {
    expect(onlyAiSwitch({ userMessage: "학생 모드 켜 줘" }, matchSettings)).toBe(true);
    expect(onlyAiSwitch({ userMessage: "웹 검색은 두고 주간 표시 요일을 월~금으로 해 줘" }, matchSettings)).toBe(false);
    expect(onlyAiSwitch({ userMessage: "선택된 AI 모델이 뭐야?" }, matchSettings)).toBe(false);
  });

  test("설정 바꾸기도 학교 AI 전체를 끄는 카드를 만들지 않는다", async () => {
    const result = await changeSetting.propose({ userMessage: "이미지 생성만 꺼 줘" }, { setting: "school.aiEnabled", value: "끄기" });
    expect(result.error).toBe("INVALID_INPUT");
    expect(result.summary).toMatch(/'이미지 생성'은 학원 Alter 기능 스위치/);
    expect(result.pin).toBeUndefined();
  });
});
