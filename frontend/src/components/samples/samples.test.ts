/** 견본: 어느 내용에 어느 스타일을 입혀도 편집기와 파일을 거쳐 그대로 열린다. 발표는 deck/test/sample.test.mjs가 본다. */
import { Editor } from "@tiptap/core";
import { createMarkdownExtensions } from "components/markdown/createMarkdownExtensions";
import { transformSpecialNodes } from "components/markdown/extensions/youtube";
import { serializeEditorMarkdown } from "components/markdown/serializeEditorMarkdown";
import type { TBook } from "components/sheetBook/book";
import { readXlsx } from "components/sheetBook/xlsxRead";
import { writeXlsx } from "components/sheetBook/xlsxWrite";
import { isLiveSite } from "components/sitePage/siteLive";
import { cleanSite, isBlankSite, siteWords } from "components/sitePage/sitePage";
import { drawSample, stylesOf, TDrawnSample, TStyleId } from "./drawSample";
import { FACES } from "./faces";
import { sampleContext } from "./sampleContext";
import { SAMPLES } from "./samples";
import { SKINS } from "./skins";
import type { TSample } from "./types";

// 캔버스 코드 편집기(CodeMirror ESM)는 시험 환경에서 불러오지 못하므로 비운다.
jest.mock("components/markdown/canvas/CanvasCodeEditor", () => ({ __esModule: true, default: () => null }));

// 브라우저에 있는 압축 풀개를 Node의 것으로 채운다(jsdom에는 없다)
beforeAll(() => {
  const { CompressionStream, DecompressionStream } = require("stream/web");
  Object.assign(globalThis, { CompressionStream, DecompressionStream });
});

const context = sampleContext("한빛 & <학교>", "2026-12-24");
const pairs = (mode: TSample["mode"]) =>
  SAMPLES.filter((sample) => sample.mode === mode).flatMap((sample) => stylesOf(sample).map((look) => [sample.id, look, sample] as [string, TStyleId, TSample]));
const drawn = async (sample: TSample, look: TStyleId) => (await drawSample(sample, look, context)) as TDrawnSample & { content: any };
const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

/** 쓰인 색들. 편집기는 #rrggbb를 rgb()로 바꿔 적기도 한다 */
const colorsIn = (html: string) => {
  const hexes = html.replace(/rgb\((\d+), (\d+), (\d+)\)/g, (_all, ...rgb) => `#${rgb.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`);
  return Array.from(new Set(hexes.match(/#[0-9a-f]{6}/g))).sort();
};

const reopen = (markdown: string) => {
  const editor = new Editor({ extensions: createMarkdownExtensions({ editable: true }), content: markdown });
  transformSpecialNodes(editor);
  const doc = editor.getJSON();
  const saved = serializeEditorMarkdown(editor);
  editor.destroy();
  return { doc, saved };
};

test.each(pairs("document"))("문서 %s · %s: 저장했다 다시 열어도 같고 색과 글이 남는다", async (_id, look, sample) => {
  const { content, title } = await drawn(sample, look);
  const first = reopen(content);
  const second = reopen(first.saved);
  expect(second.doc).toEqual(first.doc);
  expect(second.saved).toBe(first.saved);
  expect(first.saved).toContain(title);
  expect(colorsIn(first.saved)).toEqual(colorsIn(content));
});

test.each(pairs("sheet"))("시트 %s · %s: 엑셀 파일을 거쳐도 값과 수식이 같다", async (_id, look, sample) => {
  const book: TBook = (await drawn(sample, look)).content;
  const back = await readXlsx(await writeXlsx(book));
  const cells = ({ sheetOrder, sheets }: TBook) =>
    sheetOrder.flatMap((id) =>
      Object.entries(sheets[id].cellData).flatMap(([row, line]) =>
        Object.entries(line ?? {}).flatMap(([col, cell]) => (cell?.v === undefined || cell.v === "" ? [] : [[row, col, cell.v, cell.f]])),
      ),
    );
  expect(cells(back)).toEqual(cells(book));
});

test.each(pairs("site"))("홈페이지 %s · %s: 편집기가 걸러도 짜임이 남고 메뉴가 갈 곳이 있다", async (_id, look, sample) => {
  const { content } = await drawn(sample, look);
  expect(isBlankSite(content, siteWords())).toBe(false);
  expect(isLiveSite(content)).toBe(!!sample.app);
  const doc = parse(content);
  const kept = parse(cleanSite(content));
  const shape = (page: Document) => Array.from(page.querySelectorAll("header, main, section, table, button, input, footer, svg, style"), ({ tagName }) => tagName);
  expect(shape(kept)).toEqual(shape(doc));
  expect(kept.querySelector("style[data-look], style[data-skin]")?.textContent).toContain(`--site: ${{ ...SKINS, ...FACES }[look].main}`);
  doc.querySelectorAll('nav a[href^="#"]').forEach((link) => expect(doc.querySelector(link.getAttribute("href") as string)).not.toBeNull());
  expect(content).not.toContain("<학교>");
});

test("견본의 날은 주말을 피하고 요일이 맞으며, 학교 이름이 없으면 빈칸 이름을 쓴다", () => {
  const { day, year, school } = sampleContext("  ", "2027-01-02");
  expect([school, year, day(0).full, day(2).brief]).toEqual(["○○학교", 2026, "2027년 1월 4일(월)", "1/4(월)"]);
});
