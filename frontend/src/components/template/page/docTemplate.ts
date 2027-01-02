/**
 * 문서 템플릿에 스타일 입히기. 스타일을 입은 글은 다른 스타일로 갈아입히고(dressDoc),
 * 꾸밈 없이 쓴 글은 제목·이름 붙은 줄·표·목록을 읽어 그 스타일로 다시 그린다(drawDoc). 알아보지 못한 덩어리는 그대로 둔다.
 */
import { wornDocLook } from "components/samples/docWorn";
import { LOOKS, TLookId } from "components/samples/looks";
import { drawDoc } from "components/samples/render/doc";
import { dressDoc } from "components/samples/render/docDress";
import type { TDocBlock } from "components/samples/types";
import type { TExamples } from "components/samples/examples/types";
import { shownStepLabel } from "utils/approvalStepLabel";

/** 꾸밈이 든 글은 표나 줄로 다시 그리면 기호가 그대로 보인다 */
const MARKED = /[*_`[\]<>\\]/;
const HEADING = /^#{1,4}\s+(.+)$/;
const FACT = /^[-*]\s+([^:：]{1,30})[:：]\s*(.*)$/;
const ITEM = /^[-*]\s+(.*)$/;
const RULE = /^\|(?:\s*:?-+:?\s*\|)+$/;

/** 이름과 값의 표(HTML): 한 줄이 모두 「머리 칸 | 글 칸」의 짝 */
const FACT_TABLE = /^<table[^>]*>(?:<colgroup>.*?<\/colgroup>)?<tbody>.*<\/tbody><\/table>$/;
const FACT_PAIR = /<th[^>]*><p>([^<]*)<\/p><\/th><td[^>]*><p>([^<]*)<\/p><\/td>/g;
const factTable = (text: string): TDocBlock | null => {
  if (!FACT_TABLE.test(text)) return null;
  const rows = Array.from(text.matchAll(FACT_PAIR), ([, label, value]): [string, string] => [label, value]);
  const isWhole = !/<t[hd]/.test(text.replace(FACT_PAIR, ""));
  return rows.length && isWhole ? { kind: "facts", rows, html: text } : null;
};

const cellsOf = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());

const blockOf = (text: string): TDocBlock => {
  const raw: TDocBlock = { kind: "raw", markdown: text };
  const lines = text.split("\n");
  const facts = factTable(text);
  if (facts) return facts;
  const heading = lines.length === 1 && HEADING.exec(text);
  if (heading) return MARKED.test(heading[1]) ? raw : { kind: "heading", text: heading[1] };
  if (MARKED.test(text)) return raw;
  if (lines.length > 1 && lines.every((line) => line.startsWith("|")) && RULE.test(lines[1].trim())) {
    const [head, ...rows] = [lines[0], ...lines.slice(2)].map(cellsOf);
    if (rows.some((row) => row.length !== head.length)) return raw;
    return { kind: "table", head, rows, widths: head.map(() => 0) };
  }
  if (lines.every((line) => FACT.test(line))) return { kind: "facts", rows: lines.map((line) => (FACT.exec(line) ?? []).slice(1, 3) as [string, string]) };
  if (lines.every((line) => ITEM.test(line))) return { kind: "list", items: lines.map((line) => ITEM.exec(line)?.[1] ?? "") };
  return /^[#>|!-]|^\d+\.|^\$\$|^:::/.test(text) ? raw : { kind: "text", text };
};

/** 코드 블록 안의 빈 줄에서는 끊지 않는다 */
const blocksOf = (markdown: string): TDocBlock[] => {
  const parts: string[] = [];
  let open = false;
  markdown.split(/\n{2,}/).forEach((part) => {
    if (open) parts[parts.length - 1] += `\n\n${part}`;
    else if (part.trim()) parts.push(part.replace(/^\n+|\s+$/g, ""));
    if ((part.match(/^\s*(?:```|~~~)/gm)?.length ?? 0) % 2) open = !open;
  });
  return parts.map(blockOf);
};

