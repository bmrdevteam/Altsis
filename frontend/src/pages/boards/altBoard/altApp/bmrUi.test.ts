import { BMR_UI_CSS, applyAppChrome, readAppChrome } from "./bmrUi";

describe("bmr ui", () => {
  test("토큰과 기본 부품, 어두운 화면을 포함한다", () => {
    expect(BMR_UI_CSS).toContain("Figtree");
    expect(BMR_UI_CSS).toContain("Pretendard");
    expect(BMR_UI_CSS).toContain("--shadow-hard: 6px 6px 0 var(--ink)");
    expect(BMR_UI_CSS).toContain("#ffdc1a");
    expect(BMR_UI_CSS).toContain("#0abbee");
    expect(BMR_UI_CSS).toContain("prefers-color-scheme: dark");
    expect(BMR_UI_CSS).toContain(".btn-primary");
    expect(BMR_UI_CSS).toContain(".skeleton");
    expect(BMR_UI_CSS).toContain('[data-theme="soft"]');
    expect(BMR_UI_CSS).toContain('[data-theme="calm"]');
  });

  test("모습과 강조색만 바꾸고 나머지는 유지한다", () => {
    const html = '<html lang="ko" data-theme="bmr" data-accent="yellow"><body><h1>독서</h1></body></html>';
    const next = applyAppChrome(html, { theme: "soft" });
    expect(readAppChrome(next)).toEqual({ theme: "soft", accent: "yellow" });
    expect(next).toContain("<h1>독서</h1>");
    expect(readAppChrome(applyAppChrome(next, { accent: "purple" })).accent).toBe("purple");
  });
});
