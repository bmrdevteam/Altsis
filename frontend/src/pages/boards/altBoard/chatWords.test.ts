import i18n from "i18n";
import { chatAlterLabel } from "./boardAlterContext";
import { IMAGE_MESSAGE_CONTENT } from "./boardChatFormat";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("보드 채팅 문구", () => {
  test("한국어 문구는 전과 같은 글자", () => {
    expect(i18n.t("boards:chat.memberCount", { n: 12 })).toBe("멤버 12");
    expect(i18n.t("boards:chat.memberCountParen", { n: 12 })).toBe("멤버 (12)");
    expect(i18n.t("boards:chat.newBelow", { n: 3 })).toBe("새 메시지 3개 ↓");
    expect(i18n.t("boards:chat.typing", { names: "김별, 이솔" })).toBe("김별, 이솔님이 입력 중...");
    expect(i18n.t("boards:chat.dmStart", { name: "김별" })).toBe("김별님과의 대화를 시작하세요!");
    expect(i18n.t("boards:chat.dmPlaceholder", { name: "김별" })).toBe("김별님에게 메시지 보내기...");
    expect(i18n.t("boards:chat.thread.count", { n: 4 })).toBe("답글 4개");
    expect(i18n.t("boards:chat.room.deleteConfirm", { name: "기획팀" })).toBe(
      "「기획팀」을 지울까요? 멤버 모두 이 방을 더 볼 수 없습니다."
    );
    expect(i18n.t("boards:chat.messageTo", { name: "김별" })).toBe("김별에게 메시지");
  });

  test("저장되는 값과 Alter 화면 이름은 화면 언어와 상관없이 같다", async () => {
    await i18n.changeLanguage("en");
    expect(IMAGE_MESSAGE_CONTENT).toBe("[이미지]");
    expect(chatAlterLabel("과학", "전체 채팅")).toBe("과학 · 전체 채팅");
    expect(chatAlterLabel(undefined, "팀방")).toBe("보드 · 팀방");
  });
});
