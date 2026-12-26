/**
 * 양식 초안의 칸 짧게 쓰기.
 *
 * 모델이 칸마다 id·색·굵기·정렬을 모두 적어, 월~금 7교시 시간표 하나에 6,700자를 쓰고 28초가 걸렸다
 * (2026-12-26 스킬 6차 sk-form-timetable). 뜻만 짧게 적게 하고 모양은 코드가 입힌다.
 * 모양을 따로 정할 칸이나 데이터 연결 칸은 전처럼 객체로 쓴다.
 */
const HEAD = { isHeader: true, fontWeight: 700, backgroundColor: "#eef2ff", align: "center" };
const LABEL = { fontWeight: 600, backgroundColor: "#f8fafc", align: "center" };
const FILL = /^\[(check|input)\s+([^\]]+?)\s*(\*?)\]$/;

/** 모델에게 알려 주는 짧게 쓰기 규칙(새로 만들 때만). */
export const SHORT_CELL_HINT = `- 표의 칸은 되도록 글자 하나로 짧게 쓰세요. 색·굵기·정렬·id는 저절로 붙습니다: "# 글"=머리 칸, "## 글"=줄 이름 칸, "글"=고정 글, "[check 저장이름]"=체크 칸, "[input 칸이름]"=적는 칸(필수면 "[input 칸이름*]"), ""=빈 칸.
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
  return { type: "paragraph", data: { text } };
};
