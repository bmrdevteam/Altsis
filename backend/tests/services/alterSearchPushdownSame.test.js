/**
 * 미리 거르고 SQL을 돌린 답 = 표를 다 올리고 돌린 답. 다르면 검색이 틀린 숫자를 답한다(2026-12-25 점검).
 * SQL은 실제 실행기(sql.js)로 돌린다. 새 꼴이 걱정되면 fixtures/searchPushdownCases.js에 한 줄 더한다.
 */
import {
  PUSHDOWN_COLUMNS,
  canCountInMongo,
  extractPushdownFilters,
  parseSimpleCountTable,
} from "../../src/services/alterSearchPushdown.js";
import { runSelect } from "../../src/services/alterSearchSql.js";
import { REPORTED, SAME_ANSWER_SQL, SEARCH_TABLES } from "../fixtures/searchPushdownCases.js";

const columnsOf = (name) => Object.keys(SEARCH_TABLES[name][0]);
const asTables = (byName) => Object.entries(byName).map(([name, rows]) => ({ name, columns: columnsOf(name), rows }));

/** Mongo가 거르는 일을 흉내 낸다. 필드 이름은 PUSHDOWN_COLUMNS로 되돌린다. */
const narrowed = (filters) =>
  Object.fromEntries(
    Object.entries(SEARCH_TABLES).map(([name, rows]) => [
      name,
      rows.filter((row) =>
        Object.entries(PUSHDOWN_COLUMNS[name]).every(([column, field]) => {
          const wanted = filters[name]?.[field];
          return wanted === undefined || (wanted.$in || [wanted]).includes(row[column]);
        })
      ),
    ])
  );

const answer = async (sql, byName) => {
  const { rows } = await runSelect(sql, asTables(byName));
  return rows.map((row) => JSON.stringify(Object.values(row))).sort();
};

test.each(REPORTED)("점검에서 재현된 틀린 수: $name", async ({ sql, answer: expected }) => {
  const { rows } = await runSelect(sql, asTables(narrowed(extractPushdownFilters(sql))));
  expect(rows).toEqual([{ n: expected }]);
});

// 실행기는 SELECT로 시작하는 문장만 받는다(assertSelectOnly).
test.each(SAME_ANSWER_SQL.filter((sql) => /^select/i.test(sql)))("미리 걸러도 답이 같다: %s", async (sql) => {
  const full = await answer(sql, SEARCH_TABLES);
  const kept = narrowed(extractPushdownFilters(sql));
  expect(await answer(sql, kept)).toEqual(full);

  const table = parseSimpleCountTable(sql);
  if (table && canCountInMongo(sql, table)) expect([JSON.stringify([kept[table].length])]).toEqual(full);
});

test("거를 수 있는 문장은 여전히 거른다", () => {
  const pushed = SAME_ANSWER_SQL.filter((sql) => Object.keys(extractPushdownFilters(sql)).length);
  expect(pushed.length).toBeGreaterThan(15);
});
