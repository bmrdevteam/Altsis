import { renderToStaticMarkup } from "react-dom/server";
import ThinkingLine, { compactSteps, storedThinking } from "./ThinkingLine";

describe("ThinkingLine (사고 과정 한 줄)", () => {
  it("저장된 생각 과정을 되살리고, 없거나 빈 값이면 undefined", () => {
    expect(storedThinking(["명단 찾는 중...", "명단 찾는 중...", "명단: 3명"])).toEqual(["명단 찾는 중...", "명단: 3명"]);
    expect(storedThinking(undefined)).toBeUndefined();
    expect(storedThinking([])).toBeUndefined();
    expect(storedThinking(["", 3, null])).toBeUndefined();
  });

  it("빈 단계와 연달아 같은 단계를 한 번으로 줄인다", () => {
    expect(compactSteps(["설정 확인 중...", "설정 확인 중...", "", "일정 조회 중…"])).toEqual([
      "설정 확인 중...",
      "일정 조회 중…",
    ]);
  });

  it("작업 중에는 지금 단계 한 줄만 보인다", () => {
    const html = renderToStaticMarkup(<ThinkingLine steps={["설정 확인 중...", "일정 조회 중…"]} live />);
    expect(html).toContain("일정 조회 중…");
    expect(html).not.toContain("설정 확인 중...");
  });

  it("끝난 답은 단계 수로 접어 두고 목록은 처음에 숨긴다", () => {
    const html = renderToStaticMarkup(<ThinkingLine steps={["설정 확인 중...", "일정 조회 중…", "답 정리 중"]} />);
    expect(html).toContain("생각 과정 3단계");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("<ol");
  });

  it("단계가 없으면 아무것도 그리지 않는다", () => {
    expect(renderToStaticMarkup(<ThinkingLine steps={[]} />)).toBe("");
  });
});
