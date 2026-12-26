/**
 * 응답 문서(기안문·신청서) 양식 읽기와 채우기(2026-12-26). 표의 줄·열, 고르는 칸, 날짜, 이름표를 코드가 읽어 이름 붙은
 * 채울 자리로 낸다. 모델은 자리마다 값만 쓰고, 넣는 일은 코드가 한다(fill.js).
 *
 * 전에는 편집기로 만든 보통 품의서에서 칸 이름이 모두 「<p></p>」로 나갔고, 스무 칸이 넘으면 나머지를 말없이 버렸으며,
 * 「20  년  월  일」·「□ 교구 □ 도서」·「목적:」은 자리로 보지 않았다.
 */
import { cellAt, readTables } from "./tables.js";
import { cellName, tableSlots } from "./cells.js";
import { textSlots } from "./texts.js";

export { applyEdits, parseRows, pickOptions, slotEdits } from "./fill.js";

/** 작성 표시가 없는 양식에서 비어 있는 자리 모두. */
export const blankSlots = (text) => {
  const src = String(text || "");
  if (!src.trim()) return [];
  const tables = readTables(src);
  return [...tableSlots(tables), ...textSlots(src, tables)];
};

const BESIDE = new Set(["rows", "check", "date", "time", "person", "number", "day"]);

/**
 * 작성 표시((작성) 등)가 따로 있는 양식에서 함께 알리는 자리: 품목 줄, 고르는 칸, 날짜·시각, 견본 이름,
 * 그리고 이름 있는 빈 표 칸(「경유」「공개」 — 말했을 때만 채운다).
 */
export const besideExplicit = (slots) =>
  slots
    .filter((slot) => BESIDE.has(slot.kind) || (slot.cell && !slot.kind && slot.name !== "빈칸"))
    .map((slot) => ({ ...slot, optional: true }));

const WRITE_WORDS = ["입력하세요", "작성", "기입", "입력", "내용"];
/** 표시 글 자체가 말하는 이름: 「(제목 작성)」 → 「제목」. 없으면 "". */
const ownName = (raw) => {
  const inner = String(raw || "").trim().slice(1, -1).trim();
  const tail = WRITE_WORDS.find((word) => inner.endsWith(word));
  const name = tail ? inner.slice(0, -tail.length).trim() : inner;
  return name === "이곳에" ? "" : name;
};

/** 작성 표시 자리의 이름(어느 칸의 (작성)인지): 표의 줄·열 머리 또는 같은 줄의 앞글. */
export const nameExplicit = (text, slots) => {
  const src = String(text || "");
  const tables = readTables(src);
  for (const table of tables) for (const row of table.rows) for (const cell of row.cells) cell.marked = slots.some((slot) => slot.start >= cell.start && slot.end <= cell.end);
  return slots.map((slot) => {
    const own = ownName(slot.raw);
    if (own) return { ...slot, name: own };
    const lineStart = Math.max(src.lastIndexOf("\n", slot.start - 1) + 1, src.lastIndexOf(">", slot.start - 1) + 1);
    const before = src.slice(lineStart, slot.start).split("|").pop().replace(/[*#:：]+/g, " ").trim();
    const hit = cellAt(tables, slot.start);
    const name = (before.length <= 20 && before) || (hit && cellName(hit.table, hit.cell)) || "";
    return name ? { ...slot, name } : slot;
  });
};
