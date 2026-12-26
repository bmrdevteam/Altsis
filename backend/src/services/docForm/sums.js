/**
 * 본문에 쓴 내역 표의 셈을 코드로 확인한다. No DB. 결재 문서의 금액이 틀리면 반려된다.
 * 수량×단가=금액, 금액을 더한 값=합계 줄. 읽지 못하는 줄은 건너뛴다(없는 잘못을 만들지 않는다).
 */
const squash = (text) => String(text || "").replace(/[\s*]/g, "");
const amount = (text) => {
  const m = squash(text).match(/^(?:금|₩|￦)?(-?\d[\d,]*(?:\.\d+)?)(?:원|개|권|명|부|대|팩|박스|세트|병|장|ea|EA)?(?:정)?$/);
  return m ? Number(m[1].replace(/,/g, "")) : null;
};
const HEADS = { count: ["수량", "개수", "인원"], price: ["단가"], total: ["금액", "합계", "소계", "계", "예상금액", "가격"] };
const SUM_WORDS = new Set(["합계", "총계", "계", "총액", "합계금액", "총합계"]);
const won = (n) => n.toLocaleString("en-US");

const tablesOf = (text) => {
  const tables = [];
  let rows = [];
  for (const line of [...String(text || "").split("\n"), ""]) {
    if (/^\s*\|.*\|\s*$/.test(line)) {
      if (!/^[\s|:-]+$/.test(line)) rows.push(line.trim().slice(1, -1).split("|").map((one) => one.trim()));
    } else if (rows.length) {
      tables.push(rows);
      rows = [];
    }
  }
  return tables;
};

const columnOf = (head, words) => head.findIndex((cell) => words.some((word) => squash(cell).split("(")[0] === word));

/** 표에서 코드가 확인한 금액·합계(대화에 없어도 지어낸 수가 아니다). wrongSums가 []일 때만 쓴다. */
export const checkedTotals = (text) =>
  tablesOf(text).flatMap(([head, ...body]) => {
    const col = columnOf(head, HEADS.total);
    if (col < 0) return [];
    const totals = body.map((row) => amount(row[col])).filter((n) => n !== null);
    return [...totals, totals.reduce((sum, n) => sum + n, 0)];
  });

/** @returns {string[]} 틀린 셈을 고칠 수 있게 적은 말. 맞으면 []. */
export const wrongSums = (text) => {
  const wrong = [];
  for (const [head, ...body] of tablesOf(text)) {
    const col = Object.fromEntries(Object.entries(HEADS).map(([key, words]) => [key, columnOf(head, words)]));
    if (col.total < 0) continue;
    let sum = 0;
    let whole = true;
    for (const row of body) {
      const total = amount(row[col.total]) ?? (SUM_WORDS.has(squash(row[0])) ? row.map(amount).filter((n) => n !== null).pop() ?? null : null);
      if (row.some((cell) => SUM_WORDS.has(squash(cell)))) {
        if (whole && sum && total !== null && total !== sum) wrong.push(`합계는 ${won(total)}이 아니라 ${won(sum)}`);
        continue;
      }
      if (total === null) {
        whole = false;
        continue;
      }
      sum += total;
      const count = col.count >= 0 ? amount(row[col.count]) : null;
      const price = col.price >= 0 ? amount(row[col.price]) : null;
      if (count !== null && price !== null && count * price !== total) wrong.push(`「${row[0].slice(0, 20)}」 ${won(count)}×${won(price)}은 ${won(total)}이 아니라 ${won(count * price)}`);
    }
  }
  return wrong;
};
