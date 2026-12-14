import changeSetting from "../defs/changeSetting.tool.js";
import findSettings from "../defs/findSettings.tool.js";
import { namedAiFeatures, wrongWholeAi } from "../lib/aiFeatureScope.js";
import { getSetting } from "../lib/settingsCatalog.js";

// #1027 2026-12-14 햇살중: 플랜 화면에서 "'이미지 생성' 기능을 꺼 줘"가 학교 AI 기능(학교 전체 Alter 중단) 카드가 됐다.
const ASKED =
  "지금 화면에서 ALT·SHIFT·CTRL 사용량과 AI 기능 9개 켜짐 상태, 사용할 AI 모델을 알려줘. 그리고 '이미지 생성' 기능을 꺼 줘. 저장 전에 확인 카드를 먼저 띄워 줘.";

describe("학원 AI 기능 스위치는 학교 AI 전체 설정이 아니다", () => {
  test("기능 이름을 말하면 잡고, 학교·학기 AI 전체를 말하면 잡지 않는다", () => {
    expect(namedAiFeatures({ userMessage: ASKED })).toEqual(["이미지 생성", "AI 모델"]);
    expect(namedAiFeatures({ userMessage: "웹 검색만 꺼 줘" })).toEqual(["웹 검색"]);
    expect(namedAiFeatures({ userMessage: "외부 MCP 서버 꺼 줘" })).toEqual(["외부 MCP"]);
    expect(namedAiFeatures({ userMessage: "학교 AI 기능 꺼 줘, 이미지 생성도 안 되게" })).toEqual([]);
    expect(namedAiFeatures({ userMessage: "AI 기능 꺼 줘" })).toEqual([]);
    expect(wrongWholeAi(getSetting("school.aiEnabled"), { userMessage: ASKED })).toBe(true);
    expect(wrongWholeAi(getSetting("season.aiEnabled"), { userMessage: "이미지 생성 꺼 줘" })).toBe(true);
    expect(wrongWholeAi(getSetting("school.chatEnabled"), { userMessage: "이미지 생성 꺼 줘" })).toBe(false);
    expect(wrongWholeAi(getSetting("school.aiEnabled"), { userMessage: "학교 AI 기능 꺼 줘" })).toBe(false);
  });

  test("설정 찾기는 학교 AI 기능을 빼고 바꿀 수 없다고 알린다", async () => {
    const result = await findSettings.handler({ userMessage: ASKED }, { query: "AI 기능 이미지 생성" });
    expect(result.settings.map((s) => s.id)).not.toContain("school.aiEnabled");
    expect(result.summary).toMatch(/'이미지 생성', 'AI 모델'은 학원 Alter 기능 스위치라 Alter가 바꿀 수 없습니다/);
    expect(result.summary).toMatch(/플랜 화면의 'AI 기능'/);
  });

  test("설정 바꾸기도 학교 AI 전체를 끄는 카드를 만들지 않는다", async () => {
    const result = await changeSetting.propose({ userMessage: "이미지 생성만 꺼 줘" }, { setting: "school.aiEnabled", value: "끄기" });
    expect(result.error).toBe("INVALID_INPUT");
    expect(result.summary).toMatch(/'이미지 생성'은 학원 Alter 기능 스위치/);
    expect(result.pin).toBeUndefined();
  });
});
