/**
 * 보드 글 쓰기 카드·결과에 쓰는 글자 도우미(write_post에서 옮김, #866). 도메인을 import하지 않는다.
 */

export const chars = (text) => String(String(text || "").length).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
export const lengthNote = (text) => `본문 ${chars(text)}자`;
export const firstLine = (text) => {
  const line = String(text || "").split("\n").map((row) => row.replace(/^[#>*\-\s]+/, "").trim()).find(Boolean) || "";
  return line.length > 60 ? `${line.slice(0, 60)}…` : line;
};

/** 카드에 보일 한 줄: 마크다운 기호(머리 #, 목록 -, 굵게 **)를 걷고 40자로 자른다. */
export const clip = (line) => {
  const plain = String(line).replace(/^(?:[#>*\-\s]+|\d+\.\s+)+/, "").replace(/\*\*|__|`/g, "").trim();
  return plain.length > 40 ? `${plain.slice(0, 40)}…` : plain;
};
/** 카드 표에 보일 본문: 마크다운 머리·목록 기호를 걷고 줄을 「 / 」로 잇는다(카드 칸은 200자에서 잘림). */
export const plainBody = (text) =>
  String(text || "")
    .split("\n")
    .map((row) => row.replace(/^[#>*\-\s]+/, "").replace(/\*\*/g, "").trim())
    .filter(Boolean)
    .join(" / ");
/** 글쓰기 확인 카드의 표(#706): 누르기 전에 본문까지 본다(2026-12-16 기준선 fd-board-post: 요약은 글자 수와 첫 줄만). */
export const postCard = (boardName, data, publish) => ({
  fields: [
    { label: "보드", value: boardName },
    { label: "제목", value: data.title },
    { label: "공개", value: publish ? "바로 공개" : "비공개 초안" },
    { label: "본문", value: plainBody(data.content) },
  ],
});
export const bodyLines = (text) => String(text || "").split("\n").map((line) => line.trim()).filter(Boolean);

/** 본문을 바꿀 때 카드에 적을 말: 바뀐 줄 수와 첫 곳. 사용자가 "그곳만" 바뀌는지 눌러 보기 전에 안다. */
export const bodyChange = (before, after) => {
  const was = bodyLines(before);
  const now = bodyLines(after);
  const removed = was.filter((line) => !now.includes(line));
  const added = now.filter((line) => !was.includes(line));
  if (!removed.length && !added.length) return `본문 줄바꿈만 바뀜(${chars(before)}자 → ${chars(after)}자)`;
  const where = removed.length && added.length ? `"${clip(removed[0])}" → "${clip(added[0])}"` : removed.length ? `빠지는 줄 "${clip(removed[0])}"` : `새 줄 "${clip(added[0])}"`;
  const counts = [removed.length ? `${removed.length}줄 빠짐` : "", added.length ? `${added.length}줄 들어감` : ""].filter(Boolean).join(", ");
  return `본문 ${counts}(첫 곳 ${where}, ${chars(before)}자 → ${chars(after)}자)`;
};

export const squashTitle = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
export const postTarget = (input = {}) =>
  input.action === "create" ? `create:${input.board}:${squashTitle(input.title)}` : `${input.action}:${input.post || ""}`;

const READ_BACK_MAX = 1500;
/** 저장한 글(제목·본문). 결과에 실을 때 쓴다. */
export const savedPostText = (title, content) => {
  const body = String(content || "").trim();
  const shown = body.length > READ_BACK_MAX ? `${body.slice(0, READ_BACK_MAX)}…(뒤는 글에서)` : body || "(본문 없음)";
  return `저장된 글\n제목: ${String(title || "").trim()}\n본문:\n${shown}`;
};

export const nextContent = (post, data) => {
  const base = data.content !== undefined ? data.content : String(post.content || "");
  return data.append ? `${base.replace(/\s+$/, "")}\n\n${data.append}` : base;
};

/** 줄 머리가 마크다운 구조(목록·표·인용·제목·번호)인가. 이런 줄 사이 줄바꿈은 마크다운이 그대로 지킨다. */
const STRUCTURED = /^\s*(?:[-*+>#|]|\d+[.)]\s|```)/;
/**
 * 사용자가 줄을 나눠 준 본문은 저장 뒤에도 줄이 나뉘어야 한다(#1378). 보드 글은 마크다운이라 한 줄바꿈(\n)은
 * 한 문단으로 합쳐 보였다. 글자 줄끼리 맞닿은 한 줄바꿈만 문단 나눔(\n\n)으로 바꾼다. 목록·표·코드 안은 그대로 둔다.
 */
export const keepLineBreaks = (text) => {
  if (typeof text !== "string" || !text.includes("\n")) return text;
  const lines = text.split("\n");
  let fenced = false;
  const out = [];
  lines.forEach((line, i) => {
    if (line.trim().startsWith("```")) fenced = !fenced;
    out.push(line);
    const next = lines[i + 1];
    const plain = (one) => one.trim() && !STRUCTURED.test(one) && !/(?: {2}|\\)$/.test(one);
    if (!fenced && next !== undefined && plain(line) && plain(next)) out.push("");
  });
  return out.join("\n");
};

const flat = (text) => String(text || "").replace(/\s+/g, "");

/**
 * 모델이 덧붙일 줄을 넣은 본문 전체(content)와 그 줄(append)을 함께 주면 같은 줄이 두 번 들어갔다(#1490: 「본문 끝에 한 줄만」이
 * 카드부터 2줄). nextContent는 content 뒤에 append를 붙이므로, content 끝이 이미 그 줄이면 append를 뺀다.
 */
export const withoutDoubledAppend = (data) => {
  if (typeof data.content !== "string" || typeof data.append !== "string" || !flat(data.append)) return data;
  if (!flat(data.content).endsWith(flat(data.append))) return data;
  const { append: _same, ...rest } = data;
  return rest;
};

/** 쓰기 입력의 본문(content·append)에 keepLineBreaks를 건다. 카드와 저장이 같은 본문을 쓰게 plan 맨 앞에서. */
export const withLineBreaks = (asked) => {
  const data = withoutDoubledAppend(asked);
  return {
    ...data,
    ...(typeof data.content === "string" ? { content: keepLineBreaks(data.content) } : {}),
    ...(typeof data.append === "string" ? { append: keepLineBreaks(data.append) } : {}),
  };
};

/**
 * 고친 본문이 지금 본문의 줄을 대부분 그대로 둔 부분 고치기인가. 그렇다면 모델은 이미 본문을 보고 고친 것이라
 * 「지금 본문 먼저 보기」를 건너뛴다. 예전에는 이번 턴 첫 고치기면 늘 본문만 보여 주고 다시 부르라 했는데,
 * 표 칸 하나 바꾸기에서 모델이 다시 부르지 않아 카드 없이 끝났다(#2151 70R). 줄 셋 이상인 본문에서 바꾼 줄이 적을 때만.
 */
export const keepsMostLines = (before, after) => {
  const lines = (text) => String(text || "").split("\n").map((line) => line.trim()).filter(Boolean);
  const old = lines(before);
  if (old.length < 3) return false;
  const now = new Set(lines(after));
  const kept = old.filter((line) => now.has(line)).length;
  return kept >= old.length - 2 && kept / old.length >= 0.6;
};

