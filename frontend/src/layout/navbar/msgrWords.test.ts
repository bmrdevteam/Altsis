import i18n from "i18n";

describe("메신저 문구 (한국어는 전과 같은 글자)", () => {
  test("값을 넣는 문장", () => {
    expect(i18n.t("common:msgr.reactionCount", { emoji: "👍", n: 3 })).toBe("👍 3명");
    expect(i18n.t("common:msgr.reactionMine", { emoji: "👍", n: 3 })).toBe("👍 3명, 내 리액션");
    expect(i18n.t("common:msgr.reactWith", { emoji: "👍" })).toBe("👍 리액션");
    expect(i18n.t("common:msgr.archive", { n: 2 })).toBe("보관함 (2)");
    expect(i18n.t("common:msgr.fileTooLarge", { max: "10MB" })).toBe("파일 크기는 10MB를 초과할 수 없습니다.");
    expect(i18n.t("common:msgr.typing", { name: "김별" })).toBe("김별님이 입력 중...");
    expect(i18n.t("common:msgr.kickConfirm", { name: "김별" })).toBe("김별님을 채팅방에서 내보내시겠습니까?");
    expect(i18n.t("common:msgr.participants", { n: 4 })).toBe("참여자 (4명)");
    expect(i18n.t("common:msgr.inviteN", { n: 2 })).toBe("2명 초대하기");
    expect(i18n.t("common:msgr.daysAgo", { n: 3 })).toBe("3일 전");
    expect(i18n.t("common:msgr.unread", { n: 5 })).toBe("안 읽음 5");
  });
});
