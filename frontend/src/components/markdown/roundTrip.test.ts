/**
 * 0단계: 기존 문서가 편집기에서 열고 다시 저장할 때 바뀌는지 확인한다.
 *
 * 1) 견본 마크다운을 편집기 스키마로 불러온다(MarkdownEditor와 같은 확장).
 * 2) 특수 노드 변환 후 저장 문자열을 만든다(postprocessMarkdown 포함).
 * 3) 저장 결과를 다시 불러와 한 번 더 저장한다.
 *
 * - "첫 저장 차이"는 기존 글을 열어 저장하기만 해도 본문이 바뀌는 정도다(보고용).
 * - "두 번째 저장"은 첫 저장과 같아야 한다. 다르면 열 때마다 글이 조금씩 바뀐다는 뜻이다.
 */
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "./createMarkdownExtensions";
import {
  postprocessMarkdown,
  transformSpecialNodes,
} from "./extensions/youtube";

// 캔버스 코드 편집기(CodeMirror ESM)는 시험 환경에서 불러오지 못하므로 비운다.
jest.mock("./canvas/CanvasCodeEditor", () => ({
  __esModule: true,
  default: () => null,
}));

const FIXTURE_DIR = join(__dirname, "__fixtures__", "roundtrip");

const fixtures = readdirSync(FIXTURE_DIR)
  .filter((f) => f.endsWith(".md"))
  .sort();

const save = (markdown: string): string => {
  const editor = new Editor({
    extensions: createMarkdownExtensions({ editable: false }),
    content: markdown,
  });
  try {
    transformSpecialNodes(editor);
    const md = (editor.storage as any).markdown?.getMarkdown?.() ?? "";
    return postprocessMarkdown(md);
  } finally {
    editor.destroy();
  }
};

const normalize = (s: string) => s.replace(/\r\n/g, "\n").trim();

const changedLines = (before: string, after: string): string[] => {
  const a = normalize(before).split("\n");
  const b = normalize(after).split("\n");
  const out: string[] = [];
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i += 1) {
    if (a[i] !== b[i]) {
      out.push(`  ${i + 1}줄\n    전: ${a[i] ?? "(없음)"}\n    후: ${b[i] ?? "(없음)"}`);
    }
  }
  return out;
};

describe("견본 문서 불러오기·저장 왕복", () => {
  const report: string[] = [];

  afterAll(() => {
    // eslint-disable-next-line no-console
    console.log(`\n[왕복 보고]\n${report.join("\n")}`);
  });

  test.each(fixtures)("%s", (file) => {
    const original = readFileSync(join(FIXTURE_DIR, file), "utf8");
    const first = save(original);
    const second = save(first);

    const diff = changedLines(original, first);
    report.push(
      diff.length === 0
        ? `- ${file}: 첫 저장에서 바뀐 줄 없음`
        : `- ${file}: 첫 저장에서 ${diff.length}줄 바뀜\n${diff.join("\n")}`
    );

    const drift = changedLines(first, second);
    if (drift.length > 0) {
      report.push(`  ! ${file}: 두 번째 저장에서 또 바뀜\n${drift.join("\n")}`);
    }
    expect(normalize(second)).toBe(normalize(first));
  });
});

describe("큰 문서 저장 속도", () => {
  test("문단 2,000개 문서를 저장하는 시간", () => {
    const block = readFileSync(join(FIXTURE_DIR, "01-basic.md"), "utf8");
    const big = Array.from({ length: 100 }, () => block).join("\n\n");
    const editor = new Editor({
      extensions: createMarkdownExtensions({ editable: false }),
      content: big,
    });
    const runs = 10;
    const started = performance.now();
    for (let i = 0; i < runs; i += 1) {
      postprocessMarkdown((editor.storage as any).markdown.getMarkdown());
    }
    const perSave = (performance.now() - started) / runs;
    editor.destroy();
    // eslint-disable-next-line no-console
    console.log(
      `\n[속도] 문서 ${big.length.toLocaleString()}자, 저장 1회 평균 ${perSave.toFixed(1)}ms (지금은 글자 하나 칠 때마다 이만큼 걸림)`
    );
    expect(perSave).toBeGreaterThan(0);
  });
});

describe("저장해도 그대로 남아야 하는 것", () => {
  const fixture = (name: string) =>
    readFileSync(join(FIXTURE_DIR, name), "utf8");

  test("수식 안 역슬래시 표기가 남는다", () => {
    const saved = save(fixture("05-math-code.md"));
    expect(saved).toContain("\\int_0^1 x^2 \\, dx = \\frac{1}{3}");
    expect(saved).toContain(
      "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} \\quad \\{x \\mid x > 0\\}"
    );
    expect(saved).toContain("$\\frac{1}{2}\\,ab$");
  });

  test("수식이 수식 노드로 읽힌다", () => {
    const editor = new Editor({
      extensions: createMarkdownExtensions({ editable: false }),
      content: fixture("05-math-code.md"),
    });
    const latex: Record<string, string[]> = { mathInline: [], mathBlock: [] };
    editor.state.doc.descendants((node) => {
      if (node.type.name in latex) latex[node.type.name].push(node.attrs.latex);
    });
    editor.destroy();
    expect(latex.mathBlock).toEqual([
      "\\int_0^1 x^2 \\, dx = \\frac{1}{3}",
      "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} \\quad \\{x \\mid x > 0\\}",
    ]);
    expect(latex.mathInline).toEqual(["a^2 + b^2 = c^2", "\\frac{1}{2}\\,ab"]);
  });

  test("코드 안의 달러 기호는 수식이 아니다", () => {
    const saved = save("값은 `$a$` 그대로\n\n```\n$$\nx\n$$\n```");
    expect(saved).toContain("`$a$`");
    expect(saved).toContain("```\n$$\nx\n$$\n```");
  });

  test("표 열 정렬이 남는다", () => {
    const saved = save(fixture("03-tables.md"));
    expect(saved).toContain("| :--- | :---: | ---: |");
    expect(saved).toContain("| --- | --- |");
  });

  test("한 열 안에서 칸 정렬이 다르면 HTML 표로 남긴다", () => {
    const html =
      '<table><tr><th style="text-align:center">가</th></tr><tr><td style="text-align:right">나</td></tr></table>';
    const saved = save(html);
    expect(saved).toContain("<table");
    expect(saved).toMatch(/text-align: center[\s\S]*text-align: right/);
  });

  test("콜아웃 표시가 남는다", () => {
    const saved = save(fixture("08-callout-mention-escape.md"));
    expect(saved).toContain("> [!NOTE]");
    expect(saved).toContain("> [!WARNING]");
    expect(saved).not.toContain("\\[!NOTE");
  });
});
