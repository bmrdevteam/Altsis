// youtube.ts가 캔버스 편집기(CodeMirror ESM)를 불러오므로 시험에서는 비운다.
jest.mock("../canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

import { preprocessCallouts } from "./callout";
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
