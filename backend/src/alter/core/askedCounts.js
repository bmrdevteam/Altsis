/**
 * 사용자가 말한 더하고 빼는 수와 표를 견준다. No domain imports.
 * 「이해 2문항을 빼고 지식 1문항, 적용 1문항을 더 넣자」에 두 문항씩 더하고 이해를 넷 뺐다. 합계가 100점으로 맞아
 * 답은 요청대로 한 것처럼 말했다(2026-12-28 chain2 ch-21a). 합계 확인으로는 잡히지 않아 줄 수를 직접 센다.
 */
import { tablesIn } from "./tableSums.js";

const ITEM = "문항";
const DROP = "빼";
const CUT = "줄";
const MORE = "더";
const GROW = "늘";
const PUT = "넣";
const ADD = "추가";
const TO = "으로";
const MIN_ROWS = 6;
const COUNT = /(\p{L}+)\s*(\d{1,2})\s*(\p{L}+)/gu;

const signOf = (gap) => {
  const minus = gap.includes(DROP) || gap.includes(CUT);
  const plus = gap.includes(MORE) || gap.includes(GROW) || gap.includes(PUT) || gap.includes(ADD);
  return minus === plus ? 0 : minus ? -1 : 1;
};

/** 말한 갈래마다 늘거나 줄 문항 수. 하나라도 뜻이 흐리면 빈 목록(틀린 되돌림보다 낫다). */
export const askedDeltas = (request) => {
  const text = String(request || "");
  const found = [...text.matchAll(COUNT)].filter((m) => m[3].startsWith(ITEM));
  if (found.some((m) => m[3].startsWith(ITEM + TO))) return [];
  let sign = 0;
  const out = [];
  for (let i = found.length - 1; i >= 0; i -= 1) {
    const end = found[i].index + found[i][0].length;
    const gap = text.slice(end, found[i + 1]?.index ?? end + 14);
    sign = signOf(gap) || (gap.trim().length <= 2 ? sign : 0);
    if (!sign) return [];
    out.unshift({ label: found[i][1], delta: sign * Number(found[i][2]) });
  }
  return new Set(out.map((one) => one.label)).size === out.length ? out : [];
};

/** 문항마다 한 줄인 표에서 그 갈래의 줄 수. 그런 표가 없으면 NaN. */
const rowsOf = (text, label) => {
  const counts = tablesIn(text)
    .filter(({ rows }) => rows.length >= MIN_ROWS)
    .map(({ head, rows }) => Math.max(0, ...head.map((_, at) => rows.filter((row) => row[at] === label).length)));
  return counts.length ? Math.max(...counts) : NaN;
};

/** @returns {string[]} 「지식: 7문항에서 1 늘려 8문항이어야 하는데 9문항」 */
export const wrongDeltas = ({ request, before, after }) =>
  askedDeltas(request).flatMap(({ label, delta }) => {
    const [was, now] = [rowsOf(before, label), rowsOf(after, label)];
    if (!(was >= 2) || !Number.isFinite(now) || now === was + delta) return [];
    return [`「${label}」 앞 문서 ${was}문항, 말한 대로면 ${was + delta}문항, 쓴 글 ${now}문항`];
  });

const ONE_WAY = "편도";
const BOTH_WAYS = "왕복";
const WON = "원";
const MONEY = /(\d[\d,]*)\s*(\p{L})/gu;
const amounts = (text) => [...String(text).matchAll(MONEY)].filter((m) => m[2] === WON).map((m) => Number(m[1].replace(/,/g, "")));

/** 「열차 편도 38,600원 왕복」을 왕복 38,600원으로 적은 줄(chain2 ch-04b). */
export const oneWayAsBoth = ({ request, after }) => {
  const said = String(request || "");
  const at = said.indexOf(ONE_WAY);
  if (at < 0 || !said.includes(BOTH_WAYS)) return [];
  const [fare] = amounts(said.slice(at, at + 20));
  if (!fare) return [];
  const wrong = String(after || "").split("\n").some((line) => {
    const paid = line.includes(BOTH_WAYS) && !line.includes(ONE_WAY) ? amounts(line) : [];
    return paid.length > 0 && paid.every((one) => one === fare);
  });
  return wrong ? [`편도 ${fare.toLocaleString("ko-KR")}원의 왕복은 ${(fare * 2).toLocaleString("ko-KR")}원인데 왕복을 편도 값으로 적음(합계와 한글 금액도 함께)`] : [];
};
