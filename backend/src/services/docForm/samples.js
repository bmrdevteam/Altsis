/**
 * 양식에 견본으로 적힌 값(「담당자 홍길동」, 「2026.09.01.」)을 실제 값으로 바꾼다. No DB.
 *
 * 품의서 아래쪽 결재 줄에는 견본 이름이 적혀 있다. 누가 쓰고 누가 결재하는지는 결재선이 이미 아는 사실이라 모델에게
 * 맡기지 않는다: 쓰는 사람 자리에는 응답자, 단계 이름이 같은 자리에는 그 단계의 결재자를 넣는다.
 */
import { applyEdits, slotEdits } from "./fill.js";
import { blankSlots } from "./index.js";

const WRITERS = new Set(["담당", "담당자", "기안", "기안자", "작성자", "신청자", "제출자", "이름", "성명"]);
const squash = (text) => String(text || "").replace(/\s+/g, "");
const names = (label) => String(label || "").split(/[·/,\s]+/).map(squash).filter(Boolean);

const approverFor = (name, approvers) => {
  const want = squash(name);
  return approvers.find((one) => one.name && squash(one.label) === want) || approvers.find((one) => one.name && names(one.label).includes(want));
};

/**
 * @param {string} template 양식 원본
 * @param {string} filled 채운 글
 * @param {{ writer?: string, approvers?: Array<{ label: string, name: string }>, today?: string }} facts today: YYYY-MM-DD
 * @returns {{ text: string, left: string[], put: Array<{ name: string, value: string }> }} left: 견본 그대로 남은 자리 이름
 */
export const settleSamples = (template, filled, { writer = "", approvers = [], today = "" } = {}) => {
  const src = String(filled || "");
  const given = blankSlots(template).filter((slot) => slot.kind === "day").map((slot) => slot.raw);
  const edits = [];
  const left = [];
  const put = [];
  const set = (slot, value) => {
    edits.push(...slotEdits(src, slot, value));
    put.push({ name: slot.name, value });
  };
  for (const slot of blankSlots(src)) {
    if (slot.kind === "person") {
      const value = WRITERS.has(squash(slot.name)) ? writer : approverFor(slot.name, approvers)?.name;
      if (value) set(slot, value);
      else if (!slot.cell) left.push(slot.name);
    } else if (slot.kind === "day" && today && given.includes(slot.raw)) {
      set(slot, `${today.split("-").join(".")}.`);
    }
  }
  return { text: applyEdits(src, edits), left, put };
};
