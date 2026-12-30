/**
 * 관리자 양식 초안 고치기(ops)를 블록에 적용한다. 원본은 바꾸지 않는다.
 *
 * 화면의 frontend utils/formDraftApply.ts와 같은 규칙이다. 양식 편집 화면이 아닌 채팅에서 같은 대화의 앞 초안을
 * 고칠 때(#804) 서버가 앞 초안 블록에 고치기를 적용해 온전한 새 초안을 만든다. 그래야 카드의
 * 「양식으로 저장」이 열린 양식 없이도 고친 양식을 저장한다.
 */

import crypto from "crypto";
import { DRESS_KEYS } from "./formDraftCells.js";

const clone = (value) => JSON.parse(JSON.stringify(value));
const rid = () => crypto.randomBytes(5).toString("hex").slice(0, 8);
const newCell = (blockId) => ({ id: `${blockId}-${rid()}`, type: "paragraph", data: { text: "" } });

const styleOnly = (style) => Object.fromEntries(Object.entries(style || {}).filter(([key]) => DRESS_KEYS.includes(key)));

/** 스타일 입히기(services/formDress.js의 dressBlock). 모양만 바꾸고 글·자료 칸의 내용은 받지 않는다. */
const dressBlock = (block, op) => {
  block.data = { ...(block.data || {}), ...styleOnly(op.data) };
  for (const { style, at } of Array.isArray(op.cells) ? op.cells : []) {
    for (const [row, col] of Array.isArray(at) ? at : []) {
      const cell = block.data.table?.[row]?.[col];
      if (cell) Object.assign(cell, styleOnly(style));
    }
  }
};

/**
 * @param {{ title: string, blocks: object[] }} current
 * @param {{ title?: string, ops?: object[] }} draft
 * @returns {{ applied: boolean, changed: number, title: string, blocks: object[] }}
 */
export const applyFormOps = (current, draft) => {
  const title = String(draft?.title || "").trim() || String(current?.title || "");
  const blocks = clone(Array.isArray(current?.blocks) ? current.blocks : []);
  let changed = 0;
  let dressed = false;
  for (const op of Array.isArray(draft?.ops) ? draft.ops : []) {
    if (op?.op === "addBlock" && op.block?.type) {
      const block = clone(op.block);
      if (!block.id) block.id = `b_${rid()}`;
      const idx = op.afterId ? blocks.findIndex((b) => b.id === String(op.afterId)) : -1;
      if (op.afterId === "top") blocks.unshift(block);
      else if (idx >= 0) blocks.splice(idx + 1, 0, block);
      else blocks.push(block);
      changed += 1;
      continue;
    }
    const block = blocks.find((b) => b.id === String(op?.blockId || ""));
    if (!block) continue;
    if (op.op === "dressBlock") {
      dressBlock(block, op);
      dressed = true;
      continue;
    }
    if (op.op === "removeBlock") {
      if (block.type === "image") continue;
      blocks.splice(blocks.indexOf(block), 1);
      changed += 1;
      continue;
    }
    if (op.op === "updateBlockData" && op.patch && typeof op.patch === "object") {
      block.data = { ...(block.data || {}), ...op.patch };
      changed += 1;
      continue;
    }
    if (block.type !== "table" || !Array.isArray(block.data?.table)) continue;
    const table = block.data.table;
    if (op.op === "addRow") {
      const after = Number.isInteger(op.after) ? op.after : table.length - 1;
      const cols = table[0]?.length || 1;
      table.splice(Math.max(0, after + 1), 0, Array.from({ length: cols }, () => newCell(block.id)));
      changed += 1;
      continue;
    }
    if (op.op === "addColumn") {
      const after = Number.isInteger(op.after) ? op.after : (table[0]?.length || 1) - 1;
      const at = Math.max(0, after + 1);
      if (!Array.isArray(block.data.columns)) block.data.columns = [];
      block.data.columns.splice(at, 0, 1);
      for (const row of table) row.splice(at, 0, newCell(block.id));
      changed += 1;
      continue;
    }
    const cell = typeof op.row === "number" && typeof op.col === "number" ? table[op.row]?.[op.col] : null;
    if (!cell) continue;
    if (op.op === "setDataText" && Array.isArray(op.dataText)) {
      cell.type = "data";
      cell.dataText = op.dataText;
      changed += 1;
      continue;
    }
    if (op.op === "updateCell" && op.patch && typeof op.patch === "object") {
      const patch = { ...op.patch };
      if (cell.type === "input") delete patch.id;
      if (patch.data && typeof patch.data === "object") {
        cell.data = { ...(cell.data || {}), ...patch.data };
        delete patch.data;
      }
      Object.assign(cell, patch);
      changed += 1;
    }
  }
  const applied = changed > 0 || dressed || title !== String(current?.title || "");
  return { applied, changed, title, blocks: applied ? blocks : clone(current?.blocks || []) };
};

/**
 * 열린 양식 없이 앞 초안을 고친 경우(#804): 고치기(ops)를 앞 초안에 적용해 블록 전체의 새 초안과 알릴 말을 만든다.
 * @returns {{ draft: object|null, text: string }}
 */
export const wholeDraftFromBase = (base, draft) => {
  const applied = applyFormOps(base, draft);
  const name = base?.title ? `「${String(base.title).slice(0, 60)}」 초안` : "앞 초안";
  if (!applied.applied) {
    return {
      draft: null,
      text: `${name}을 바탕으로 고칠 곳을 찾지 못해 새 초안을 만들지 않았습니다. 어느 항목을 어떻게 바꿀지 다시 알려 주세요.`, // 조사 고정: name은 늘 「…」 초안 또는 앞 초안
    };
  }
  return {
    draft: { kind: "form", writeMode: "create", formType: draft?.formType, title: applied.title, blocks: applied.blocks },
    text: applied.changed
      ? `${name}을 바탕으로 ${applied.changed}곳을 고친 새 초안입니다(나머지는 그대로).` // 조사 고정
      : `${name}을 바탕으로 만든 새 초안입니다(글은 그대로).`, // 조사 고정
  };
};
