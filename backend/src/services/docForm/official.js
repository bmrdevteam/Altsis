/**
 * 공문서 표기를 코드로 맞춘다(행정업무 운영 규정의 표기, 학교 공문서 매뉴얼도 같다). No DB.
 *  - 「끝.」 앞은 두 칸. 결재 문서 본문에 「끝.」이 없으면 붙이고, 표로 끝나면 다음 줄에 쓴다.
 *  - 「금145,000원(금일십사만오천원)」의 한글 금액은 숫자에서 만든다.
 *  - 날짜 뒤 요일이 달력과 다르면 고칠 말을 준다(날짜와 요일 가운데 무엇이 맞는지는 코드가 정하지 못한다).
 * 학교마다 다른 규칙(제목 짓는 법·회람자)은 코드에 두지 않고 학교 라이브러리에서 읽는다(schoolWritingRules.js).
 */
const DIGITS = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
const PLACES = ["", "십", "백", "천"];
const UNITS = ["", "만", "억", "조"];
const DAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** 145000 → 「일십사만오천」. */
export const hangulAmount = (value) => {
  const digits = String(Math.trunc(Math.abs(Number(value) || 0)));
  if (digits === "0") return "영";
  let out = "";
  for (let end = digits.length, unit = 0; end > 0; end -= 4, unit += 1) {
    const group = digits.slice(Math.max(0, end - 4), end);
    const words = [...group].map((digit, i) => (digit === "0" ? "" : DIGITS[Number(digit)] + PLACES[group.length - 1 - i])).join("");
    if (words) out = words + UNITS[unit] + out;
  }
  return out;
};

const AMOUNT_WORDS = /금\s?([\d,]+)\s?원\s?\(\s?금?\s?[^()\d]{2,40}원(정?)\s?\)/g;
const DATE_DAY = /(\d{4})\.\s?(\d{1,2})\.\s?(\d{1,2})\.?\s?\((.)\)/g;
const isRow = (line) => /^\s*\|.*\|\s*$/.test(line);

const UNKNOWN_CELLS = new Set(["정보없음", "추후안내", "추후확정", "추후기재", "미정", "-", "–", "—"]);
const isUnknown = (cell) => UNKNOWN_CELLS.has(String(cell || "").replace(/[\s()]/g, ""));
const cellsOf = (line) => line.trim().slice(1, -1).split("|").map((cell) => cell.trim());

/** 표에서 모르는 값뿐인 열을 뺀다. 말하지 않은 규격·단가 칸이 「정보 없음」으로 채워진 기안이 나왔다(forms 측정). 첫 열과 머리글만 있는 표는 둔다. 뺀 열의 이름을 dropped에 담는다. */
export const withoutUnknownColumns = (value, dropped = []) => {
  const lines = String(value || "").split("\n");
  for (let start = 0; start < lines.length; start += 1) {
    if (!isRow(lines[start])) continue;
    let end = start;
    while (end < lines.length && isRow(lines[end])) end += 1;
    const rows = lines.slice(start, end).map(cellsOf);
    const body = rows.slice(2);
    const even = rows.every((row) => row.length === rows[0].length);
    const unknown = (at) => at > 0 && body.some((row) => isUnknown(row[at])) && body.every((row) => !row[at] || isUnknown(row[at]));
    const drop = even && body.length ? rows[0].map((_, at) => unknown(at)) : [];
    dropped.push(...rows[0].filter((_, at) => drop[at]));
    if (drop.some(Boolean)) rows.forEach((row, i) => { lines[start + i] = `| ${row.filter((_, at) => !drop[at]).join(" | ")} |`; });
    start = end;
  }
  return lines.join("\n");
};

const RELATED = "관련";
/** 첫 항목 「관련」에 번호가 빠지고 다음 항목이 1.로 시작하면 「1. 관련」부터 차례로 다시 매긴다(2026-12-26 forms 측정). */
export const numberRelated = (value) => {
  const lines = String(value || "").split("\n");
  const at = lines.findIndex((line) => /^\d+\.\s/.test(line) || line.trim().startsWith(RELATED));
  if (at < 0 || !/^\s*:/.test(lines[at].trim().slice(RELATED.length)) || !lines[at].trim().startsWith(RELATED)) return String(value || "");
  let next = 0;
  const top = lines.slice(at + 1).filter((line) => /^\d+\.\s/.test(line));
  if (!top.length || !top.every((line, i) => Number.parseInt(line, 10) === i + 1)) return String(value || "");
  return lines.map((line, i) => (i === at ? `${(next = 1)}. ${line.trim()}` : i > at && /^\d+\.\s/.test(line) ? line.replace(/^\d+/, String((next += 1))) : line)).join("\n");
};

const ATTACHED = "붙임";
const NO_ATTACHMENT = new Set(["없음", "해당없음"]);
/** 붙임이 없으면 붙임 줄을 두지 않는다. 「붙임  없음.」이 붙임이 있는 문서로 읽혀 제출 카드가 임시 저장이 됐다(2026-12-26 forms tf-outside). */
export const withoutEmptyAttachment = (value) =>
  String(value || "").split("\n").filter((line) => {
    const text = line.replace(/[\s:.]/g, "");
    return !text.startsWith(ATTACHED) || !NO_ATTACHMENT.has(text.slice(ATTACHED.length).replace("끝", ""));
  }).join("\n");

/** 「금561,000원(금오십육만천원)」의 한글 금액을 숫자에서 다시 만든다. */
export const amountWords = (value) => String(value || "").replace(AMOUNT_WORDS, (_, digits, tail) => `금${digits}원(금${hangulAmount(digits.replace(/,/g, ""))}원${tail})`);

/** 결재 문서 본문의 표기 맞추기. */
export const officialBody = (value) => {
  const text = amountWords(withoutUnknownColumns(numberRelated(withoutEmptyAttachment(value))).trimEnd());
  if (!text) return text;
  const bare = text.replace(/\s*끝\s*\.?$/, "");
  if (!bare.trim()) return text;
  const last = bare.split("\n").pop();
  return isRow(last) ? `${bare}\n  끝.` : `${bare}  끝.`;
};

/** 달력과 다른 요일. */
export const wrongWeekdays = (value) =>
  [...String(value || "").matchAll(DATE_DAY)].flatMap(([whole, y, m, d, day]) => {
    const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    const real = DAYS[date.getUTCDay()];
    return DAYS.includes(day) && date.getUTCMonth() === Number(m) - 1 && real !== day ? [`${whole}는 (${real})`] : [];
  });