const markdownOf = (block: TDocBlock): string => {
  switch (block.kind) {
    case "heading":
      return `## ${block.text}`;
    case "text":
      return block.text;
    case "facts": {
      // 표로 적은 것은 표 그대로 두고 값만 채운다
      let at = 0;
      if (block.html) return block.html.replace(FACT_PAIR, (pair) => `${pair.slice(0, pair.lastIndexOf("<p>"))}<p>${block.rows[at++][1]}</p></td>`);
      return block.rows.map(([label, value]) => `- ${label}: ${value}`).join("\n");
    }
    case "list":
      return block.items.map((item) => `- ${item}`).join("\n");
    case "table":
      return [block.head, block.head.map(() => "---"), ...block.rows].map((row) => `| ${row.join(" | ")} |`).join("\n");
    case "raw":
      return block.markdown;
    default:
      return "";
  }
};

/** 표의 줄이 가리키는 활동의 결재선(「부장 → 교감」). 결재를 받지 않는 활동이면 빈 글, 가리키는 활동이 없으면 undefined */
const approvalOf = (row: string[], activities: any[]): string | undefined => {
  const activity = activities.find(({ title }) => title && row.includes(String(title).trim()));
  const line = (activity?.fields ?? []).find((field: any) => field?.type === "approval")?.approvalLine;
  return activity && (line?.steps ?? []).map((step: any, at: number) => shownStepLabel(step?.label) || at + 1).join(" → ");
};

/** 빈자리에 예시를 채운다. activities는 같은 템플릿에 든 활동 */
const fill = (blocks: TDocBlock[], { columns, facts, texts, approvalColumn }: TExamples, activities: any[]): TDocBlock[] =>
  blocks.flatMap((block, i): TDocBlock[] => {
    if (block.kind === "facts") return [{ ...block, rows: block.rows.map(([label, value]): [string, string] => [label, value || facts[label] || ""]) }];
    if (block.kind === "table") {
      const example = (row: string[], r: number, name: string) =>
        activities.length && name === approvalColumn ? approvalOf(row, activities) : columns[name]?.[r];
      return [{ ...block, rows: block.rows.map((row, r) => row.map((cell, c) => cell || example(row, r, block.head[c]) || "")) }];
    }
    const next = blocks[i + 1];
    const isEmpty = block.kind === "heading" && (!next || next.kind === "heading" || (next.kind === "raw" && next.markdown === "---"));
    return isEmpty && texts[block.text] ? [block, { kind: "text", text: texts[block.text] }] : [block];
  });

/** 템플릿이 이미 입은 스타일. 없으면 null */
export const wornOf = (markdown: string): TLookId | null => wornDocLook(markdown);

/** 스타일의 머리가 제목을 적으므로, 글 맨 위의 같은 제목은 뺀다 */
const withoutTitle = (blocks: TDocBlock[], title: string) =>
  blocks.filter((block) => !(block.kind === "raw" && /^<h1[^>]*>([^<]*)<\/h1>$/.exec(block.markdown)?.[1].trim() === title.trim()));

/** 이 스타일로 적용할 글 */
export const styledDoc = (markdown: string, title: string, look: TLookId): string => {
  const worn = wornOf(markdown);
  return worn ? dressDoc(markdown, LOOKS[worn], LOOKS[look]) : drawDoc({ kicker: "", title, meta: [], blocks: withoutTitle(blocksOf(markdown), title) }, LOOKS[look]);
};

/** 예시를 채운 미리 보기. look이 없으면 템플릿 그대로의 모습 */
export const previewDoc = (markdown: string, title: string, look: TLookId | null, examples: TExamples, activities: any[] = []): string => {
  if (wornOf(markdown)) return look ? styledDoc(markdown, title, look) : markdown;
  const blocks = fill(blocksOf(markdown), examples, activities);
  return look ? drawDoc({ kicker: "", title, meta: [], blocks: withoutTitle(blocks, title) }, LOOKS[look]) : blocks.map(markdownOf).join("\n\n");
};
