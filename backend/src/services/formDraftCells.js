/**
 * 양식 초안의 칸: 짧게 쓰기와 허용하는 모양.
 *
 * 모델이 칸마다 id·색·굵기·정렬을 모두 적어, 월~금 7교시 시간표 하나에 6,700자를 쓰고 28초가 걸렸다
 * (2026-12-26 스킬 6차 sk-form-timetable). 뜻만 짧게 적게 하고 모양은 코드가 입힌다.
 * 모양을 따로 정할 칸이나 데이터 연결 칸은 전처럼 객체로 쓴다.
 */
const HEAD = { isHeader: true, fontWeight: 700, backgroundColor: "#eef2ff", align: "center" };
const LABEL = { fontWeight: 600, backgroundColor: "#f8fafc", align: "center" };
/** 글과 한 칸에 섞어 쓴 체크·입력. 채우는 칸은 글을 보여 주지 못해, 손으로 표시할 자리로 푼다(2026-12-26 fix47a sk-form-club). */
const MIXED = /\[(check|input)\s+[^\]]+\]/g;
const FILL = /^\[(check|input)\s+([^\]]+?)\s*(\*?)\]$/;

/** 모델에게 알려 주는 짧게 쓰기 규칙(새로 만들 때만). */
export const SHORT_CELL_HINT = `- 표의 칸은 되도록 글자 하나로 짧게 쓰세요. 색·굵기·정렬·id는 저절로 붙습니다: "# 글"=머리 칸, "## 글"=줄 이름 칸, "글"=고정 글, "[check 저장이름]"=체크 칸, "[input 칸이름]"=적는 칸(필수면 "[input 칸이름*]"), ""=빈 칸. [ ]로 쓰는 칸에는 다른 글을 섞지 말고, 문장은 옆 칸에 쓰세요.
- time·timeRange·select·data 칸과 모양을 따로 정할 칸만 { } 객체로 쓰세요.`;

/** 짧게 쓴 칸을 칸 객체로 편다. 객체는 그대로, 그 밖의 값은 빈 칸. */
export const expandCell = (raw) => {
  if (typeof raw === "number") return { type: "paragraph", data: { text: String(raw) } };
  if (typeof raw !== "string") return raw || {};
  const text = raw.trim();
  const fill = text.match(FILL);
  if (fill?.[1] === "check") return { type: "checkbox", name: fill[2], align: "center", data: { text: "" } };
  if (fill) return { type: "input", name: fill[2], ...(fill[3] ? { required: true } : {}), data: { text: "" } };
  if (text.startsWith("## ")) return { type: "paragraph", ...LABEL, data: { text: text.slice(3).trim() } };
  if (text.startsWith("# ")) return { type: "paragraph", ...HEAD, data: { text: text.slice(2).trim() } };
  return { type: "paragraph", data: { text: text.replace(MIXED, (_, kind) => (kind === "check" ? "☐" : "________")) } };
};

const FONT_WEIGHTS = new Set([400, 500, 600, 700]);
const ALIGN_VALUES = new Set(["left", "center", "right"]);
const BORDER_STYLES = new Set(["solid", "none", "dashed", "dotted"]);
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const RGB_COLOR_RE =
  /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/i;

const looksUnsafeCss = (value) =>
  /url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:|<|>/i.test(
    String(value || "")
  );

const normalizeColor = (raw) => {
  const s = String(raw ?? "").trim();
  if (!s || looksUnsafeCss(s)) return undefined;
  if (HEX_COLOR_RE.test(s)) return s.toLowerCase();
  const m = s.match(RGB_COLOR_RE);
  if (!m) return undefined;
  const r = Number(m[1]);
  const g = Number(m[2]);
  const b = Number(m[3]);
  if ([r, g, b].some((n) => n > 255)) return undefined;
  if (m[4] != null) {
    const a = Number(m[4]);
    if (!Number.isFinite(a) || a < 0 || a > 1) return undefined;
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgb(${r}, ${g}, ${b})`;
};

const normalizeFontSize = (raw) => {
  const s = String(raw ?? "").trim();
  const m = s.match(/^(\d{1,2})px$/i);
  if (!m) return undefined;
  const n = Number(m[1]);
  if (n < 10 || n > 36) return undefined;
  return `${n}px`;
};

/** 에디터가 쓰는 셀 스타일만 통과. url()/임의 CSS는 버린다. */
export const assignCellStyle = (target, raw, { allowUnsetHeader = false } = {}) => {
  if (!raw || typeof raw !== "object" || !target) return target;
  const bg = normalizeColor(raw.backgroundColor);
  if (bg) target.backgroundColor = bg;
  const fs = normalizeFontSize(raw.fontSize);
  if (fs) target.fontSize = fs;
  const fw = Number(raw.fontWeight);
  if (FONT_WEIGHTS.has(fw)) target.fontWeight = fw;
  const alignRaw = raw.align || raw.textAlign;
  if (ALIGN_VALUES.has(alignRaw)) {
    target.align = alignRaw;
    target.textAlign = alignRaw;
  }
  if (raw.isHeader === true) target.isHeader = true;
  else if (allowUnsetHeader && raw.isHeader === false) target.isHeader = false;
  if (raw.borderWidth != null) {
    const bw = Number(raw.borderWidth);
    if (Number.isFinite(bw) && bw >= 0 && bw <= 8) {
      target.borderWidth = Math.floor(bw);
    }
  }
  const bc = normalizeColor(raw.borderColor);
  if (bc) target.borderColor = bc;
  const bs = String(raw.borderStyle || "").trim();
  if (BORDER_STYLES.has(bs)) target.borderStyle = bs;
  return target;
};
