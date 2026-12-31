/**
 * 쓰는 중인 마크다운을 어디까지 그릴지 정한다.
 *
 * 덜 온 글을 그대로 그리면 별표가 비쳤다가 굵은 글로 바뀌고, 표가 막대 줄로 보였다가 표로 바뀐다. 그래서 더 와야 모양이 정해지는
 * 꼬리는 그리지 않고 기다린다. 웹 문서와 HTML은 끝난 뒤 카드로 보이므로 그 앞까지만 그린다.
 */

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/;
/** 끝난 답에서 카드로 바뀌는 코드 블록(webDoc.ts) */
const DOC_FENCE = /^(html|html-app|canvas)(:|$)/i;
/** 답이 HTML 문서이면 끝난 뒤 카드로 접힌다(draftPreview.looksLikeDocumentHtml). */
const DOC_TAG = /^\s*<(!doctype|html|head|body|style|div|section|article|p|h[1-6]|ul|ol|table)\b/i;
const TABLE_ROW = /^\s*\|/;
/** 글 없이 표시만 온 줄: 제목·목록·인용 */
const BARE_MARK = /^\s*(#{1,6}|[-*+>]|\d{1,3}[.)])\s*$/;

/** 줄 안에서 짝이 덜 온 표시(굵게·기울임·코드·링크)가 시작하는 곳. 없으면 -1 */
const openMark = (line: string): number => {
  let bold = -1;
  let code = -1;
  for (let at = 0; at < line.length; at += 1) {
    if (line[at] === "\\") at += 1;
    else if (line[at] === "`") code = code < 0 ? at : -1;
    else if (code < 0 && line.startsWith("**", at)) {
      bold = bold < 0 ? at : -1;
      at += 1;
    }
  }
  const link = /!?\[[^\]]*(\](\([^)]*)?)?$/.exec(line);
  const starts = [bold, code, link ? link.index : -1].filter((at) => at >= 0);
  return starts.length ? Math.min(...starts) : -1;
};

/** upTo까지 받은(또는 보일 차례가 된) 글에서 지금 그릴 글. whole이면 글이 다 온 것이라 자르지 않는다. */
export const cutForDrawing = (text: string, upTo = text.length, whole = false): string => {
  if (whole && upTo >= text.length) return text;
  // 낱말 가운데서 끊지 않는다.
  let end = Math.min(upTo, text.length);
  if (end < text.length) while (end > 0 && !/\s/.test(text[end])) end -= 1;

  const lines = text.slice(0, end).split("\n");
  let fence = "";
  for (let at = 0; at < lines.length; at += 1) {
    const mark = FENCE.exec(lines[at]);
    if (fence) {
      if (mark && !mark[2] && mark[1].startsWith(fence)) fence = "";
    } else if (mark) {
      if (DOC_FENCE.test(mark[2])) return lines.slice(0, at).join("\n").trimEnd();
      fence = mark[1];
    } else if (DOC_TAG.test(lines[at])) return lines.slice(0, at).join("\n").trimEnd();
  }
  if (fence) return lines.join("\n");

  let last = lines.length - 1;
  // 표는 한 줄이 다 온 뒤에, 그리고 머리와 가름줄이 다 온 뒤에 그린다.
  if (TABLE_ROW.test(lines[last])) {
    const ended = text[end] === "\n" && lines[last].trimEnd().endsWith("|");
    if (!ended) lines.length = last;
    let head = lines.length;
    while (head > 0 && TABLE_ROW.test(lines[head - 1])) head -= 1;
    if (lines.length - head < 2) lines.length = head;
    return lines.join("\n").trimEnd();
  }
  while (last >= 0 && BARE_MARK.test(lines[last])) last -= 1;
  lines.length = last + 1;
  if (last >= 0) {
    const open = openMark(lines[last]);
    if (open >= 0) lines[last] = lines[last].slice(0, open);
    if (BARE_MARK.test(lines[last])) lines.length = last;
  }
  return lines.join("\n").trimEnd();
};
