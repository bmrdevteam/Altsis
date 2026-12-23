import i18n from "i18n";
import { DEFAULT_FEEDBACK_REQUEST, visibleMessageText } from "./formAiChatProtocol";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("보드 앱·AI 챗봇 문구", () => {
  test.each(["ko", "en"])("코드가 키로 찾는 이름이 사전에 있다 (%s)", (lng) => {
    const has = (key: string) => i18n.exists(key, { lng, fallbackLng: [] });
    ["request", "booking", "chat"].forEach((id) =>
      ["title", "text", "done"].forEach((part) => expect(has(`forms:app.tpl.${id}.${part}`)).toBe(true))
    );
    ["submission", "shared", "dashboard"].forEach((id) => expect(has(`forms:app.policy.${id}`)).toBe(true));
    ["use", "screen", "data", "files", "share"].forEach((id) => expect(has(`forms:app.tab.${id}`)).toBe(true));
  });

  test("한국어 문구는 전과 같은 글자", () => {
    expect(i18n.t("forms:app.tplExample", { title: i18n.t("forms:app.tpl.booking.title") })).toBe("자리 예약 예제");
    expect(i18n.t("forms:app.linked", { names: "requests" })).toBe("연결됨: requests");
    expect(i18n.t("forms:app.fileCount", { n: 2 })).toBe("파일 2개");
    expect(i18n.t("forms:app.importCheck", { title: "웹앱", policy: "submission", names: "없음" })).toBe(
      "가져오기 전 확인: 웹앱 · 권한 submission · 기록 없음. 이 앱의 기존 기록과 파일은 유지됩니다."
    );
    expect(i18n.t("forms:aiChat.tooLarge", { name: "a.pdf" })).toBe('"a.pdf" 파일이 너무 큽니다. (최대 10MB)');
    expect(i18n.t("forms:aiChat.turns", { n: 3 })).toBe("대화 3턴");
    expect(i18n.t("forms:aiChat.expandWith", { summary: "지침 · 자료 2" })).toBe("지침 · 자료 2 · 펼쳐서 보기");
  });

  test("AI에게 보내는 글과 첨부 표시는 화면 언어와 상관없이 같다", async () => {
    await i18n.changeLanguage("en");
    expect(DEFAULT_FEEDBACK_REQUEST).toBe("이 작성 중인 답을 루브릭에 맞게 피드백해 주세요.");
    expect(visibleMessageText("사진이에요 [첨부: a.png]", [{} as never])).toBe("사진이에요");
    expect(visibleMessageText("그대로 [첨부: a.png]")).toBe("그대로 [첨부: a.png]");
  });
});
