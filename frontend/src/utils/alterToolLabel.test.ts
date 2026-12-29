import i18n from "i18n";
import { skillName } from "layout/navbar/alterUi/draftLabels";
import { aiFeatureName } from "pages/admin/schools/tab/dashboardFormat";
import { skillWarningLabel } from "pages/settings/tab/skillSettingsModel";
import { alterToolLabel, routineRunTools } from "./alterToolLabel";
import { storageCategoryLabel } from "./storageCategoryLabel";

/** 서버가 준 한국어 이름표: 한국어 화면은 그대로, 영어 화면은 키로 사전을 찾는다. */
describe("서버 이름표를 화면 언어로", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  test("한국어 화면은 서버가 준 글 그대로다", () => {
    expect(alterToolLabel("get_my_todos", "내 할 일")).toBe("내 할 일");
    expect(alterToolLabel("get_my_todos", "서버가 바꾼 이름")).toBe("서버가 바꾼 이름");
    expect(alterToolLabel("get_my_todos")).toBe("내 할 일");
    expect(alterToolLabel("no_such_tool")).toBe("no_such_tool");
    expect(routineRunTools({ toolNames: ["get_my_todos"], toolLabels: ["내 할 일"] })).toEqual(["내 할 일"]);
    expect(routineRunTools({ toolNames: ["get_my_todos"] })).toEqual(["get_my_todos"]);
    expect(storageCategoryLabel("chat", "채팅 파일")).toBe("채팅 파일");
    expect(skillWarningLabel("hide", "사용자에게 숨기라는 말")).toBe("사용자에게 숨기라는 말");
    expect(aiFeatureName("agent", "Alter 에이전트")).toBe("Alter 에이전트");
    expect([skillName("chat"), skillName("agent")]).toEqual(["챗봇", "에이전트"]);
  });

  test("영어 화면은 키로 찾은 이름이고, 모르는 키는 서버 글 그대로다", async () => {
    await i18n.changeLanguage("en");
    expect(alterToolLabel("get_my_todos", "내 할 일")).toBe(i18n.t("owner:audit.tool.get_my_todos"));
    expect(alterToolLabel("get_my_todos", "내 할 일")).not.toBe("내 할 일");
    expect(alterToolLabel("no_such_tool", "새 도구")).toBe("새 도구");
    expect(alterToolLabel("no_such_tool")).toBe("no_such_tool");
    expect(routineRunTools({ toolNames: ["get_my_todos", "get_my_todos"], toolLabels: ["내 할 일"] })).toEqual([
      i18n.t("owner:audit.tool.get_my_todos"),
    ]);
    expect(routineRunTools({ toolLabels: ["내 할 일"] })).toEqual(["내 할 일"]);
    expect(storageCategoryLabel("chat", "채팅 파일")).toBe("Chat files");
    expect(storageCategoryLabel("brandNew", "새 분류")).toBe("새 분류");
    expect(storageCategoryLabel(undefined, "채팅 파일")).toBe("채팅 파일");
    expect(skillWarningLabel("hide", "사용자에게 숨기라는 말")).toBe(i18n.t("settings:skill.warning.hide"));
    expect(skillWarningLabel("brandNew", "새 경고")).toBe("새 경고");
    expect(aiFeatureName("agent", "Alter 에이전트")).toBe("Alter agent");
    expect(aiFeatureName("brand_new", "새 기능")).toBe("새 기능");
    expect([skillName("chat"), skillName("agent")]).toEqual(["Chatbot", "Agent"]);
    expect(i18n.t("owner:plans.fileCountOne", { n: 1 })).toBe("1 file");
    expect(i18n.t("owner:plans.fileCountMany", { n: 2 })).toBe("2 files");
  });
});
