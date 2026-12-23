import i18n from "i18n";
import { occurrenceLabel } from "./occurrenceLabel";
import { SKETCH_COLORS, SKETCH_WIDTHS, sketchColorLabel, sketchWidthLabel } from "./sketchPadModel";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("작은 칸들의 문구 (한국어는 전과 같은 글자)", () => {
  test("요일마다 회차 이름", async () => {
    expect(occurrenceLabel(1, 1, "12/7", 3, "18:00")).toBe("1회차 · 월 12/7 · 마감 수 18:00");
    await i18n.changeLanguage("en");
    expect(occurrenceLabel(1, 1, "12/7", 3, "18:00")).toBe("Round 1 · Mon 12/7 · due Wed 18:00");
  });

  test("펜 색과 굵기의 이름", () => {
    expect(SKETCH_COLORS.map((c) => sketchColorLabel(c.value))).toEqual(["검정", "빨강", "파랑", "초록", "주황"]);
    expect(SKETCH_WIDTHS.map((w) => sketchWidthLabel(w.value))).toEqual(["가늘게", "보통", "굵게"]);
    expect(i18n.t("forms:sketch.pen", { name: sketchColorLabel("#d93025") })).toBe("빨강 펜");
  });

  test("값을 넣는 문장", () => {
    expect(i18n.t("forms:tracker.stats", { total: 20, done: 12, pct: 60 })).toBe("총 20명 중 12명 제출 (60%)");
    expect(i18n.t("forms:tracker.notify", { n: 8 })).toBe("미제출자 8명에게 알림 보내기");
    expect(i18n.t("forms:combo.create", { n: 12 })).toBe("12건 생성");
    expect(i18n.t("forms:combo.andMore", { n: 3 })).toBe(" ... 외 3개");
    expect(i18n.t("forms:multi.selectVisible", { n: 4 })).toBe("보이는 항목 전체 선택 (4)");
    expect(i18n.t("forms:multi.ofTotal", { n: 9 })).toBe("/ 전체 9개");
    expect(i18n.t("forms:image.signedAt", { when: "12. 23." })).toBe("서명함 · 12. 23.");
    expect(i18n.t("forms:location.picked", { coords: "37.5, 127.0" })).toBe("고른 위치: 37.5, 127.0");
    expect(i18n.t("forms:progress.reason", { reason: "확인" })).toBe("의견: 확인");
    expect(i18n.t("boards:blog.minutesAgo", { n: 5 })).toBe("5분 전");
    expect(i18n.t("boards:gallery.pinnedCount", { n: 2 })).toBe("고정 · 2");
    expect(i18n.t("boards:gallery.creator", { name: "김별" })).toBe("생성자 김별");
  });
});

describe("마지막 작은 파일들 (한국어는 전과 같은 글자)", () => {
  test("값을 넣는 문장", () => {
    expect(i18n.t("forms:misc.dup.busy", { option: "1교시" })).toBe("1교시 (사용 중)");
    expect(i18n.t("forms:misc.dup.pickFirst", { names: "날짜, 교실" })).toBe(
      "날짜, 교실 항목을 먼저 선택하면 비어 있는 항목을 고를 수 있습니다."
    );
    expect(i18n.t("forms:misc.mine.moreFound", { n: 3 })).toBe("찾은 응답 3개 더 보기");
    expect(i18n.t("forms:misc.mine.moreSubmitted", { n: 3 })).toBe("제출본 3개 더 보기");
    expect(i18n.t("forms:misc.mine.submittedAt", { date: "12.08." })).toBe("12.08. 제출");
    expect(i18n.t("forms:misc.result.paren", { n: 3 })).toBe(" (3점)");
    expect(i18n.t("forms:misc.approvalList.waitingDays", { n: 2 })).toBe("2일 대기");
    expect(i18n.t("boards:misc.userList.title", { title: "열람 대상", n: 4 })).toBe("열람 대상 (4명)");
  });

  test("멤버 표시와 검색은 역할 이름까지 전과 같다", async () => {
    const { formatMemberIdentity, memberMatchesQuery } = await import("./memberLabel");
    const m = { userName: "김별", userId: "star", role: "student", grade: "2", group: "A" };
    expect(formatMemberIdentity(m)).toBe("김별(star)[학생/2/A]");
    expect(formatMemberIdentity({ userName: "이솔", userId: "sol", role: "admin" })).toBe("이솔(sol)");
    expect(memberMatchesQuery(m, "학생")).toBe(true);
  });

  test("응답 파일의 기본 이름", async () => {
    const mod = await import("./responseFile");
    const names = Object.values(mod).filter((v) => typeof v === "function");
    expect(names.length).toBeGreaterThan(0);
    expect(i18n.t("forms:misc.responseFileBase")).toBe("응답");
  });
});
