/**
 * Alter 검색 SQL의 짜임을 읽는다: 토큰 → 괄호 묶음 → SELECT마다 「읽는 표」와 「꼭 맞아야 하는 조건」.
 *
 * 2026-12-25 점검: 미리 거르기가 SQL을 정규식으로 훑어 `열 = '값'`이 보이면 모두 조건으로 여겼다. 그래서 NOT 안의 등호,
 * 비율 분자의 서브쿼리, UNION 한쪽의 조건이 표 전체에 걸려 「1학년 비율」이 100%로 나왔다. 막을 꼴을 하나씩 더하는 대신,
 * 여기서 뜻을 확실히 아는 조건만 골라 준다. 모르는 꼴은 조건이 아니라고 본다(표를 다 읽을 뿐 답은 맞다).
 *
 * SQL을 실행하거나 고치지 않는다. 문법 검사도 아니다(실행은 alterSearchSql.runSelect).
 */

const TOKEN =
  /\s+|--[^\n]*|\/\*[\s\S]*?\*\/|'((?:''|[^'])*)'|"((?:""|[^"])*)"|`((?:``|[^`])*)`|\[([^\]]*)\]|([\p{L}_][\p{L}\p{N}_$]*)|((?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)|(\|\||->>|->|<<|>>|<=|>=|<>|!=|==|[-+*/%&|~<>=.,();?:@#])/uy;

/** 따옴표 없는 이 낱말은 표·열 이름이나 별칭으로 읽지 않는다. */
const KEYWORDS = new Set(
  ("select from where group order limit offset having window union intersect except on using join inner left right full outer cross natural " +
    "as and or not in is null like glob regexp match between exists case when then else end collate distinct all by values with recursive indexed escape filter over").split(" ")
);
const JOIN_WORDS = new Set(["join", "inner", "left", "right", "full", "outer", "cross", "natural"]);
const COMPOUND = new Set(["union", "intersect", "except"]);
const CLAUSE_AFTER_FROM = new Set(["where", "group", "having", "order", "limit"]);

/** 글자를 토큰으로. 모르는 글자가 있으면 null(짜임을 모른다). */
const tokenize = (sql) => {
  const tokens = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < sql.length) {
    const at = TOKEN.lastIndex;
    const m = TOKEN.exec(sql);
    if (!m) return null;
    const [, text, dq, bt, br, word, number, op] = m;
    if (text !== undefined) tokens.push({ type: "text", value: text.replace(/''/g, "'") });
    else if (dq !== undefined) tokens.push({ type: "name", value: dq.replace(/""/g, '"') });
    else if (bt !== undefined) tokens.push({ type: "name", value: bt.replace(/``/g, "`") });
    else if (br !== undefined) tokens.push({ type: "name", value: br });
    else if (word !== undefined) {
      const lower = word.toLowerCase();
      tokens.push(KEYWORDS.has(lower) ? { type: "key", value: lower, at } : { type: "name", value: word });
    } else if (number !== undefined) tokens.push({ type: "number", value: Number(number) });
    else if (op !== undefined) tokens.push({ type: "op", value: op });
  }
  return tokens;
};

/** 괄호를 묶음({ type: "group", items })으로 접는다. 짝이 맞지 않으면 null. */
const fold = (tokens) => {
  const stack = [[]];
  for (const token of tokens) {
    if (token.type === "op" && token.value === "(") {
      stack.push([]);
    } else if (token.type === "op" && token.value === ")") {
      if (stack.length === 1) return null;
      const items = stack.pop();
      stack[stack.length - 1].push({ type: "group", items });
    } else {
      stack[stack.length - 1].push(token);
    }
  }
  return stack.length === 1 ? stack[0] : null;
};

const isKey = (node, value) => node?.type === "key" && node.value === value;
const isOp = (node, value) => node?.type === "op" && node.value === value;

/** FROM 절에 바로 적힌 표와 별칭. 서브쿼리는 건너뛴다(안쪽 SELECT로 따로 본다). */
const readTables = (items) => {
  const tables = [];
  let expectsTable = true;
  for (let i = 0; i < items.length; i += 1) {
    const node = items[i];
    if (isOp(node, ",") || (node.type === "key" && JOIN_WORDS.has(node.value))) {
      expectsTable = true;
      continue;
    }
    if (!expectsTable) continue; // ON·USING 조건
    expectsTable = false;
    if (node.type !== "name") continue;
    if (isOp(items[i + 1], ".")) continue; // main.표
    const at = isKey(items[i + 1], "as") ? i + 2 : i + 1;
    const alias = items[at]?.type === "name" ? items[at].value : "";
    tables.push({ name: node.value, alias: alias || node.value });
  }
  return tables;
};

