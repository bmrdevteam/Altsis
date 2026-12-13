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
