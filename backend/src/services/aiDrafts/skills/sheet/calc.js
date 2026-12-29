/**
 * 견본 스타일 시트의 수식을 서버에서 셈한다. 화면의 시트가 셈하기 전에는 아무도 값을 몰라, 「남은 돈은 답에도 적어 줘」에 답하지 못했고
 * 간식비 줄에 인원과 단가만 있고 금액이 빈 것도 지나쳤다(2026-12-28 시험판 ch-24d).
 * 모르는 함수나 다른 시트를 보는 수식은 셈하지 않는다(틀린 값을 말하는 것보다 낫다).
 */
import { columnName, readRange } from "./address.js";
import { placeOf } from "./pageFormula.js";

const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|"((?:[^"]|"")*)"|(\$?[A-Za-z]{1,3}\$?\d+(?::\$?[A-Za-z]{1,3}\$?\d+)?)(?![\p{L}\p{N}_(!])|([A-Za-z]+)(?=\()|(<=|>=|<>|[-+*/&=<>(),%]))/uy;
/** 셈하지 않는 수식. IFERROR가 삼키지 못하게 수식 오류와 가른다. */
class Unknown extends Error {}
class CellError extends Error {}

const tokensOf = (text) => {
  const out = [];
  TOKEN.lastIndex = 0;
  while (text.slice(TOKEN.lastIndex).trim()) {
    const m = TOKEN.exec(text);
    if (!m) throw new Unknown(text);
    const [, number, quoted, ref, name, sign] = m;
    out.push(number !== undefined ? { number: Number(number) } : quoted !== undefined ? { text: quoted.replace(/""/g, '"') } : ref ? { ref } : name ? { name: name.toUpperCase() } : { sign });
  }
  return out;
};

const toNumber = (value) => {
  if (value === null || value === undefined) return 0;
  if (typeof value === "boolean") return Number(value);
  if (typeof value === "number") return value;
  throw new CellError(value);
};
const numbersIn = (args) => args.flat().filter((one) => typeof one === "number");
const filled = (args) => args.flat().filter((one) => one !== null && one !== undefined);
const sum = (numbers) => numbers.reduce((total, one) => total + one, 0);
const divide = (a, b) => {
  if (b === 0) throw new CellError("0");
  return a / b;
};
/** 「결석」·「>=80」 꼴의 조건 */
const matcher = (rule) => {
  const [, sign = "=", raw] = /^(<=|>=|<>|=|<|>)?(.*)$/s.exec(String(rule ?? ""));
  const want = raw.trim() !== "" && Number.isFinite(Number(raw)) ? Number(raw) : raw;
  return (value) => compare(sign, value, want);
};
const compare = (sign, a, b) => {
  const [x, y] = [a ?? (typeof b === "number" ? 0 : ""), b ?? (typeof a === "number" ? 0 : "")];
  if (sign === "=") return x === y;
  if (sign === "<>") return x !== y;
  if (typeof x !== typeof y) return false;
  return sign === "<" ? x < y : sign === ">" ? x > y : sign === "<=" ? x <= y : x >= y;
};
const FUNCTIONS = {
  SUM: (args) => sum(numbersIn(args)),
  AVERAGE: (args) => divide(sum(numbersIn(args)), numbersIn(args).length),
  COUNT: (args) => numbersIn(args).length,
  COUNTA: (args) => filled(args).length,
  MAX: (args) => Math.max(0, ...numbersIn(args)),
  MIN: (args) => (numbersIn(args).length ? Math.min(...numbersIn(args)) : 0),
  ROUND: ([value, digits = 0]) => {
    const scale = 10 ** toNumber(digits);
    return (Math.sign(toNumber(value)) * Math.round(Math.abs(toNumber(value)) * scale)) / scale;
  },
  COUNTIF: ([range, rule]) => [range].flat().filter(matcher(rule)).length,
  SUMIF: ([range, rule, values = range]) => sum(numbersIn([[values].flat().filter((_, at) => matcher(rule)([range].flat()[at]))])),
};
const LEVELS = [["=", "<>", "<", ">", "<=", ">="], ["&"], ["+", "-"], ["*", "/"]];

