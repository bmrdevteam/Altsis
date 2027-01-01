import { readFileSync } from "fs";
import { join } from "path";

const read = (path: string) => readFileSync(join(__dirname, path), "utf8");

// jsdom은 배치를 하지 않아 글로 본다
it("좁은 화면의 도구 줄은 옆으로 더 있으면 오른쪽 끝이 흐려진다", () => {
  const css = read("ribbon.module.scss");
  const narrow = css.slice(css.indexOf(".ribbon[data-narrow] {"));
  expect(narrow).toMatch(/&::after \{[^}]*position: sticky;[^}]*right: 0;[^}]*linear-gradient\(to right, transparent, var\(--background-color\)\)/);
});
