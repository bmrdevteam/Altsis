import { readFileSync } from "fs";
import { join } from "path";

const read = (path: string) => readFileSync(join(__dirname, path), "utf8");

it("문서 편집기의 첫 줄과 본문은 바깥 선의 둥근 모서리를 덮지 않는다", () => {
  const css = read("markdown.module.scss");
  const editor = css.slice(css.search(/^\.editor \{/m));
  expect(editor).toMatch(/:not\(\.editorFullscreen\) > :first-child \{\s*border-top-left-radius: 7px;\s*border-top-right-radius: 7px;/);
  expect(editor).toMatch(/:not\(\.editorFullscreen\) > :last-child \{\s*border-bottom-left-radius: 7px;\s*border-bottom-right-radius: 7px;/);
  expect(read("../editorRibbon/ribbon.module.scss")).toMatch(/\.head \{[^}]*border-top-left-radius: inherit;/);
});
