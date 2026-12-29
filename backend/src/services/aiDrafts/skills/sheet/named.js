/**
 * 놓인 시트를 AI가 적는 꼴(열 이름으로 쓴 수식)로 되돌린다. pageFormula.js가 하는 일의 반대다.
 * 고칠 시트를 칸 주소로 보이자 모델이 열을 잘못 세어, 제목만 바꾸라는 말에 순위 기준이 「평균」에서 「합계」로 바뀌었다
 * (2026-12-28 시험판 ch-24b, 여섯 번 가운데 네 번).
 */
import { columnIndex } from "./address.js";
import { placeOf } from "./pageFormula.js";

const REF = /(?<![\p{L}\p{N}_$!'])(?:(?:'((?:[^']|'')+)'|([\p{L}\p{N}_]+))!)?\$?([A-Z]{1,3})(\$?)(\d+)(?::\$?([A-Z]{1,3})(\$?)(\d+))?(?![\p{L}\p{N}_(])/gu;
const isFormula = (value) => typeof value === "string" && value.startsWith("=");

/** 열 이름으로 옮기지 못한 칸이 있으면 null */
const nameFormula = (formula, { tables, own, row }) => {
  let lost = false;
  const text = formula
    .split(/("(?:[^"]|"")*")/)
    .map((part, at) =>
      at % 2
        ? part
        : part.replace(REF, (whole, quoted, bare, from, fromFixed, top, to, toFixed, bottom) => {
            const sheet = quoted?.replace(/''/g, "'") ?? bare;
            const table = tables.get(sheet ?? own);
            const label = (letters) => table?.labels[columnIndex(letters) - table.place.left];
            const [a, b, first, last] = [label(from), label(to ?? from), Number(top) - 1, Number(bottom ?? top) - 1];
            const giveUp = () => (lost = true) && whole;
            if (!a || !b) return giveUp();
            const prefix = sheet ? `'${sheet.replace(/'/g, "''")}'!` : "";
            if (fromFixed && toFixed && first === table.place.first && last === table.place.last) return prefix + (a === b ? `[${a}]` : `[${a}]:[${b}]`);
            if (sheet || last !== row) return giveUp();
            if (fromFixed && !toFixed && to === from && first === table.place.first) return `[^${a}]`;
            if (fromFixed || toFixed || first !== row) return giveUp();
            return to ? `[@${a}]:[@${b}]` : `[@${a}]`;
          })
    )
    .join("");
  return lost ? null : text;
};

/** @returns {object[]|null} pagePrompt.js의 pages 꼴. 한 칸이라도 옮기지 못하면 null */
export const namedPages = (ops) => {
  const pages = (Array.isArray(ops) ? ops : []).flatMap(({ page }) => (Array.isArray(page?.columns) && Array.isArray(page.rows) ? [page] : []));
  const tables = new Map(pages.map((page) => [page.name, { labels: page.columns.map(({ label }) => label), place: placeOf({ figures: Boolean(page.figures?.length), rowCount: page.rows.length }) }]));
  let lost = false;
  const name = (value, own, row) => {
    if (!isFormula(value)) return value ?? "";
    const text = nameFormula(value, { tables, own, row });
    lost ||= text === null;
    return text;
  };
  const made = pages.map((page) => {
    const { first } = tables.get(page.name).place;
    const rows = page.rows.map((row, r) => row.map((value) => name(value, page.name, first + r)));
    const shared = page.columns.map((_, c) => (isFormula(rows[0]?.[c]) && rows.every((row) => row[c] === rows[0][c]) ? rows[0][c] : null));
    const cells = rows.map((row) => row.map((value, c) => (shared[c] ? "" : value)));
    const filled = cells.findLastIndex((row) => row.some((value) => value !== "")) + 1;
    return {
      name: page.name, title: page.title, sub: page.sub,
      ...(page.figures?.length && { figures: page.figures.map((figure) => ({ ...figure, value: name(figure.value, page.name) })) }),
      columns: page.columns.map(({ label, kind }, c) => {
        const [total, total2] = [page.total, page.total2].map((row) => name(row?.[c], page.name));
        return { label, kind, ...(shared[c] && { formula: shared[c] }), ...(total && { total }), ...(total2 && { total2 }) };
      }),
      rows: cells.slice(0, filled),
      blank: cells.length - filled,
      ...(page.rowHead && { rowHead: true }),
    };
  });
  return pages.length && !lost ? made : null;
};

const PRIOR_CHARS = 8000;
/** 이 대화에서 앞서 만든 시트를 고칠 바탕으로 싣는 글. 열 이름으로 옮기지 못하면 놓인 그대로 싣는다. */
export const priorSheetText = (prior) => {
  if (!Array.isArray(prior?.ops)) return "";
  const pages = namedPages(prior.ops);
  const body = JSON.stringify(pages ? { title: prior.title, look: prior.dress, pages } : prior.ops);
  if (body.length > PRIOR_CHARS) return "";
  return `[이 대화에서 앞서 만든 시트 「${prior.title || ""}」]\n${body}\n요청이 이 시트의 일부를 바꾸거나 더하라는 말이면, ${pages ? "이 JSON을 그대로 옮겨 적고 " : ""}말한 곳과 그 값으로 셈한 곳만 바꾸세요. 나머지 구성·항목·값·수식은 글자까지 그대로 두고, 빠뜨린 항목이 없어야 합니다. 다른 것을 새로 만들라는 말이면 이 내용은 쓰지 마세요.`;
};
