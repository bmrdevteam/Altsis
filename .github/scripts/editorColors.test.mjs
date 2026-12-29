import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkEditorColors,
  countDirectColors,
  isEditorStyle,
  lowerEditorColorBaseline,
} from "./editorColors.mjs";

test("검사 대상은 두 에디터의 스타일 파일뿐", () => {
  assert.equal(isEditorStyle("frontend/src/components/markdown/markdown.module.scss"), true);
  assert.equal(isEditorStyle("frontend/src/editor/editor.module.scss"), true);
  assert.equal(isEditorStyle("frontend/src/editor/parser/blocks/parsedFileCell.module.scss"), true);
  assert.equal(isEditorStyle("frontend/src/components/markdown/MarkdownEditor.tsx"), false);
  assert.equal(isEditorStyle("frontend/src/pages/boards/post.module.scss"), false);
});

test("바로 쓴 색을 센다", () => {
  assert.equal(countDirectColors("a { color: #fff; background: #3b82f6; }"), 2);
  assert.equal(countDirectColors("a { box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2); color: hsl(0 0% 0%); }"), 2);
  assert.equal(countDirectColors("a { color: #ffffff80; }"), 1);
});

test("CSS 변수와 그 대체값은 세지 않는다", () => {
  assert.equal(countDirectColors("a { color: var(--text-color); }"), 0);
  assert.equal(countDirectColors("a { color: var(--btn-color-1, #3b82f6); }"), 0);
  assert.equal(countDirectColors("a { color: var(--a, var(--b, #fff)); }"), 0);
  assert.equal(countDirectColors("a { color: var(--a, rgba(0, 0, 0, 0.5)); }"), 0);
});

test("주석과 색이 아닌 #은 세지 않는다", () => {
  assert.equal(countDirectColors("// color: #fff;\n/* #000 */\na { color: red; }"), 0);
  assert.equal(countDirectColors("#toolbar { margin: 0; }\na { content: 'x#y'; }"), 0);
  assert.equal(countDirectColors("a { background: url(https://example.com/a.png); }"), 0);
});

test("기준선보다 늘면 걸리고, 줄면 알린다", () => {
  const baseline = { files: { "a.scss": 2 } };
  assert.equal(checkEditorColors({ "a.scss": 3 }, baseline).errors.length, 1);
  assert.deepEqual(checkEditorColors({ "a.scss": 2 }, baseline), { errors: [], shrunk: [] });
  assert.equal(checkEditorColors({ "a.scss": 1 }, baseline).shrunk.length, 1);
});

test("기준선에 없는 새 파일은 0에서 시작한다", () => {
  assert.equal(checkEditorColors({ "new.scss": 1 }, { files: {} }).errors.length, 1);
  assert.equal(checkEditorColors({ "new.scss": 0 }, { files: {} }).errors.length, 0);
});

test("기준선은 낮추기만 한다", () => {
  const baseline = { note: "n", files: { "a.scss": 5, "b.scss": 2, "gone.scss": 1, "zero.scss": 3 } };
  assert.deepEqual(lowerEditorColorBaseline({ "a.scss": 3, "b.scss": 4, "zero.scss": 0 }, baseline), {
    note: "n",
    files: { "a.scss": 3, "b.scss": 2 },
  });
});
