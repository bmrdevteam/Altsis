// youtube.ts가 캔버스 편집기(CodeMirror ESM)를 불러오므로 시험에서는 비운다.
jest.mock("../canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

import i18n from "i18n";
import { calloutLabel, preprocessCallouts } from "./callout";
import { unescapeCalloutMarkers } from "./youtube";

describe("이스케이프된 콜아웃 표시", () => {
  test("예전에 저장된 > \\[!NOTE\\] 도 콜아웃 상자로 읽는다", () => {
    const html = preprocessCallouts("> \\[!NOTE\\] 참고할 내용입니다.");
    expect(html).toContain("md-callout");
    expect(html).toContain("참고할 내용입니다.");
  });

  test("저장할 때 인용문 첫머리의 표시만 되돌린다", () => {
    expect(unescapeCalloutMarkers("> \\[!TIP\\] 내용")).toBe("> [!TIP] 내용");
    expect(unescapeCalloutMarkers("본문 \\[!TIP\\] 그대로")).toBe(
      "본문 \\[!TIP\\] 그대로"
    );
  });
});

describe("콜아웃의 접근성 이름", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  const iconOf = (md: string) => /<span class="md-callout-icon"[^>]*>/.exec(preprocessCallouts(md))?.[0];

  test("한국어 화면에서는 전과 같은 글자", () => {
    expect(["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"].map((t) => calloutLabel(t as "NOTE"))).toEqual([
      "참고",
      "팁",
      "중요",
      "경고",
      "주의",
    ]);
    expect(iconOf("> [!WARNING] 조심")).toBe('<span class="md-callout-icon" aria-label="경고" title="경고">');
  });

  test("영어 화면에서는 영어 이름, 본문과 종류 표시는 그대로", async () => {
    const ko = preprocessCallouts("> [!WARNING] 조심");
    await i18n.changeLanguage("en");
    const en = preprocessCallouts("> [!WARNING] 조심");
    expect(iconOf("> [!WARNING] 조심")).toBe('<span class="md-callout-icon" aria-label="Warning" title="Warning">');
    expect(en).toBe(ko.split("경고").join("Warning"));
  });
});
