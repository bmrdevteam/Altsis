import i18n from "./index";
import { formatDate, formatDateTime, formatShortDate, intlLocale } from "./format";

const at = "2026-12-08T01:30:00.000Z";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("날짜 적기", () => {
  test("한국어 화면은 전과 같은 글자다(ko-KR)", () => {
    expect(intlLocale()).toBe("ko-KR");
    expect(formatDateTime(at)).toBe(
      new Date(at).toLocaleString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    );
    expect(formatDate(at)).toBe(
      new Date(at).toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" })
    );
    expect(formatShortDate(at)).toBe(
      new Date(at).toLocaleDateString("ko-KR", { month: "2-digit", day: "2-digit" })
    );
  });

  test("영어 화면은 en-US로 적는다", async () => {
    await i18n.changeLanguage("en");
    expect(intlLocale()).toBe("en-US");
    expect(formatDate(at)).toBe(
      new Date(at).toLocaleDateString("en-US", { year: "numeric", month: "2-digit", day: "2-digit" })
    );
  });
});