/** 수식 하나를 셈한다. cell(row, column)은 그 칸의 값을 준다. */
const evaluate = (formula, cell) => {
  const tokens = tokensOf(formula.slice(1));
  let at = 0;
  const take = (sign) => tokens[at]?.sign === sign && Boolean((at += 1));
  const need = (sign) => {
    if (!take(sign)) throw new Unknown(formula);
  };
  /** 넘겨 읽기만 할 때(IF의 다른 갈래)는 오류를 값으로 들고 있는다. */
  const held = (read) => {
    const start = at;
    try {
      return { value: read() };
    } catch (error) {
      if (!(error instanceof CellError)) throw error;
      at = start;
      for (let depth = 0; at < tokens.length && (depth || ![",", ")"].includes(tokens[at].sign)); at += 1) depth += { "(": 1, ")": -1 }[tokens[at].sign] || 0;
      return { error };
    }
  };
  const give = (one) => {
    if (one?.error) throw one.error;
    return one ? one.value : null;
  };
  const call = (name) => {
    need("(");
    const args = [];
    while (!take(")")) {
      args.push(held(() => level(0)));
      if (tokens[at]?.sign !== ")") need(",");
    }
    if (name === "IF") return give(give(args[0]) ? args[1] : args[2]);
    if (name === "IFERROR") return args[0]?.error ? give(args[1]) : give(args[0]);
    if (!Object.hasOwn(FUNCTIONS, name)) throw new Unknown(name);
    return FUNCTIONS[name](args.map(give));
  };
  const single = () => {
    const token = tokens[at];
    at += 1;
    if (!token) throw new Unknown(formula);
    if (token.number !== undefined) return token.number;
    if (token.text !== undefined) return token.text;
    if (token.name) return call(token.name);
    if (token.ref) {
      const { top, left, bottom, right } = readRange(token.ref);
      if (!token.ref.includes(":")) return cell(top, left);
      return Array.from({ length: bottom - top + 1 }, (_, r) => Array.from({ length: right - left + 1 }, (__, c) => cell(top + r, left + c))).flat();
    }
    if (token.sign === "-") return -toNumber(single());
    if (token.sign !== "(") throw new Unknown(formula);
    const inner = level(0);
    need(")");
    return inner;
  };
  const level = (depth) => {
    if (depth === LEVELS.length) {
      const value = single();
      return take("%") ? toNumber(value) / 100 : value;
    }
    let left = level(depth + 1);
    while (LEVELS[depth].includes(tokens[at]?.sign)) {
      const { sign } = tokens[at];
      at += 1;
      const right = level(depth + 1);
      if (Array.isArray(left) || Array.isArray(right)) throw new Unknown(formula);
      if (depth === 0) left = compare(sign, left, right);
      else if (sign === "&") left = `${left ?? ""}${right ?? ""}`;
      else {
        const [a, b] = [toNumber(left), toNumber(right)];
        left = sign === "+" ? a + b : sign === "-" ? a - b : sign === "*" ? a * b : divide(a, b);
      }
    }
    return left;
  };
  const value = level(0);
  if (at < tokens.length) throw new Unknown(formula);
  return value;
};

const isFormula = (value) => typeof value === "string" && value.startsWith("=");

/** 놓인 쪽(pages.js placePage)의 값을 읽는 함수. 셈하지 못하면 undefined */
const readerOf = (page) => {
  const place = placeOf({ figures: Boolean(page.figures?.length), rowCount: page.rows.length });
  const known = new Map();
  const cell = (row, column) => {
    const key = `${row}:${column}`;
    if (!known.has(key)) {
      known.set(key, { busy: true });
      const at = column - place.left;
      const raw = row > place.last ? [page.total, page.total2][row - place.last - 1]?.[at] : row === place.head ? page.columns[at]?.label : page.rows[row - place.first]?.[at];
      try {
        known.set(key, { value: isFormula(raw) ? evaluate(raw, cell) : raw === "" ? null : (raw ?? null) });
      } catch (error) {
        known.set(key, { error });
      }
    }
    const { busy, value, error } = known.get(key);
    if (busy) throw new Unknown(key);
    if (error) throw error;
    return value;
  };
  const read = (raw) => {
    try {
      return isFormula(raw) ? evaluate(raw, cell) : raw;
    } catch {
      return undefined;
    }
  };
  return { read };
};

const UNIT = /\([^)]*\)\s*$/;
const FIGURES_MAX = 6;
const written = (value, kind) => {
  if (kind === "percent") return `${Math.round(value * 1000) / 10}%`;
  return `${(Math.round(value * 100) / 100).toLocaleString("ko-KR")}${kind === "money" ? "원" : ""}`;
};

/** 아직 적은 수가 없는 표(기록할 빈 시트)의 「합계 0」은 알릴 값이 아니다. */
const hasNumbers = (page) => page.rows.some((row) => row.some((value) => typeof value === "number" && value !== 0));

