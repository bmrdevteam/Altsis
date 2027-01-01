/**
 * 답 글(마크다운, 또는 Alter가 쓴 HTML 문서)을 파일로 바꾸기 전의 정해진 구조(블록 목록)로 읽는다.
 * 파일(docx·xlsx)은 이 구조에서만 만든다. 모델이 파일을 직접 만들지 않고, 화면에 보인 답 그대로가 파일이 된다.
 *
 * 블록:
 *   { type: "heading", level, runs }
 *   { type: "paragraph", runs }
 *   { type: "list", ordered, start, items: [{ level, runs }] }
 *   { type: "table", header: runs[], rows: runs[][] }
 *   { type: "code", text }
 *   { type: "quote", runs }
 *   { type: "rule" }
 * runs: [{ text, bold?, italic?, code?, link?, break? }]
 */
import { htmlToMarkdown, looksLikeHtmlDocument } from "./html.js";

const FENCE = /^\s*(```+|~~~+)\s*([\w-]*)\s*$/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*)$/;
/** 제목 끝의 닫는 #과 공백을 뗀다. */
const headingText = (text) => {
  const body = text.trimEnd();
  let end = body.length;
  while (body[end - 1] === "#") end -= 1;
  return body.slice(0, end).trimEnd();
};
const LIST_ITEM = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
/** 앞뒤 공백을 뗀 줄에 쓴다. */
const TABLE_DELIM = /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;

// 화면에서 앱으로 도는 코드 블록(html-app 등)은 문서에 넣을 글이 아니다.
const SKIP_FENCE_LANG = /(^|-)app$|^alter-/i;

const ENTITY = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const decodeEntities = (text) =>
  String(text || "").replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, name) => {
    if (name[0] === "#") {
      const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : all;
    }
    return ENTITY[name.toLowerCase()] ?? all;
  });

/** 한 줄 안의 꾸밈(굵게·기울임·코드·링크·줄바꿈)을 runs로. 모르는 HTML 태그는 걷는다. */
export const parseInline = (source) => {
  const runs = [];
  const text = String(source || "");
  const push = (value, style = {}) => {
    if (!value && !style.break) return;
    const decoded = style.code ? value : decodeEntities(value.replace(/<\/?[a-z][^<>]*>/gi, ""));
    if (!decoded && !style.break) return;
    const last = runs[runs.length - 1];
    if (last && !style.break && !last.break && sameStyle(last, style)) {
      last.text += decoded;
      return;
    }
    runs.push(style.break ? { text: "", break: true } : { text: decoded, ...style });
  };
  const walk = (part, style) => {
    const pattern = /(`+)([\s\S]*?[^`])\1(?!`)|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|\*(?!\s)([\s\S]+?)\*|~~([\s\S]+?)~~|\[([^\]]{1,1000})\]\(([^)\s]{1,2000})(?:\s{1,10}"[^"]{0,300}")?\)|<br\s*\/?>|\\([\\`*_{}[\]()#+\-.!|~>])/gi;
    let last = 0;
    for (let m = pattern.exec(part); m; m = pattern.exec(part)) {
      push(part.slice(last, m.index), style);
      if (m[1]) push(m[2].trim() ? m[2].replace(/^ (.*) $/, "$1") : m[2], { ...style, code: true });
      else if (m[3] !== undefined) walk(m[3], { ...style, bold: true });
      else if (m[4] !== undefined) walk(m[4], { ...style, bold: true });
      else if (m[5] !== undefined) walk(m[5], { ...style, italic: true });
      else if (m[6] !== undefined) walk(m[6], style);
      else if (m[7] !== undefined) walk(m[7], { ...style, link: safeLink(m[8]) || undefined });
      else if (m[9] !== undefined) push(m[9], style);
      else push("", { ...style, break: true });
      last = pattern.lastIndex;
    }
    push(part.slice(last), style);
  };
  walk(text, {});
  return runs.map(clean);
};

const clean = (run) => Object.fromEntries(Object.entries(run).filter(([, v]) => v !== undefined && v !== false));
const sameStyle = (a, b) => !!a.bold === !!b.bold && !!a.italic === !!b.italic && !!a.code === !!b.code && a.link === b.link;
const safeLink = (url) => (/^(https?:|mailto:)/i.test(String(url || "")) ? String(url) : "");

/** runs의 글자만. 제목·시트 이름·찾기에 쓴다. */
export const runsText = (runs) => (runs || []).map((r) => (r.break ? "\n" : r.text)).join("");

const splitRow = (line) => {
  let body = line.trim();
  if (body.startsWith("|")) body = body.slice(1);
  if (body.endsWith("|") && !body.endsWith("\\|")) body = body.slice(0, -1);
  const cells = [];
  let cur = "";
  let inCode = false;
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === "\\" && body[i + 1] === "|") {
      cur += "|";
      i += 1;
    } else if (ch === "`") {
      inCode = !inCode;
      cur += ch;
    } else if (ch === "|" && !inCode) {
      cells.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  cells.push(cur.trim());
  return cells;
};

