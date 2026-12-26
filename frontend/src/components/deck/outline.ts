import { inlineHtml, LIST_MARK, markdownBlocks } from "components/sitePage/markdownSite";
import { splitPictures } from "components/editorModes/pictures";
import type { TOutlinePage } from "./deckBundle";

/** 나눈 쪽. 그림은 아직 주소다(deckFile.ts가 읽어 넣는다). */
export type TDraftPage = Omit<TOutlinePage, "picture"> & { picture?: string };

/** 한 쪽에 들어가는 본문 줄 수. 긴 줄은 여러 줄로 센다. */
const PAGE_LINES = 9;
const LINE_CHARS = 44;
const TABLE_ROWS = 9;

const plain = (html: string) => (new DOMParser().parseFromString(html, "text/html").body.textContent ?? "").replace(/\s+/g, " ").trim();
const text = (markdown: string) => plain(inlineHtml(markdown));
/** 그림이 있는 쪽의 글은 왼쪽 반에만 놓인다 */
const heightOf = (line: string, half = false) => Math.max(1, Math.ceil(line.length / (half ? LINE_CHARS / 2 : LINE_CHARS)));
const fits = (lines: TDraftPage["lines"], half: boolean) => lines.reduce((sum, line) => sum + heightOf(line.text, half), 0) <= PAGE_LINES;

const tableOf = (block: string): string[][] | null => {
  if (/^\s*<table/i.test(block)) {
    const rows = Array.from(new DOMParser().parseFromString(block, "text/html").querySelectorAll("tr"));
    return rows.map((row) => Array.from(row.querySelectorAll("td,th")).map((cell) => (cell.textContent ?? "").trim()));
  }
  const lines = block.split("\n");
  if (!lines.every((line) => /^\s*\|.*\|\s*$/.test(line))) return null;
  return lines
    .filter((line, i) => i !== 1 || !/^\s*\|(\s*:?-+:?\s*\|)+\s*$/.test(line))
    .map((line) =>
      line
        .trim()
        .replace(/\\\|/g, "&#124;")
        .replace(/^\||\|$/g, "")
        .split("|")
        .map(text),
    );
};

const linesOf = (block: string): TDraftPage["lines"] => {
  if (/^\s*</.test(block)) return [{ text: plain(block) }];
  return block
    .split("\n")
    .map((line) => {
      const indent = /^\s*/.exec(line)![0].replace(/\t/g, "    ").length;
      return {
        text: text(line.replace(LIST_MARK, "").replace(/^\s*>\s?/, "")),
        ...(indent >= 2 && LIST_MARK.test(line) ? { level: Math.min(4, Math.floor(indent / 2)) } : {}),
      };
    })
    .filter((line) => line.text);
};

/**
 * 문서의 글(마크다운)을 발표의 쪽으로 나눈다. 첫 큰 제목은 표지가 되고, 큰 제목·중간 제목마다 새 쪽을 연다.
 * 한 쪽을 넘는 글과 표는 같은 제목으로 다음 쪽에 이어진다. 그림은 한 쪽에 하나씩 글 옆에 놓는다.
 */
export const outlineOf = (markdown: string): TDraftPage[] => {
  const pages: TDraftPage[] = [];
  const last = () => pages[pages.length - 1];
  const open = (title: string, cover = false) => pages.push({ title, lines: [], ...(cover ? { cover } : {}) });
  const titled = () => (last()?.cover ? "" : (last()?.title ?? ""));
  /** 지금 쪽에 더 놓을 수 있는가. 표지와 표가 있는 쪽에는 더 놓지 않는다. */
  const roomy = () => !!last() && !last().cover && !last().table;

  const put = (line: TDraftPage["lines"][number]) => {
    if (!roomy() || (last().lines.length && !fits([...last().lines, line], !!last().picture))) open(titled());
    last().lines.push(line);
  };
  const putPicture = (url: string) => {
    if (!roomy() || last().picture || !fits(last().lines, true)) open(titled());
    last().picture = url;
  };

  const putText = (block: string) => {
    const heading = /^(#{1,6})\s+(.*)$/.exec(block);
    if (heading) {
      const title = text(heading[2]);
      if (heading[1].length <= 2) open(title, heading[1].length === 1 && !pages.length);
      else put({ text: title, bold: true });
      return;
    }
    const table = tableOf(block);
    if (table?.length) {
      const width = Math.max(...table.map((row) => row.length));
      const even = table.map((row) => [...row, ...Array(width - row.length).fill("")]);
      const [head, ...rows] = even;
      for (let at = 0; at === 0 || at < rows.length; at += TABLE_ROWS) {
        if (!roomy() || last().lines.length || last().picture) open(titled());
        last().table = [head, ...rows.slice(at, at + TABLE_ROWS)];
      }
      return;
    }
    const lines = linesOf(block);
    // 표지에는 바로 아래 짧은 글 한 줄만 둔다
    if (last()?.cover && !last().lines.length && lines.length === 1 && heightOf(lines[0].text) <= 2) last().lines.push(lines[0]);
    else lines.forEach(put);
  };

  for (const whole of markdownBlocks(markdown)) {
    const { text: block, pictures } = splitPictures(whole);
    putText(block);
    pictures.forEach(putPicture);
  }
  return pages;
};
