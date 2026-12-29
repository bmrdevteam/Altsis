/** 화면이 보낸 지금 시트를 모델이 읽을 글로. 긴 시트는 앞과 끝만 온다(화면의 components/sheetBook/readSheet.ts). */
import { maskSensitiveText } from "../../../aiSafety.js";
import { DOC_LOOKS, findLook } from "../../kernel/sampleLooks.js";
import { columnName, readRange } from "./address.js";

const LIMITS = Object.freeze({ sheets: 20, rows: 80, columns: 40, cell: 120, name: 60 });

const line = (value, max) => String(value ?? "").replace(/[\s\u0000-\u001f]+/g, " ").trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);
const address = (value) => (readRange(value) ? String(value).toUpperCase() : "");

export const readView = (raw) => {
  const sheets = list(raw?.sheets).slice(0, LIMITS.sheets).map((sheet) => ({ name: line(sheet?.name, LIMITS.name), range: address(sheet?.range) })).filter(({ name }) => name);
  const rows = list(raw?.rows)
    .slice(0, LIMITS.rows)
    .map((row) => ({ n: Number(row?.n), cells: list(row?.cells).slice(0, LIMITS.columns).map((cell) => line(cell, LIMITS.cell)) }))
    .filter(({ n }) => Number.isInteger(n) && n > 0);
  return { active: line(raw?.active, LIMITS.name) || sheets[0]?.name || "", selection: address(raw?.selection), sheets, rows, wears: findLook(DOC_LOOKS, raw?.wears) };
};

export const isBlankView = ({ rows }) => !rows.some(({ cells }) => cells.some(Boolean));

export const viewText = (view) => {
  const { active, selection, sheets, rows } = view;
  const others = sheets.filter(({ name }) => name !== active);
  const range = sheets.find(({ name }) => name === active)?.range;
  const head = `열린 시트: 「${active}」${range ? ` ${range}` : " (비어 있음)"}${selection ? `, 고른 칸 ${selection}` : ""}`;
  const rest = others.length ? `\n다른 시트: ${others.map((sheet) => `「${sheet.name}」${sheet.range ? ` ${sheet.range}` : ""}`).join(", ")}` : "";
  if (isBlankView(view)) return head + rest;
  const width = Math.max(...rows.map(({ cells }) => cells.length));
  const body = rows.flatMap(({ n, cells }, at) => {
    const skipped = at > 0 && n > rows[at - 1].n + 1 ? [`… ${rows[at - 1].n + 1}~${n - 1}줄 생략 …`] : [];
    return [...skipped, `${n}\t${cells.map((cell) => maskSensitiveText(cell).text).join("\t")}`];
  });
  return `${head}${rest}\n\t${Array.from({ length: width }, (_, at) => columnName(at)).join("\t")}\n${body.join("\n")}`;
};
