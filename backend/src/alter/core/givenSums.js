/**
 * 사용자가 이번 말에 적은 셈(「25개 × 3,600원 = 80,000원」, 합계, 예산)이 맞는지 코드로 본다. No domain imports.
 * 모델은 틀린 곳 하나만 짚어 되묻고 합계와 예산 초과는 말하지 않았다(2026-12-26 teacher 측정 tc-draft-mismatch).
 * 읽지 못하는 줄은 건너뛴다(없는 잘못을 만들지 않는다).
 */
const LINE_RE = /^(.*?)(\d[\d,]*)[^\d×xX*=]{0,6}[×xX*]\s*(\d[\d,]*)[^\d=]{0,4}=\s*(\d[\d,]*)/;
const WON = "원";
const TOTAL = "합계";
const BUDGET = "예산";
const number = (text) => Number(String(text).replace(/,/g, ""));
const won = (n) => `${n.toLocaleString("en-US")}원`;

/** 낱말 바로 뒤(12자 안)에 적힌 금액. 없으면 0. */
const amountAfter = (text, word) => {
  const at = text.indexOf(word);
  const rest = at < 0 ? "" : text.slice(at + word.length);
  const found = /^\D{0,12}(\d[\d,]*)\s?/.exec(rest);
  return found && rest.slice(found[0].length).startsWith(WON) ? number(found[1]) : 0;
};

/** @returns {string[]} 어긋난 곳을 모두, 셈한 값과 함께. 맞거나 셈이 두 줄보다 적으면 []. */
export const givenSumProblems = (message) => {
  const text = String(message || "");
  const rows = text.split("\n").map((line) => LINE_RE.exec(line.trim())).filter(Boolean).map(([, name, count, price, said]) => ({ name: name.trim().slice(0, 20), count: number(count), price: number(price), said: number(said) }));
  if (rows.length < 2) return [];
  const total = rows.reduce((sum, row) => sum + row.count * row.price, 0);
  const saidTotal = amountAfter(text, TOTAL);
  const budget = amountAfter(text, BUDGET);
  const wrong = rows.filter((row) => row.count * row.price !== row.said).map((row) => `「${row.name}」 ${row.count}×${won(row.price)}: 적은 금액 ${won(row.said)}, 셈한 금액 ${won(row.count * row.price)}`);
  if (saidTotal && saidTotal !== total) wrong.push(`합계: 적은 금액 ${won(saidTotal)}, 셈한 금액 ${won(total)}`);
  if (budget && total > budget) wrong.push(`예산 초과: 셈한 합계 ${won(total)}, 예산 ${won(budget)}, 넘는 금액 ${won(total - budget)}`);
  return wrong;
};

/** 쓰기 전에 알리는 줄. 맞으면 "". */
export const givenSumsNote = (message) => {
  const wrong = givenSumProblems(message);
  return wrong.length ? `이번 말에 적힌 금액이 맞지 않습니다: ${wrong.join("; ")}. 어느 값이 맞는지 되묻지 말고 셈한 금액으로 결과물을 끝까지 만든 뒤, 위의 어긋난 곳을 답에 하나도 빠뜨리지 말고 알리고 맞는지 확인해 달라고 하세요.` : "";
};
