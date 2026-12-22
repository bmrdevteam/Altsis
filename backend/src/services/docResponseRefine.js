/**
 * 기안문(docResponse) 칸을 양식의 작성 칸 단위로 다룬다(#868).
 *
 * 다듬기에서 지금 응답을 그대로 병합 바탕으로 쓰면, 작성 칸이 이미 채워져 남지 않으므로 빈칸 추론이
 * 「교감」「옛 제목」처럼 기존 값을 칸으로 잡았다. 모델이 (작성) 칸으로 채우면 맞는 칸이 없어 새 글이
 * 표 줄 끝에 붙고 옛 제목·본문은 그대로 남았다. 그래서 지금 응답을 양식 원본에 맞춰 칸마다 값을 읽어
 * 두고, 모델은 바꿀 칸만 쓰며, 병합은 코드가 양식 원본에 칸별로 넣는다. 모델이 쓰지 않은 칸은 지금 값을 지킨다.
 */
import {
  extractDocResponseSlots,
  fillDocResponseSlotsInOrder,
} from "./formResponseSlots.js";

/** 이보다 긴 양식은 칸 맞추기를 하지 않는다(정규식 비용). */
const ALIGN_MAX_CHARS = 40000;
const ALIGN_MAX_SLOTS = 40;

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

/**
 * 지금 응답이 양식 원본의 작성 칸 자리에 넣은 값을 칸 순서대로 읽는다.
 * 비어 있거나 칸 표시 그대로인 칸은 ""이다. 양식에 작성 칸이 없거나 골격이 달라 맞출 수 없으면 null.
 * @param {string} template 양식 원본
 * @param {string} current 지금 응답
 * @returns {string[] | null}
 */
export const readDocResponseSlotValues = (template, current) => {
  const tpl = String(template || "");
  const cur = String(current || "");
  if (!tpl.trim() || !cur.trim()) return null;
  if (tpl.length > ALIGN_MAX_CHARS || cur.length > ALIGN_MAX_CHARS) return null;
  const slots = extractDocResponseSlots(tpl);
  if (!slots.length || slots.length > ALIGN_MAX_SLOTS) return null;
  let pattern = "^\\s*";
  let pos = 0;
  for (const slot of slots) {
    pattern += literalPattern(tpl.slice(pos, slot.start)) + slotValuePattern(tpl, slot);
    pos = slot.end;
  }
  pattern += literalPattern(tpl.slice(pos)) + "\\s*$";
  const m = cur.match(new RegExp(pattern));
  if (!m) return null;
  return slots.map((slot, i) => {
    const v = String(m[i + 1] || "").trim();
    return v === slot.raw ? "" : v;
  });
};

/**
 * 다듬기에서 기안문 칸의 바탕을 정한다. 지금 응답을 양식 원본의 칸에 맞출 수 있으면 양식 원본을 바탕으로
 * 쓰고 칸별 지금 값을 함께 돌려준다. 맞출 수 없으면 null(기존 방식: 지금 응답을 바탕으로 빈칸 추론).
 * @returns {{ base: string, currentValues: string[] } | null}
 */
export const docResponseRefinePlan = ({ writeMode, template, current }) => {
  if (writeMode !== "refine") return null;
  const values = readDocResponseSlotValues(template, current);
  if (!values) return null;
  return { base: String(template || "").trim(), currentValues: values };
};

/** 프롬프트의 작성 칸 목록에 칸별 지금 값을 붙인다(값이 있는 칸만). */
export const describeRefineSlots = (base, currentValues) =>
  extractDocResponseSlots(base)
    .map((slot, i) => {
      const now = String(currentValues?.[i] || "").replace(/\s+/g, " ").trim();
      return now ? `${i + 1}. ${slot.raw} — 지금 값: ${now.slice(0, 200)}` : `${i + 1}. ${slot.raw}`;
    })
    .join("\n");

/**
 * 병합본에서 모델이 쓰지 않은 작성 칸을 지킬 값(다듬기의 지금 값, 재시도 때는 앞서 채운 값)으로 채운다.
 * 지킬 값이 없거나 병합본을 양식 칸에 맞출 수 없으면 병합본 그대로.
 */
export const keepCurrentSlotValues = (base, merged, keepValues) => {
  if (!Array.isArray(keepValues) || !keepValues.some(Boolean)) return merged;
  const written = readDocResponseSlotValues(base, merged);
  if (!written) return merged;
  const values = written.map((v, i) => v || keepValues[i] || null);
  return fillDocResponseSlotsInOrder(base, values, extractDocResponseSlots(base));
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
