/**
 * 보드 활동의 자동 계산: 표의 「수량 × 단가」와 숫자 칸의 합계·차이. DB를 읽거나 쓰지 않는다.
 *
 *   응답 문서 칸  validation.table = { product: { left: "수량", right: "단가", target: "금액" } }   표만 쓰는 칸. 열은 머리 글로 가리킨다
 *   숫자 칸       validation.calc  = { op: "sum", field, column } | { op: "minus", left, right }   field·left·right는 문항 id
 *
 * 화면(frontend/src/utils/activityCalc.ts)이 쓰는 대로 셈해 보이고, 서버는 저장하기 전에 같은 셈을 다시 한다.
 * 둘의 셈이 같은지는 같은 견본(activityCalcCases.json)으로 본다.
 */
const RULE = /^\s*:?-+:?\s*$/;
const isLine = (line) => line.trim().startsWith("|");
const split = (line) => line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((cell) => cell.trim());
const joined = (cells) => `| ${cells.map((cell) => cell || " ").join(" | ")} |`;

/** 글이 마크다운 표 하나뿐이면 { heads, rule, rows }, 아니면 null */
export const readTable = (markdown) => {
  const lines = String(markdown ?? "").split("\n").filter((line) => line.trim());
  if (lines.length < 2 || !lines.every(isLine)) return null;
  const [heads, rule, ...rows] = lines.map(split);
  if (!rule.every((cell) => RULE.test(cell)) || rows.some((row) => row.length !== heads.length)) return null;
  return { heads, rule, rows };
};
export const writeTable = ({ heads, rule, rows }) => [heads, rule, ...rows].map(joined).join("\n");

/** 「42,000원」 → 42000. 셀 수가 아니면 null */
export const numberIn = (value) => {
  const digits = String(value ?? "").replace(/[,\s₩$]/g, "").replace(/[^\d.]+$/, "");
  return /^-?\d+(\.\d+)?$/.test(digits) ? Number(digits) : null;
};

/** 소수를 더하고 곱할 때 생기는 끝자리(0.1 + 0.2)를 지운다 */
const clean = (number) => Number(number.toFixed(6));
const grouped = (number) => {
  const [whole, part] = String(number).split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (part ? `.${part}` : "");
};

/** 표만 쓰는 칸 */
const isTableField = (field) => field?.type === "docResponse" && !!field.validation?.table;

const productOf = (field) => {
  const product = field?.type === "docResponse" ? field.validation?.table?.product : null;
  return product?.left && product?.right && product?.target ? product : null;
};

/** 표의 셈 열을 채운다. 두 값이 다 있지 않은 줄은 비운다. 표가 아니거나 가리키는 열이 없으면 그대로 */
export const fillProducts = (field, markdown) => {
  const product = productOf(field);
  const table = product && readTable(markdown);
  if (!table) return markdown;
  const [left, right, target] = [product.left, product.right, product.target].map((name) => table.heads.indexOf(name));
  if (left < 0 || right < 0 || target < 0 || target === left || target === right) return markdown;
  const rows = table.rows.map((row) => {
    const [a, b] = [numberIn(row[left]), numberIn(row[right])];
    return row.map((cell, at) => (at === target ? (a === null || b === null ? "" : grouped(clean(a * b))) : cell));
  });
  return writeTable({ ...table, rows });
};

const sumOf = (markdown, column) => {
  const table = readTable(markdown);
  const at = table ? table.heads.indexOf(column) : -1;
  if (at < 0) return undefined;
  const numbers = table.rows.map((row) => numberIn(row[at])).filter((number) => number !== null);
  return numbers.length ? clean(numbers.reduce((sum, number) => sum + number, 0)) : null;
};

/** 숫자 칸의 셈한 값. 셈하지 않는 칸이거나 가리키는 표를 읽지 못하면 undefined(쓴 값을 그대로 둔다), 아직 셀 것이 없으면 null */
const valueOf = (field, byId, data) => {
  const calc = field.type === "number" ? field.validation?.calc : null;
  if (calc?.op === "sum") return byId.has(calc.field) ? sumOf(data[calc.field] ?? byId.get(calc.field).content, calc.column) : undefined;
  if (calc?.op === "minus") {
    if (!byId.has(calc.left) || !byId.has(calc.right)) return undefined;
    const [a, b] = [numberIn(data[calc.left]), numberIn(data[calc.right])];
    return a === null || b === null ? null : clean(a - b);
  }
  return undefined;
};

/** 셈이 셈을 가리킬 때(차이가 합계를) 차례와 무관하게 맞추는 횟수 */
const PASSES = 3;

/**
 * 답에 셈한 값을 넣은 새 답. 셈이 없는 활동이면 받은 답 그대로다.
 * @param {object[]} fields
 * @param {Record<string, unknown>} data 전체 답(문항 id → 값)
 */
export const withCalculated = (fields, data) => {
  const list = Array.isArray(fields) ? fields : [];
  const calculated = list.filter((field) => field.type === "number" && field.validation?.calc);
  const tables = list.filter(productOf);
  if (!calculated.length && !tables.length) return data;
  const byId = new Map(list.map((field) => [String(field._id), field]));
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

/**
 * 받은 답에서 셈하는 칸만 다시 셈해 얹는다. 나머지 칸은 받은 것만 남는다(저장된 결재선 같은 칸을 새로 낸 것처럼 섞지 않는다).
 * @param {object[]} fields
 * @param {Record<string, unknown>} previous 저장돼 있던 답
 * @param {Record<string, unknown>} sent 받은 답
 */
export const recalculated = (fields, previous, sent) => {
  const counted = (fields || []).some((field) => (isTableField(field) || field.type === "number") && String(field._id) in (sent || {}));
  if (!counted) return sent; // 결재처럼 셈과 상관없는 칸만 고쳤다
  const next = withCalculated(fields, { ...previous, ...sent });
  const ids = (fields || []).filter((field) => productOf(field) || (field.type === "number" && field.validation?.calc)).map((field) => String(field._id));
  return { ...sent, ...Object.fromEntries(ids.filter((id) => next[id] !== undefined).map((id) => [id, next[id]])) };
};

/** 셈이 가리키는 문항 id를 새 id로(복제·템플릿) */
export const remapCalc = (validation, newIds) => {
  const calc = validation?.calc;
  if (!calc) return validation;
  const moved = Object.fromEntries(Object.entries(calc).map(([key, value]) => [key, ["field", "left", "right"].includes(key) ? newIds.get(String(value)) || value : value]));
  return { ...validation, calc: moved };
};
