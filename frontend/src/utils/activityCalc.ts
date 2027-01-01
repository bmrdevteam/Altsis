/**
 * 보드 활동의 자동 계산: 표의 「수량 × 단가」와 숫자 칸의 합계·차이. DB를 읽거나 쓰지 않는다.
 *
 *   응답 문서 칸  validation.table = { product: { left: "수량", right: "단가", target: "금액" } }   표만 쓰는 칸. 열은 머리 글로 가리킨다
 *   숫자 칸       validation.calc  = { op: "sum", field, column } | { op: "minus", left, right }   field·left·right는 문항 id
 *
 * 쓰는 대로 셈해 보이고, 서버(backend/src/utils/activityCalc.js)가 저장하기 전에 같은 셈을 다시 한다.
 * 둘의 셈이 같은지는 같은 견본(activityCalcCases.json)으로 본다.
 */
import type { TAltFormField } from "types/altForm";
import { numberIn } from "utils/activityOutput/tables";

type TField = Pick<TAltFormField, "_id" | "type" | "validation" | "content">;
type TData = Record<string, any>;
export type TTable = { heads: string[]; rule: string[]; rows: string[][] };
export type TProduct = { left: string; right: string; target: string };
export type TCalc = { op: "sum"; field: string; column: string } | { op: "minus"; left: string; right: string };

const RULE = /^\s*:?-+:?\s*$/;
const isLine = (line: string) => line.trim().startsWith("|");
const split = (line: string) => line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((cell) => cell.trim());
const joined = (cells: string[]) => `| ${cells.map((cell) => cell || " ").join(" | ")} |`;

/** 글이 마크다운 표 하나뿐이면 { heads, rule, rows }, 아니면 null */
export const readTable = (markdown: unknown): TTable | null => {
  const lines = String(markdown ?? "").split("\n").filter((line) => line.trim());
  if (lines.length < 2 || !lines.every(isLine)) return null;
  const [heads, rule, ...rows] = lines.map(split);
  if (!rule.every((cell) => RULE.test(cell)) || rows.some((row) => row.length !== heads.length)) return null;
  return { heads, rule, rows };
};
export const writeTable = ({ heads, rule, rows }: TTable): string => [heads, rule, ...rows].map(joined).join("\n");

const numberOf = (value: unknown) => numberIn(String(value ?? ""));

/** 소수를 더하고 곱할 때 생기는 끝자리(0.1 + 0.2)를 지운다 */
const clean = (number: number) => Number(number.toFixed(6));
const grouped = (number: number) => {
  const [whole, part] = String(number).split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (part ? `.${part}` : "");
};

/** 표만 쓰는 칸: 서식 편집기 대신 표로 쓴다 */
export const isTableField = (field: Partial<TField>): boolean => field.type === "docResponse" && !!field.validation?.table;

export const productOf = (field: Partial<TField>): TProduct | null => {
  const product = field?.type === "docResponse" ? field.validation?.table?.product : null;
  return product?.left && product?.right && product?.target ? product : null;
};

/** 표의 셈 열을 채운다. 두 값이 다 있지 않은 줄은 비운다. 표가 아니거나 가리키는 열이 없으면 그대로 */
export const fillProducts = (field: Partial<TField>, markdown: string): string => {
  const product = productOf(field);
  const table = product ? readTable(markdown) : null;
  if (!product || !table) return markdown;
  const [left, right, target] = [product.left, product.right, product.target].map((name) => table.heads.indexOf(name));
  if (left < 0 || right < 0 || target < 0 || target === left || target === right) return markdown;
  const rows = table.rows.map((row) => {
    const [a, b] = [numberOf(row[left]), numberOf(row[right])];
    return row.map((cell, at) => (at === target ? (a === null || b === null ? "" : grouped(clean(a * b))) : cell));
  });
  return writeTable({ ...table, rows });
};

const sumOf = (markdown: unknown, column: string) => {
  const table = readTable(markdown);
  const at = table ? table.heads.indexOf(column) : -1;
  if (!table || at < 0) return undefined;
  const numbers = table.rows.map((row) => numberOf(row[at])).filter((number): number is number => number !== null);
  return numbers.length ? clean(numbers.reduce((sum, number) => sum + number, 0)) : null;
};

/** 숫자 칸의 셈한 값. 셈하지 않는 칸이거나 가리키는 표를 읽지 못하면 undefined(쓴 값을 그대로 둔다), 아직 셀 것이 없으면 null */
const valueOf = (field: TField, byId: Map<string, TField>, data: TData) => {
  const calc: TCalc | null = field.type === "number" ? field.validation?.calc : null;
  if (calc?.op === "sum") return byId.has(calc.field) ? sumOf(data[calc.field] ?? byId.get(calc.field)?.content, calc.column) : undefined;
  if (calc?.op === "minus") {
    if (!byId.has(calc.left) || !byId.has(calc.right)) return undefined;
    const [a, b] = [numberOf(data[calc.left]), numberOf(data[calc.right])];
    return a === null || b === null ? null : clean(a - b);
  }
  return undefined;
};

/** 셈한 값이 들어가 손으로 쓰지 않는 칸. 가리키는 표를 읽지 못하면 아니다(손으로 쓴다) */
export const isCalculated = <T extends TField>(field: TField, fields: T[], data: TData): boolean =>
  valueOf(field, new Map<string, TField>(fields.map((one) => [String(one._id), one])), data) !== undefined;

/** 셈이 셈을 가리킬 때(차이가 합계를) 차례와 무관하게 맞추는 횟수 */
const PASSES = 3;

/**
 * 답에 셈한 값을 넣은 새 답. 셈이 없는 활동이면 받은 답 그대로다.
 * @param {object[]} fields
 * @param {Record<string, unknown>} data 전체 답(문항 id → 값)
 */
export const withCalculated = <T extends TField>(fields: T[], data: TData): TData => {
  const list = fields || [];
  const calculated = list.filter((field) => field.type === "number" && field.validation?.calc);
  const tables = list.filter((field) => productOf(field));
  if (!calculated.length && !tables.length) return data;
  const byId = new Map<string, TField>(list.map((field) => [String(field._id), field]));
  const next = { ...data };
  for (const field of tables) {
    const id = String(field._id);
    if (typeof next[id] === "string") next[id] = fillProducts(field, next[id]);
  }
  for (let pass = 0; pass < PASSES; pass += 1) {
    for (const field of calculated) {
      const value = valueOf(field, byId, next);
      if (value !== undefined) next[String(field._id)] = value === null ? "" : String(value);
    }
  }
  return next;
};
