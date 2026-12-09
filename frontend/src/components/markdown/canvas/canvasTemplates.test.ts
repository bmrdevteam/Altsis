import { applyCanvasTitle, CANVAS_HTML_STARTER, CANVAS_MAX_BYTES, canvasByteSize, titleFromHtml } from "./canvasModel";
import { CANVAS_TEMPLATES, matchCanvasTemplate } from "./canvasTemplates";

describe("CANVAS_TEMPLATES", () => {
  test("id가 겹치지 않고, 첫 번째는 빈 캔버스다", () => {
    const ids = CANVAS_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(CANVAS_TEMPLATES[0].html).toBe(CANVAS_HTML_STARTER.trim());
  });

  test.each(CANVAS_TEMPLATES.filter((t) => t.id !== "blank"))(
    "$label: 완전한 문서이고 제목이 있으며 용량 제한보다 한참 작다",
    (template) => {
      expect(template.html.startsWith("<!DOCTYPE html>")).toBe(true);
      expect(titleFromHtml(template.html)).toBe(template.label);
      expect(canvasByteSize(template.html)).toBeLessThan(CANVAS_MAX_BYTES / 10);
      // 외부 요청 없이 동작해야 한다
      expect(template.html).not.toMatch(/<(script|link|img)[^>]+(src|href)=["']?https?:/i);
    }
  );
});

describe("matchCanvasTemplate", () => {
  test("템플릿 그대로면 그 id", () => {
    CANVAS_TEMPLATES.forEach((t) => expect(matchCanvasTemplate(t.html)).toBe(t.id));
  });

  test("제목만 바꾼 것은 그대로로 본다", () => {
    expect(matchCanvasTemplate(applyCanvasTitle(CANVAS_TEMPLATES[2].html, "내 퀴즈"))).toBe(
      CANVAS_TEMPLATES[2].id
    );
  });

  test("코드를 조금이라도 고치면 null", () => {
    expect(matchCanvasTemplate(CANVAS_TEMPLATES[1].html.replace("봄", "봄봄"))).toBeNull();
    expect(matchCanvasTemplate("<p>hi</p>")).toBeNull();
  });
});
