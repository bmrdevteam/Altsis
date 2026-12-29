/**
 * 본문에 쓴 내역 표의 셈을 코드로 확인한다. No DB. 결재 문서의 금액이 틀리면 반려된다.
 * 수량×단가=금액, 금액을 더한 값=합계 줄. 읽지 못하는 줄은 건너뛴다(없는 잘못을 만들지 않는다).
 */
const squash = (text) => String(text || "").replace(/[\s*]/g, "");
/** 「1,800,000원 (900,000원×2대)」·「900,000원 × 2대 = 1,800,000원」의 셈 풀이. 금액만 읽게 뗀다. */
const WORK = /\([^()]*[×xX][^()]*\)$|^[^=]*[×xX][^=]*=/;
const amount = (text) => {
  const m = squash(text).replace(WORK, "").match(/^(?:금|₩|￦)?(-?\d[\d,]*(?:\.\d+)?)(?:원|개|권|명|부|대|팩|박스|세트|병|장|상자|묶음|통|벌|ea|EA)?(?:정)?$/);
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

/** 곱해 볼 수가 이보다 많으면 우연히 맞는 곱이 생기므로 앞의 것만 본다. */
const FACTORS = 40;
/** 이보다 작은 수는 우연히 곱이 되기 쉬워 곱으로 인정하지 않는다. */
const MIN_PRODUCT = 1000;
const productsOf = (numbers) => {
  const list = [...new Set(numbers)].filter((n) => n > 1).slice(0, FACTORS);
  const out = new Set();
  list.forEach((a, i) => list.slice(i).forEach((b, j) => {
    out.add(a * b);
    list.slice(i + j).forEach((c) => out.add(a * b * c));
  }));
  return out;
};

/**
 * 말한 수에서 셈해 나온 표의 수: 말한 수 두셋의 곱, 그 열을 더한 합계, 합계나 같은 줄 금액끼리의 차이. 견적 비교표는 금액 열이 업체 이름이라
 * checkedTotals가 보지 못해, 맞게 셈한 금액 여덟 개에 「대화에 없던 숫자」 경고가 붙었다(2026-12-26 forms tf-compare).
 */
export const workedOut = (text, said = []) => {
  const known = new Set(said);
  const products = productsOf(said);
  const backed = (n) => known.has(n) || (n >= MIN_PRODUCT && products.has(n));
  return tablesOf(text).flatMap(([head, ...body]) => {
    const isSum = (row) => row.some((cell) => SUM_WORDS.has(squash(cell)));
    const items = body.filter((row) => !isSum(row));
    const sums = body.filter(isSum).flatMap((row) =>
      head.flatMap((_, at) => {
        const cells = items.map((one) => amount(one[at]));
        const total = amount(row[at]);
        return total !== null && cells.length && cells.every((n) => n !== null && backed(n)) && cells.reduce((sum, n) => sum + n, 0) === total ? [total] : [];
      })
    );
    // 단가×수량=금액이 맞고 금액이 말한 수의 곱이면 그 수량도 셈한 값이다(3명×5회 → 「15식」).
    const counts = items.flatMap((row) => {
      const numbers = row.map((cell) => amount(cell) ?? Number(squash(cell).replace(WORK, "").match(/^(\d+)\D+$/)?.[1] ?? NaN)).filter((n) => n > 0);
      return numbers.filter((n) => numbers.some((price) => known.has(price) && numbers.some((total) => total === n * price && backed(total))));
    });
    // 합계끼리, 또 같은 줄의 금액끼리의 차이(「숙박은 A가 400,000원 낮음」).
    const between = (list) => list.flatMap((a) => list.filter((b) => a > b).map((b) => a - b));
    const gaps = [sums, ...items.map((row) => row.map(amount).filter((n) => n >= MIN_PRODUCT && backed(n)))].flatMap(between);
    return [...items.flat().map(amount).filter((n) => n !== null && backed(n)), ...counts, ...sums, ...gaps];
  });
};

/** 셈 풀이를 옆에 적은 수(「13식(2명×5회 + 1명×3회)」). 풀이가 맞고, 풀이에 든 두 자리 넘는 수를 모두 들었을 때만이다. */
export const shownWork = (text, said = []) => {
  const known = new Set(said);
  return [...String(text || "").matchAll(/(\d[\d,]*)[^\d()|\n]{0,6}\(([^()\n]*[×xX][^()\n]*)\)/g)].flatMap(([, total, work]) => {
    const terms = work.split("+").map((term) => (term.match(/\d[\d,]*/g) || []).map((n) => Number(n.replace(/,/g, ""))));
    const n = Number(total.replace(/,/g, ""));
    const right = terms.every((term) => term.length) && terms.reduce((sum, term) => sum + term.reduce((all, one) => all * one, 1), 0) === n;
    return right && terms.flat().every((one) => one < 10 || known.has(one)) ? [n] : [];
  });
};

const POINT = "점";
/** 칸에 하나만 적힌 점수. 빈 칸은 0, 「13~15점」 같은 구간이나 점수가 여럿인 칸은 null(읽지 않는다). */
const pointsIn = (cell) => {
  const text = squash(cell);
  if (!text || text === "-") return 0;
  const found = [...text.matchAll(/\d+(?:\.\d+)?/g)].filter((one) => text[one.index + one[0].length] === POINT);
  if (found.length !== 1 || /[~∼–-]/.test(text[found[0].index - 1] || "")) return null;
  return Number(found[0][0]);
};
const TOTAL = "합계";
const lineOff = (label, cells, total) => {
  const parts = cells.map(pointsIn);
  const said = pointsIn(total);
  if (parts.includes(null) || !said || parts.filter(Boolean).length < 2) return [];
  const sum = parts.reduce((all, n) => all + n, 0);
  return sum === said ? [] : [`「${squash(label).slice(0, 20)}」 합계는 ${said}점이 아니라 ${sum}점`];
};

/** 배점 표(이원목적분류표·채점표)의 가로·세로 합계가 칸의 점수와 다른 곳(2026-12-26 teacher tc-test-items: 55점을 50점으로 적음). */
export const wrongPoints = (text) =>
  tablesOf(text).flatMap(([head, ...body]) => {
    const isTotal = (row) => squash(row[0]).endsWith(TOTAL);
    const items = body.filter((row) => !isTotal(row));
    const across = squash(head[head.length - 1]).endsWith(TOTAL) ? body.flatMap((row) => lineOff(row[0], row.slice(1, -1), row[row.length - 1])) : [];
    const down = body.filter(isTotal).flatMap((row) => row.slice(1).flatMap((total, i) => lineOff(head[i + 1], items.map((one) => one[i + 1]), total)));
    return [...across, ...down];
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

const WON_UNIT = "원";
/** 조각에 적힌 금액 하나. 없거나 둘 이상이거나 곱셈이 끼면 null(읽지 않는다). */
const onlyWon = (part) => {
  if (/[×xX*]/.test(part)) return null;
  const found = [...part.matchAll(/\d[\d,]*/g)].filter((one) => part.slice(one.index + one[0].length).trimStart().startsWith(WON_UNIT));
  return found.length === 1 ? Number(found[0][0].replace(/,/g, "")) : null;
};

/** 글줄에 더하기로 적은 금액(「체험비 25,000원 + 식비 8,000원 = 합계 35,000원」)이 틀린 곳(#2960: 점검이 「계산은 맞습니다」라고 함). */
export const wrongSpokenSums = (text) =>
  String(text || "").split("\n").flatMap((line) => {
    const sides = line.split("=");
    const parts = sides[0].split("+").map(onlyWon);
    const said = sides.length === 2 ? onlyWon(sides[1]) : null;
    if (parts.length < 2 || parts.includes(null) || said === null) return [];
    const sum = parts.reduce((all, n) => all + n, 0);
    return sum === said ? [] : [`${parts.map((n) => `${won(n)}원`).join(" + ")}은 ${won(said)}원이 아니라 ${won(sum)}원`];
  });
