/** 머지 태그 찾기: 문법의 모서리와, 닫히지 않은 태그가 많은 긴 글에서도 멈추지 않는지. */
import { MERGE_MAX_OUTPUT, parseSheetDeclaration, renderMerge, stripMergeTags } from "../../src/utils/mergeEngine.js";
import { replaceMergeBlocks, replaceMergeEach, replaceMergeTags, replaceMergeVariables } from "../../src/utils/mergeTags.js";

const swap = (arg, inner = "") => `<${arg}:${inner}>`;

test("인자가 있는 태그만 찾고, 줄을 넘어 닫지 않는다", () => {
  expect(replaceMergeTags("가 {{#table a, b}} 나 {{#table}} 다", "table", swap)).toBe("가 <a, b:> 나 {{#table}} 다");
  expect(replaceMergeTags("{{#table a\nb}} {{#table c}}", "table", swap)).toBe("{{#table a\nb}} <c:>");
});

test("뒤의 빈 줄까지 빼거나 그대로 둔다", () => {
  expect(replaceMergeTags("{{#sort a asc}}\n\n글", "sort", () => "", { eatSpace: true })).toBe("글");
  expect(replaceMergeTags("{{#sort a}}\n글", "sort", () => undefined, { eatSpace: true })).toBe("{{#sort a}}\n글");
});

test("블록은 처음 나오는 닫는 태그까지다", () => {
  expect(replaceMergeBlocks("{{#if a}}1{{/if}}2{{#if b}}3", "if", swap)).toBe("<a:1>2{{#if b}}3");
  expect(replaceMergeEach("{{#each}}a{{/each}}-{{#each}}b", swap)).toBe("<a:>-{{#each}}b");
});

test("변수는 첫 여는 표시부터 읽는다", () => {
  expect(replaceMergeVariables("{{{a}} {{}} {{b\n}} {{c}}", swap)).toBe("<{a:> {{}} {{b\n}} <c:>");
});

describe("긴 글", () => {
  const LIMIT_MS = 3000;
  const fields = [{ _id: "1", label: "이름", type: "text" }];
  const rows = Array.from({ length: 2000 }, () => ({ _respondentName: "가", data: { 1: "나" } }));
  const within = (run) => {
    const start = Date.now();
    const result = run();
    expect(Date.now() - start).toBeLessThan(LIMIT_MS);
    return result;
  };

  test.each(["{{", "{{#sheet a", "{{#if ", "{{#if a}}", "{{#each}}", "{{#timetable a}}", "{{#group a}}", "{{#sort a "])(
    "닫히지 않은 %s가 많아도 멈추지 않는다",
    (open) => {
      const text = open.repeat(Math.ceil(2_000_000 / open.length));
      within(() => {
        parseSheetDeclaration(text);
        stripMergeTags(text);
        renderMerge(text, rows, fields);
      });
    }
  );

  test("틀이 길고 행이 많으면 다 그리기 전에 멈추고 잘렸다고 알린다", () => {
    for (const unit of ["{{모름}}", "{{_respondentId}}"]) {
      const body = `{{#each}}${unit.repeat(60_000)}{{/each}}`;
      const { content, truncated } = within(() => renderMerge(body, rows, fields));
      expect(truncated).toBe(true);
      expect(content.length).toBeLessThan(MERGE_MAX_OUTPUT + 100);
    }
  });
});
