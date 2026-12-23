import i18n from "i18n";

/** 보드 관리 창의 알림 줄: 키마다 이름과 설명이 두 언어에 있어야 한다(코드는 키로 찾는다). */
const NOTIF_KEYS = ["newPost", "boardInvitation", "altFormApprovalRequest", "altFormApprovalResult", "formDeadlineCalendar"];

describe("보드 관리 창 문구", () => {
  test.each(["ko", "en"])("알림 줄의 이름과 설명이 있다 (%s)", (lng) => {
    NOTIF_KEYS.forEach((key) => {
      expect(i18n.exists(`boards:manage.notif.${key}.label`, { lng, fallbackLng: [] })).toBe(true);
      expect(i18n.exists(`boards:manage.notif.${key}.desc`, { lng, fallbackLng: [] })).toBe(true);
    });
  });

  test("한국어 문구는 전과 같은 글자", () => {
    expect(i18n.t("boards:manage.notif.newPost.label")).toBe("새 게시글 알림");
    expect(i18n.t("boards:manage.selectAll", { n: 12 })).toBe("전체 선택 (12)");
    expect(i18n.t("boards:manage.link.linked", { name: "과학" })).toBe("「과학」 수업에 연결되어 있습니다.");
    expect(i18n.t("boards:manage.scopeSeasonOf", { year: "2026", term: "2학기" })).toBe("시즌 (2026 2학기)");
    expect(i18n.t("boards:duplicate.copyName", { name: "과학" })).toBe("과학 (복사)");
    expect(i18n.t("boards:create.seasonNote", { season: "2026 2학기" })).toBe(
      "2026 2학기에 등록된 구성원만 사용할 수 있습니다. 생성 후 범위를 바꿀 수 없습니다."
    );
  });
});
