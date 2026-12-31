import { cutForDrawing } from "./liveCut";

describe("쓰는 중인 글에서 그릴 데까지", () => {
  it("글을 어디서 끊어도 덜 온 표시가 비치지 않고, 그린 글은 늘 끝난 글의 앞부분이다", () => {
    const text = [
      "첫 문단이고 **굵은 글**과 `코드`, [안내](https://example.com/a)가 있어요.",
      "",
      "- **두 진실과 한 거짓:** 세 가지를 말해요.",
      "1. 하나",
      "",
      "| 시간 | 수업 |",
      "| --- | --- |",
      "| 1교시 | 과학 |",
      "",
      "## 끝으로",
      "마무리 글이에요.",
    ].join("\n");
    let longest = 0;
    for (let at = 0; at <= text.length; at += 1) {
      const drawn = cutForDrawing(text, at);
      expect(text.startsWith(drawn)).toBe(true);
      expect((drawn.match(/\*\*/g) || []).length % 2).toBe(0);
      expect((drawn.match(/`/g) || []).length % 2).toBe(0);
      expect(drawn).not.toMatch(/\[[^\]]*$|\]\([^)]*$|(^|\n)(#+|[-*]|\d+\.)$/);
      const last = drawn.split("\n").pop() || "";
      if (last.startsWith("|")) expect(drawn).toMatch(/\| --- \| --- \|/);
      expect(drawn.length).toBeGreaterThanOrEqual(longest); // 그린 글이 줄어들지 않는다
      longest = drawn.length;
    }
    expect(cutForDrawing(text, text.length, true)).toBe(text);
  });

  it("카드로 바뀔 웹 문서와 HTML은 그 앞까지만 그린다", () => {
    expect(cutForDrawing("만들었어요.\n\n```html\n<!doctype html>\n<p>안녕")).toBe("만들었어요.");
    expect(cutForDrawing("만들었어요.\n\n```html-app\n<b>a</b>\n```\n\n끝")).toBe("만들었어요.");
    expect(cutForDrawing("<div style='x'>\n<p>안내</p>")).toBe("");
  });

  it("다른 코드 블록은 쓰는 대로 그린다", () => {
    expect(cutForDrawing("예:\n```js\nconst a = `x\n| a")).toBe("예:\n```js\nconst a = `x\n| a");
  });
});