const isTableStart = (lines, i) => lines[i].includes("|") && i + 1 < lines.length && TABLE_DELIM.test(lines[i + 1].trim()) && lines[i + 1].includes("-");

/**
 * @param {string} content 화면에 보인 답(마크다운 또는 HTML 문서)
 * @returns {object[]} 블록 목록
 */
export const parseBlocks = (content) => {
  const source = looksLikeHtmlDocument(content) ? htmlToMarkdown(content) : String(content || "");
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let para = [];
  const flushPara = () => {
    if (!para.length) return;
    const runs = parseInline(para.map((line) => line.trim()).join("\n"));
    // 한 문단 안의 줄바꿈은 화면처럼 줄바꿈으로 남긴다(채팅 답은 줄마다 뜻이 다르다).
    const withBreaks = [];
    for (const run of runs) {
      if (run.break || !run.text.includes("\n")) {
        withBreaks.push(run);
        continue;
      }
      run.text.split("\n").forEach((piece, idx) => {
        if (idx) withBreaks.push({ text: "", break: true });
        if (piece) withBreaks.push({ ...run, text: piece });
      });
    }
    if (runsText(withBreaks).trim()) blocks.push({ type: "paragraph", runs: withBreaks });
    para = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fence = line.match(FENCE);
    if (fence) {
      flushPara();
      const marker = fence[1];
      const lang = fence[2] || "";
      const body = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith(marker)) {
        body.push(lines[i]);
        i += 1;
      }
      if (!SKIP_FENCE_LANG.test(lang)) blocks.push({ type: "code", text: body.join("\n") });
      continue;
    }
    if (!line.trim()) {
      flushPara();
      continue;
    }
    const heading = line.match(HEADING);
    if (heading) {
      flushPara();
      blocks.push({ type: "heading", level: heading[1].length, runs: parseInline(headingText(heading[2])) });
      continue;
    }
    if (RULE.test(line)) {
      flushPara();
      blocks.push({ type: "rule" });
      continue;
    }
    if (isTableStart(lines, i)) {
      flushPara();
      const header = splitRow(line);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes("|")) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      i -= 1;
      const width = Math.max(header.length, ...rows.map((r) => r.length));
      const pad = (cells) => Array.from({ length: width }, (_, k) => parseInline(cells[k] || ""));
      blocks.push({ type: "table", header: pad(header), rows: rows.map(pad) });
      continue;
    }
    const quote = line.match(QUOTE);
    if (quote) {
      flushPara();
      const body = [quote[1]];
      while (i + 1 < lines.length && QUOTE.test(lines[i + 1])) {
        i += 1;
        body.push(lines[i].match(QUOTE)[1]);
      }
      blocks.push({ type: "quote", runs: parseInline(body.join(" ").trim()) });
      continue;
    }
    const item = line.match(LIST_ITEM);
    if (item) {
      flushPara();
      const ordered = /\d/.test(item[2]);
      const list = { type: "list", ordered, start: ordered ? parseInt(item[2], 10) || 1 : 1, items: [] };
      const baseIndent = item[1].replace(/\t/g, "    ").length;
      let cur = null;
      for (; i < lines.length; i += 1) {
        const l = lines[i];
        const m = l.match(LIST_ITEM);
        if (m) {
          const indent = m[1].replace(/\t/g, "    ").length;
          const sameKind = /\d/.test(m[2]) === ordered;
          if (indent <= baseIndent && !sameKind) break;
          cur = { level: Math.min(4, Math.max(0, Math.floor((indent - baseIndent) / 2))), text: m[3] };
          list.items.push(cur);
          continue;
        }
        // 들여 쓴 이어 쓰기 줄은 앞 항목에 붙인다. 빈 줄 뒤에 같은 목록이 이어지면 한 목록으로 본다.
        if (l.trim() && /^\s+/.test(l) && cur && !HEADING.test(l)) {
          cur.text += `\n${l.trim()}`;
          continue;
        }
        if (!l.trim() && i + 1 < lines.length && LIST_ITEM.test(lines[i + 1])) {
          const next = lines[i + 1].match(LIST_ITEM);
          if (/\d/.test(next[2]) === ordered || next[1].length > baseIndent) continue;
        }
        break;
      }
      i -= 1;
      list.items = list.items.map((it) => ({ level: it.level, runs: parseInline(it.text) }));
      blocks.push(list);
      continue;
    }
    para.push(line);
  }
  flushPara();
  return blocks;
};

/** 파일 제목: 첫 제목, 없으면 첫 굵은 줄·첫 줄. 비면 "". */
export const titleFromBlocks = (blocks) => {
  const first = blocks.find((b) => b.type === "heading") || blocks.find((b) => b.type === "paragraph");
  if (!first) return "";
  return runsText(first.runs).split("\n")[0].replace(/\s+/g, " ").trim().slice(0, 80);
};