/** 요약 칸의 이름과 셈한 값. @returns {string[]} 「남은 돈 79,000원」 */
export const figureValues = (pages) =>
  pages
    .filter(hasNumbers)
    .flatMap((page) => {
      const { read } = readerOf(page);
      return (page.figures ?? []).map(({ label, kind, value }) => ({ label: label.replace(UNIT, "").trim(), kind, value: read(value) }));
    })
    .filter(({ label, value }) => label && typeof value === "number" && Number.isFinite(value))
    .slice(0, FIGURES_MAX)
    .map(({ label, kind, value }) => `${label} ${written(value, kind)}`);

/** 수량과 단가는 적었는데 금액이 어느 칸에도 없는 줄. 다른 줄에 금액이 있을 때만 본다. */
export const unpricedRows = (pages) =>
  pages.flatMap((page) => {
    const { read } = readerOf(page);
    const money = page.columns.flatMap(({ kind }, at) => (kind === "money" ? [at] : []));
    const counts = page.columns.flatMap(({ kind }, at) => (kind === "number" ? [at] : []));
    const rows = page.rows.map((row) => {
      const values = row.map(read);
      const count = counts.find((at) => typeof row[at] === "number" && row[at] > 0);
      const price = money.find((at) => count !== undefined && at > count && typeof row[at] === "number" && row[at] > 0);
      const rest = money.filter((at) => at !== price).map((at) => values[at]);
      return { row, count, price, paid: rest.some((value) => typeof value === "number" && value !== 0), unread: rest.includes(undefined), rest: rest.length };
    });
    if (!rows.some(({ paid }) => paid)) return [];
    return rows
      .filter(({ price, paid, unread, rest }) => price !== undefined && rest && !paid && !unread)
      .map(({ row, count, price }) => {
        const names = row.filter((value) => typeof value === "string" && value && !isFormula(value)).join(" ");
        return `「${page.name}」 「${names}」 줄: ${page.columns[count].label} ${row[count]}, ${page.columns[price].label} ${row[price]}만 있고 금액이 비어 합계에서 빠졌습니다. 수입이면 수입 칸, 지출이면 지출 칸에 셈한 금액을 적으세요.`;
      });
  });

const RANGE = ":";
/** 줄마다 셈해야 하는데 표 전체를 셈해 모든 줄의 값이 같은 열(2026-12-28 시험판 ch-24b: 합계가 줄마다 =SUM(C$9:E$12)). */
export const sameEveryRow = (pages) =>
  pages.flatMap((page) =>
    page.columns.flatMap(({ label }, at) => {
      const formulas = page.rows.map((row) => row[at]).filter(isFormula);
      return formulas.length > 1 && formulas[0].includes(RANGE) && new Set(formulas).size === 1
        ? [`「${page.name}」 「${label}」 열: 줄마다 표 전체를 셈해 값이 모두 같습니다. 그 줄만 셈하려면 SUM([@첫 열]:[@끝 열])처럼 두 열 이름 앞에 모두 @를 붙이세요.`]
        : [];
    })
  );

/** 서로 빼는 두 열(수입과 지출)이 같은 줄에서 같은 값을 셈한 것(2026-12-28 시험판 ch-24d: 이월금이 지출에도 들어가 남은 돈이 -32,000원). */
export const countedTwice = (pages) =>
  pages.flatMap((page) => {
    const { read } = readerOf(page);
    const { left } = placeOf({ figures: Boolean(page.figures?.length), rowCount: page.rows.length });
    const subtracts = [...(page.figures ?? []).map(({ value }) => value), ...(page.rows[0] ?? [])].filter((value) => isFormula(value) && value.includes("-"));
    const uses = (formula, at) => new RegExp(`(?<![A-Z])${columnName(left + at)}\\$?\\d`).test(formula);
    const money = page.columns.flatMap(({ kind }, at) => (kind === "money" ? [at] : []));
    const pairs = money.flatMap((a, i) => money.slice(i + 1).map((b) => [a, b])).filter(([a, b]) => subtracts.some((formula) => uses(formula, a) && uses(formula, b)));
    const twice = ([a, b]) => page.rows.some((row) => {
      if (!isFormula(row[a]) || !isFormula(row[b])) return false;
      const value = read(row[a]);
      return typeof value === "number" && value !== 0 && value === read(row[b]);
    });
    return pairs.filter(twice).map(([a, b]) => `「${page.name}」 「${page.columns[a].label}」과 「${page.columns[b].label}」 열이 같은 줄에서 같은 값을 셈해 두 번 들어갔습니다. 열 전체의 formula로 두지 말고, 줄마다 한쪽에만 금액이나 수식을 적으세요.`);
  });
