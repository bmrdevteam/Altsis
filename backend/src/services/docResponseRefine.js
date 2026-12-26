/**
 * 기안문(docResponse) 칸을 양식의 작성 칸 단위로 다룬다(#868).
 *
 * 다듬기에서 지금 응답을 그대로 병합 바탕으로 쓰면, 작성 칸이 이미 채워져 남지 않으므로 빈칸 추론이
 * 「교감」「옛 제목」처럼 기존 값을 칸으로 잡았다. 모델이 (작성) 칸으로 채우면 맞는 칸이 없어 새 글이
 * 표 줄 끝에 붙고 옛 제목·본문은 그대로 남았다. 그래서 지금 응답을 양식 원본에 맞춰 칸마다 값을 읽어
 * 두고, 모델은 바꿀 칸만 쓰며, 병합은 코드가 양식 원본에 칸별로 넣는다. 모델이 쓰지 않은 칸은 지금 값을 지킨다.
 */
import {
  describeDocResponseSlotsForPrompt,
  extractDocResponseSlots,
  fillDocResponseSlotsInOrder,
  resolveDocResponseSlots,
} from "./formResponseSlots.js";
import { redactImages } from "./docResponseText.js";
import { bodyText } from "./docForm/body.js";

/** 이보다 긴 양식은 칸 맞추기를 하지 않는다(정규식 비용). */
const ALIGN_MAX_CHARS = 40000;
const ALIGN_MAX_SLOTS = 80;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 양식 글 조각을 공백 차이(표 정렬 칸 수 등)를 견디는 패턴으로. */
const literalPattern = (text) =>
  String(text || "")
    .split(/\s+/)
    .map(escapeRe)
    .join("\\s*");

/** 칸이 표 칸 안에 있으면 값에 「|」가 들어갈 수 없다(되짚기를 줄이고 표 줄을 넘지 않게). */
const slotValuePattern = (template, slot) => {
  const lineStart = template.lastIndexOf("\n", slot.start - 1) + 1;
  const lineEndRaw = template.indexOf("\n", slot.end);
  const line = template.slice(lineStart, lineEndRaw < 0 ? template.length : lineEndRaw);
  return line.includes("|") ? "([^|\\n]*?)" : "([\\s\\S]*?)";
};

/** 칸 값 자리: 마크다운 표 줄 안이면 「|」를, HTML 칸 안이면 칸 끝을 넘지 않는다(되짚기를 줄이고 다른 칸으로 새지 않게). */
const rawValuePattern = (template, slot) => {
  if (slot.cell === "html") return "((?:(?!</t[dh]>)[\\s\\S])*?)";
  return slotValuePattern(template, slot);
};

/** 양식 원본 글 그대로 맞추기: 공백 차이만 견딘다. */
const readByRawText = (tpl, cur, slots) => {
  let pattern = "^\\s*";
  let pos = 0;
  for (const slot of slots) {
    pattern += literalPattern(tpl.slice(pos, slot.start)) + rawValuePattern(tpl, slot);
    pos = slot.end;
  }
  pattern += literalPattern(tpl.slice(pos)) + "\\s*$";
  const m = cur.match(new RegExp(pattern));
  return m ? slots.map((_, i) => String(m[i + 1] || "")) : null;
};

const MARK = (i) => `\uE000${i}\uE001`;
const MARK_RE = /\uE000(\d+)\uE001/g;

