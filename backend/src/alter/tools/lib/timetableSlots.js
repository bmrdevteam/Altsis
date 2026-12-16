/**
 * 학기 시간표 양식에서 수업이 고를 수 있는 칸(교시)을 읽고, 사용자가 말한 교시를 그 칸으로 맞춘다.
 *
 * 수업 수정·개설 화면은 시간표 양식의 체크 칸을 고르고, 고른 칸마다
 * { label: 칸 이름(없으면 id), day: 그 열 머리 글, start, end: 칸이나 그 줄 첫 칸의 시각 }을 수업 time에 저장한다
 * (frontend/src/editor/parser/blocks/ParsedTableBlock.tsx checkbox). Alter도 같은 값을 만들어야
 * 시간표·강의실 겹침 검사(controllers/syllabuses isClassroomAvailable)가 화면과 같게 돈다.
 * 칸 이름은 학교마다 달라(월1, 월요일 1교시 …) 모델이 짓지 않게, 요일+교시 숫자로 코드가 맞춘다.
 */
import { WEEKDAYS } from "./eventRepeat.js";
import { blockDay, blockPeriod } from "./timeBlock.js";

// 요일·교시 읽기는 수업 시간 블록을 읽는 timeBlock.js와 같은 규칙을 쓴다(새 한국어 판정을 두지 않음).
const weekOrder = (day) => (WEEKDAYS.indexOf(day) + 6) % 7;
const textOf = (cell) => String(cell?.data?.text ?? cell?.text ?? cell?.timeRangeDisplayText ?? "").replace(/\s+/g, " ").trim();
const dayOf = (text) => blockDay({ label: String(text || "").trim() });

/** 양식 데이터 안의 표들(블록 data.table 또는 table). */
const tablesIn = (formData) => {
  const tables = [];
  const walk = (node, depth) => {
    if (!node || typeof node !== "object" || depth > 8) return;
    if (Array.isArray(node)) return node.forEach((item) => walk(item, depth + 1));
    if (Array.isArray(node.data?.table)) tables.push(node.data.table);
    else if (Array.isArray(node.table)) tables.push(node.table);
    else for (const value of Object.values(node)) if (value && typeof value === "object") walk(value, depth + 1);
  };
  walk(formData, 0);
  return tables;
};

/** 그 줄의 교시 숫자: 시각 칸의 표시 글(「3교시」)이나 그 줄 앞쪽 글 칸에서. */
const rowPeriod = (row) => {
  for (const cell of row) {
    if (cell?.type === "checkbox") continue;
    const period = blockPeriod({ label: textOf(cell) });
    if (period) return period;
  }
  return null;
};

/**
 * 시간표 양식에서 고를 수 있는 칸 목록.
 * @returns {Array<{ label: string, day: string, start?: string, end?: string, weekday: string, period: number | null }>}
 */
export const timetableSlots = (formData = []) => {
  const slots = [];
  const seen = new Set();
  for (const table of tablesIn(formData)) {
    const header = Array.isArray(table[0]) ? table[0] : [];
    table.forEach((row) => {
      if (!Array.isArray(row)) return;
      const period = rowPeriod(row);
      row.forEach((cell, colIndex) => {
        if (cell?.type !== "checkbox") return;
        const label = String(cell.name || "").trim() || String(cell.id || "").trim();
        if (!label || seen.has(label)) return;
        seen.add(label);
        const day = textOf(header[colIndex]) || "";
        const start = cell.timeRangeStart ?? row[0]?.timeRangeStart;
        const end = cell.timeRangeEnd ?? row[0]?.timeRangeEnd;
        const block = { label, day, ...(start ? { start: String(start) } : {}), ...(end ? { end: String(end) } : {}) };
        const weekday = dayOf(day) || blockDay(block);
        slots.push({ ...block, weekday, period: blockPeriod({ label }) ?? period ?? null });
      });
    });
  }
  return slots;
};

/** 사용자가 말한 한 교시(「월 3교시」, 「화요일 2」, 「월3」, 칸 이름 그대로)를 요일·숫자로 읽는다. */
export const readSaidPeriod = (said) => {
  const text = String(said || "").replace(/\s+/g, "");
  const weekday = blockDay({ label: text });
  const period = blockPeriod({ label: text });
  return weekday && period ? { weekday, period } : null;
};

/**
 * 말한 교시들을 시간표 칸으로 맞춘다. 칸 이름이 그대로 맞으면 그 칸, 아니면 요일+교시 숫자로.
 * @returns {{ blocks: object[] } | { error: string }}
 */
export const matchSlots = (slots = [], said = []) => {
  if (!slots.length) return { error: "이번 학기 시간표 양식에 고를 수 있는 교시 칸이 없습니다. 학기 시간표 양식이 지정됐는지 학교 관리자에게 확인해야 합니다." };
  const blocks = [];
  const missing = [];
  for (const one of said) {
    const raw = String(one || "").trim();
    const exact = slots.find((slot) => slot.label === raw || slot.label.replace(/\s+/g, "") === raw.replace(/\s+/g, ""));
    const read = exact ? null : readSaidPeriod(raw);
    const hit = exact || (read && slots.find((slot) => slot.weekday === read.weekday && slot.period === read.period));
    if (!hit) {
      missing.push(raw);
      continue;
    }
    if (!blocks.some((block) => block.label === hit.label)) {
      const { weekday, period, ...block } = hit;
      blocks.push(block);
    }
  }
  if (missing.length) {
    const sample = slots.slice(0, 12).map((slot) => (slot.period ? `${slot.weekday} ${slot.period}교시` : slot.label)).join(", ");
    const days = [...new Set(slots.map((slot) => slot.weekday).filter(Boolean))].join("·");
    // 사용자가 말한 교시가 양식에 없으면 비슷한 칸으로 바꿔 다시 부르지 않고 묻는다(측정 nc-not-existing: 세 번 다시 부르다 멈춤).
    return {
      error: `시간표 양식에 없는 교시입니다: ${missing.join(", ")}.${days ? ` 양식의 요일: ${days}.` : ""} 고를 수 있는 칸 예: ${sample}. 다른 교시로 바꿔 다시 부르지 말고 어느 교시로 할지 사용자에게 물으세요.`,
    };
  }
  return { blocks: sortBlocks(blocks) };
};

/** 요일 순, 같은 요일은 교시 순. */
export const sortBlocks = (blocks = []) =>
  [...blocks].sort((a, b) => weekOrder(blockDay(a)) - weekOrder(blockDay(b)) || (blockPeriod(a) ?? 99) - (blockPeriod(b) ?? 99));

/** 카드·요약에 쓰는 교시 글: 「월 3교시, 수 4교시」. 숫자를 못 읽은 칸은 칸 이름 그대로. */
export const slotText = (blocks = []) =>
  sortBlocks(blocks)
    .map((block) => {
      const period = blockPeriod(block);
      return period ? `${blockDay(block)} ${period}교시` : String(block.label || "");
    })
    .join(", ") || "없음";

/** 같은 학기 다른 수업 가운데 같은 강의실을 같은 칸에 쓰는 수업 이름(화면 isClassroomAvailable과 같은 기준: 강의실·칸 이름). */
export const roomClashes = (courses = [], { classroom, blocks, selfId }) => {
  const room = String(classroom || "").trim();
  if (!room) return [];
  const labels = new Set(blocks.map((block) => block.label));
  return courses
    .filter((course) => String(course?._id) !== String(selfId) && String(course?.classroom || "").trim() === room)
    .filter((course) => (course.time || []).some((block) => labels.has(block.label)))
    .map((course) => course.classTitle || "제목 없는 수업");
};