/** 조건 하나가 `열 = '값'`이나 `열 IN ('값', …)`이면 { qualifier, column, values }, 아니면 null. */
const readEquality = (nodes) => {
  let rest = nodes;
  let qualifier = "";
  if (rest[0]?.type === "name" && isOp(rest[1], ".")) {
    qualifier = rest[0].value;
    rest = rest.slice(2);
  }
  if (rest.length !== 3 || rest[0].type !== "name") return null;
  const [name, operator, value] = rest;
  const found = (values) => ({ qualifier, column: name.value, values: [...new Set(values)] });
  if ((isOp(operator, "=") || isOp(operator, "==")) && value.type === "text") return found([value.value]);
  if (!isKey(operator, "in") || value.type !== "group") return null;
  const listed = value.items.filter((_, i) => i % 2 === 0);
  const commas = value.items.filter((_, i) => i % 2 === 1);
  if (listed.length !== commas.length + 1) return null;
  if (!listed.every((node) => node.type === "text") || !commas.every((node) => isOp(node, ","))) return null;
  return found(listed.map((node) => node.value));
};

/**
 * AND로 이어져 모든 행이 꼭 맞아야 하는 등호·IN 조건.
 * exact는 WHERE가 그 조건들만으로 이루어졌는지(다른 조건이 하나도 없는지).
 * OR가 있으면 어느 쪽도 꼭 맞을 필요가 없고, CASE는 안의 AND를 가를 수 없어(END는 열 이름으로도 쓰인다) 둘 다 조건을 내지 않는다.
 */
const readConditions = (nodes) => {
  const parts = [[]];
  let betweens = 0; // BETWEEN a AND b의 AND는 조건을 잇는 AND가 아니다
  for (const node of nodes) {
    if (isKey(node, "or") || isKey(node, "case")) return { conditions: [], exact: false };
    if (isKey(node, "between")) betweens += 1;
    if (isKey(node, "and")) {
      if (betweens === 0) {
        parts.push([]);
        continue;
      }
      betweens -= 1;
    }
    parts[parts.length - 1].push(node);
  }
  const conditions = [];
  let exact = true;
  for (const part of parts) {
    if (part.length === 1 && part[0].type === "group") {
      const inner = readConditions(part[0].items);
      conditions.push(...inner.conditions);
      exact = exact && inner.exact;
      continue;
    }
    const equality = readEquality(part);
    if (equality) conditions.push(equality);
    else exact = false;
  }
  return { conditions, exact };
};

/** 한 SELECT(UNION이면 그 한쪽)를 읽는다. */
const readSelect = (nodes) => {
  const from = nodes.findIndex((node) => isKey(node, "from"));
  if (from < 0) return { tables: [], conditions: [], exact: true };
  let end = nodes.findIndex((node, i) => i > from && node.type === "key" && CLAUSE_AFTER_FROM.has(node.value));
  if (end < 0) end = nodes.length;
  const tables = readTables(nodes.slice(from + 1, end));
  if (!isKey(nodes[end], "where")) return { tables, conditions: [], exact: true };
  let close = nodes.findIndex((node, i) => i > end && node.type === "key" && CLAUSE_AFTER_FROM.has(node.value));
  if (close < 0) close = nodes.length;
  return { tables, ...readConditions(nodes.slice(end + 1, close)) };
};

/** 이 자리의 SELECT. UNION·INTERSECT·EXCEPT로 이어졌으면 그 수만큼. */
const readLevel = (nodes) => {
  if (!isKey(nodes[0], "select")) return [];
  const out = [];
  let start = 0;
  for (let i = 0; i <= nodes.length; i += 1) {
    if (i < nodes.length && !(nodes[i].type === "key" && COMPOUND.has(nodes[i].value))) continue;
    out.push(readSelect(nodes.slice(start, i)));
    start = i + 1;
  }
  return out;
};