const ENTITIES = { "&nbsp;": " ", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&amp;": "&" };
const MD_RULE_LINE = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;

/**
 * 맞추기용 읽기 글: 태그·그림·마크다운 꾸밈·표 구분 줄을 지우고, HTML 표 줄도 마크다운 표 줄처럼 「| 칸 | 칸 |」로 쓴다.
 * 편집기가 마크다운 표를 HTML로 다시 쓰거나(#2481) 속성·꾸밈을 바꿔도 같은 글이 되고, 빈 칸도 「|」 수로 남는다.
 */
const alignText = (text) =>
  String(text || "")
    .replace(/<<KEEP_IMAGE_\d+>>/g, "")
    .replace(/<img\b[^>]*>/gi, "[그림]")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "[그림]")
    .replace(/<tr\b[^>]*>/gi, "\n| ")
    .replace(/<\/p>\s*(?=<\/t[dh]>)/gi, "")
    .replace(/<\/(td|th)>\s*/gi, " | ")
    .replace(/<(br|\/p|\/tr|\/li|\/h[1-6]|\/div)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(nbsp|lt|gt|quot|#39|amp);/g, (m) => ENTITIES[m])
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line) => line && !MD_RULE_LINE.test(line))
    .map((line) => line.replace(/^#{1,6}\s+|^>\s?/, "").replace(/\*\*|__|~~/g, ""))
    .join("\n");

/** 글 조각을 공백 차이를 견디는 패턴으로. 표 칸 경계(「|」)는 하나씩 맞춰 빈 칸이 다른 칸으로 밀리지 않게 한다. */
const loosePattern = (text) =>
  String(text || "")
    .replace(/\|/g, " | ")
    .split(/\s+/)
    .filter(Boolean)
    .map(escapeRe)
    .join("\\s*");

/**
 * 읽기 글로 맞추기: 양식의 칸 자리에 표시를 넣고 양쪽을 같은 읽기 글로 바꾼 뒤 칸 위치(앞뒤 글 사이)로 값을 읽는다.
 * 편집기가 표·문단을 HTML로 다시 쓰거나 꾸밈을 바꿔도 칸의 앞뒤 글이 같으면 맞는다. 값은 꾸밈 없는 글이다.
 */
const readByReadingText = (tpl, cur, slots) => {
  let marked = tpl;
  for (let i = slots.length - 1; i >= 0; i -= 1) {
    marked = marked.slice(0, slots[i].start) + MARK(i) + marked.slice(slots[i].end);
  }
  const tplText = alignText(marked);
  const order = [...tplText.matchAll(MARK_RE)].map((m) => Number(m[1]));
  if (order.length !== slots.length || order.some((n, i) => n !== i)) return null;
  const pieces = tplText.split(MARK_RE).filter((_, i) => i % 2 === 0);
  const inCell = slots.map((slot) => slot.cell === "html" || slot.cell === "md" || slotValuePattern(tpl, slot) !== "([\\s\\S]*?)");
  let pattern = "^\\s*";
  pieces.forEach((piece, i) => {
    pattern += `${loosePattern(piece)}\\s*`;
    if (i < slots.length) pattern += `${inCell[i] ? "([^|]*?)" : "([\\s\\S]*?)"}\\s*`;
  });
  const m = alignText(cur).match(new RegExp(`${pattern}$`));
  return m ? slots.map((_, i) => String(m[i + 1] || "")) : null;
};

/**
 * 지금 응답이 양식 원본의 작성 칸(명시 칸, 없으면 빈 표 칸 추론) 자리에 넣은 값을 칸 순서대로 읽는다.
 * 원본 글 그대로 먼저 맞추고, 안 되면 읽기 글로 칸 위치를 맞춘다(#2481: 편집기가 고친 표).
 * 비어 있거나 칸 표시 그대로인 칸은 ""이다. 양식에 칸이 없거나 골격이 달라 맞출 수 없으면 null.
 * @param {string} template 양식 원본
 * @param {string} current 지금 응답
 * @returns {string[] | null}
 */
export const readDocResponseSlotValues = (template, current) => {
  // 로고 등 data URL 그림은 자리표시로 바꿔 맞춘다(그림 글자로 길이 한도를 넘거나 정규식이 느려지지 않게).
  const tpl = redactImages(template);
  const cur = redactImages(current);
  if (!tpl.trim() || !cur.trim()) return null;
  if (tpl.length > ALIGN_MAX_CHARS || cur.length > ALIGN_MAX_CHARS) return null;
  const slots = resolveDocResponseSlots(tpl);
  if (!slots.length || slots.length > ALIGN_MAX_SLOTS) return null;
  const read = readByRawText(tpl, cur, slots) || readByReadingText(tpl, cur, slots);
  if (!read) return null;
  return slots.map((slot, i) => {
    const v = read[i].trim();
    if (v === String(slot.raw || "").trim() || v === alignText(slot.raw).trim() || v.includes("<<KEEP_IMAGE_")) return "";
    return alignText(v).trim() ? bodyText(v).trim() : "";
  });
};

/**
 * 다듬기에서 기안문 칸의 바탕을 정한다. 양식 원본에 칸이 있으면 늘 양식 원본을 바탕으로 쓴다(#2481).
 * 지금 응답을 칸에 맞출 수 있으면 칸별 지금 값을 함께 돌려주고, 맞출 수 없으면 currentValues는 null이다:
 * 옛 응답을 바탕으로 빈칸을 추론하면 빈 「경유」 칸에 새 본문이 들어가고 옛 글이 남았다.
 * 양식 원본에 칸이 없으면 null(지금 응답을 바탕으로).
 * @returns {{ base: string, currentValues: string[] | null } | null}
 */
export const docResponseRefinePlan = ({ writeMode, template, current }) => {
  if (writeMode !== "refine") return null;
  const tpl = String(template || "").trim();
  if (!tpl || !resolveDocResponseSlots(tpl).length) return null;
  return { base: tpl, currentValues: readDocResponseSlotValues(tpl, current) };
};

/**
 * 프롬프트의 작성 칸 목록에 칸별 지금 값을 붙인다(값이 있는 칸만).
 * 지금 응답이 있는데 칸에 맞추지 못했으면 옛 글은 참고만 하고 칸을 모두 새로 쓰라고 덧붙인다.
 */
export const describeRefineSlots = (base, currentValues, hasCurrent = false) => {
  const lines = describeDocResponseSlotsForPrompt(base).list.split("\n").filter(Boolean);
  const list = lines
    .map((line, i) => {
      const now = String(currentValues?.[i] || "").replace(/\s+/g, " ").trim();
      return now ? `${line} — 지금 값: ${now.slice(0, 200)}` : line;
    })
    .join("\n");
  return !currentValues && hasCurrent ? `${list}\n(지금 응답은 칸별로 읽지 못했습니다. 「현재 응답 JSON」의 옛 글은 참고만 하고 위 칸을 모두 SLOT으로 새로 쓰세요.)` : list;
};

/**
 * 병합본에서 모델이 쓰지 않은 작성 칸을 지킬 값(다듬기의 지금 값, 재시도 때는 앞서 채운 값)으로 채운다.
 * 지킬 값이 없거나 병합본을 양식 칸에 맞출 수 없으면 병합본 그대로.
 */
export const keepCurrentSlotValues = (base, merged, keepValues) => {
  if (!Array.isArray(keepValues) || !keepValues.some(Boolean)) return merged;
  const written = readDocResponseSlotValues(base, merged);
  const slots = resolveDocResponseSlots(base);
  if (!written || written.length !== slots.length) return merged;
  const values = written.map((v, i) => v || keepValues[i] || null);
  return fillDocResponseSlotsInOrder(base, values, slots);
};

/** 병합본에 아직 채워지지 않은 작성 칸 표시(「(본문 작성)」 등)를 순서대로. */
export const unfilledDocResponseSlots = (merged) =>
  extractDocResponseSlots(merged).map((slot) => slot.raw);

/**
 * 문서 칸의 작성 자리를 몇 곳 채웠는지와 채우지 못한 자리를 답에 붙일 한 줄. 없으면 "".
 * 「1개 필드」만 말하면 문서 칸 하나 안의 표 네 자리를 다 채웠는데도 「1개 칸만 채웠다」로 읽혔다(#2407).
 * @param {Array<{ label: string, slots: string[], total?: number }>} gaps total은 양식 틀의 작성 자리 수
 */
export const docResponseGapsNote = (gaps) => {
  const list = (gaps || []).filter((g) => g && ((g.slots && g.slots.length) || g.total > 0));
  if (!list.length) return "";
  const name = (g) => `「${g.label || "기안문"}」`;
  const done = list.filter((g) => g.total > 0 && !(g.slots && g.slots.length)).map((g) => `${name(g)} 작성 자리 ${g.total}곳`);
  const left = list.filter((g) => g.slots && g.slots.length).map((g) => `${name(g)} ${g.slots.join(", ")}`);
  return `${done.length ? ` 문서 칸 ${done.join(", ")}을 모두 채웠습니다.` : ""}${left.length ? ` 채우지 못한 칸: ${left.join(" / ")}. 직접 채우거나 내용을 더 알려 주세요.` : ""}`;
};