const readNested = (nodes) =>
  nodes.filter((node) => node.type === "group").flatMap(({ items }) => [...readLevel(items), ...readNested(items)]);

/** 표 이름이 문장에 몇 번 나오는지. `표.열`의 표는 세지 않는다. 열 이름과 같아 더 세면 덜 거를 뿐이다. */
const countNames = (tokens) => {
  const counts = new Map();
  tokens.forEach((token, i) => {
    if (token.type !== "name" || isOp(tokens[i + 1], ".")) return;
    const key = token.value.toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return counts;
};

const UNREAD = Object.freeze({ selects: [], outer: [], timesNamed: () => 0, countOnlyTable: null });

/** `SELECT COUNT(*) FROM 표 [별칭] [WHERE …] [LIMIT n]` 꼴이면 그 표 이름. 다른 말이 하나라도 있으면 null. */
const readCountOnly = (nodes, selects) => {
  if (selects.length !== 1 || selects[0].tables.length !== 1) return null;
  const [select, fn, star, from] = nodes;
  const isCount = fn?.type === "name" && fn.value.toLowerCase() === "count";
  if (!isKey(select, "select") || !isCount || star?.type !== "group" || !isKey(from, "from")) return null;
  if (star.items.length !== 1 || !isOp(star.items[0], "*")) return null;
  const where = nodes.findIndex((node) => isKey(node, "where"));
  const limit = nodes.findIndex((node) => isKey(node, "limit"));
  const tail = nodes.slice(limit < 0 ? nodes.length : limit);
  if (limit >= 0 && !(tail.length === 2 && tail[1].type === "number" && tail[1].value >= 1)) return null;
  const others = ["group", "having", "window", "order", "join"];
  if (nodes.some((node) => node.type === "key" && others.includes(node.value))) return null;
  const [table] = selects[0].tables;
  const named = nodes.slice(4, where >= 0 ? where : limit >= 0 ? limit : nodes.length);
  const plain = [[table.name], [table.name, table.alias], [table.name, "as", table.alias]];
  const written = named.map((node) => node.value);
  return plain.some((form) => form.length === written.length && form.every((word, i) => word === written[i]))
    ? table.name
    : null;
};

/**
 * @typedef {{ qualifier: string, column: string, values: string[] }} SqlCondition
 * @typedef {{ tables: Array<{ name: string, alias: string }>, conditions: SqlCondition[], exact: boolean }} SqlSelect
 *
 * @param {string} sql 실행할 SELECT 한 문장
 * @returns {{ selects: SqlSelect[], outer: SqlSelect[], timesNamed: (table: string) => number, countOnlyTable: string|null }}
 *   selects는 서브쿼리까지 모두, outer는 바깥 문장만(UNION이면 여럿). 읽지 못한 문장은 둘 다 비어 있다.
 */
export const readSqlShape = (sql) => {
  const tokens = tokenize(String(sql || "").replace(/;\s*$/, ""));
  const nodes = tokens && fold(tokens);
  if (!nodes?.length) return UNREAD;
  const outer = readLevel(nodes);
  const selects = [...outer, ...readNested(nodes)];
  const counts = countNames(tokens);
  return {
    selects,
    outer,
    timesNamed: (table) => counts.get(String(table).toLowerCase()) || 0,
    countOnlyTable: readCountOnly(nodes, selects),
  };
};

/**
 * 바깥 SELECT의 「FROM … WHERE …」 글 그대로. 같은 행을 다른 칸으로 한 번 더 셀 때 쓴다(alterSearchCredits.js).
 * UNION으로 이었거나 HAVING으로 거른 문장은 그 글만으로 같은 행이 나오지 않아 null.
 * @returns {string|null}
 */
export const outerRowsText = (sql) => {
  const text = String(sql || "").replace(/;\s*$/, "");
  const tokens = tokenize(text);
  const nodes = tokens && fold(tokens);
  if (!nodes?.length || !isKey(nodes[0], "select")) return null;
  if (nodes.some((node) => node.type === "key" && (COMPOUND.has(node.value) || node.value === "having"))) return null;
  const from = nodes.find((node) => isKey(node, "from"));
  const after = nodes.find((node) => node.at > (from?.at ?? Infinity) && ["group", "order", "limit"].includes(node.value));
  return from ? text.slice(from.at, after ? after.at : text.length).trim() : null;
};
