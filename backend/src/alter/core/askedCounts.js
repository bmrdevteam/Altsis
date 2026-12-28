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

/** 그 이름이 있는 줄이 한 번 값만 적고 모두 합한 값은 어디에도 적지 않았는가. */
const paidOnce = ({ after, name, except, one, all }) =>
  String(after || "").split("\n").some((line) => {
    const paid = line.includes(name) && !(except && line.includes(except)) && !line.includes(all.toLocaleString("ko-KR")) ? amounts(line) : [];
    return paid.length > 0 && paid.every((amount) => amount === one);
  });
const fareAfter = (said, word) => (said.includes(word) ? amounts(said.slice(said.indexOf(word), said.indexOf(word) + 20))[0] || 0 : 0);

/** 「열차 편도 38,600원 왕복」을 왕복 38,600원으로 적은 줄(chain2 ch-04b). */
export const oneWayAsBoth = ({ request, after }) => {
  const said = String(request || "");
  const fare = said.includes(BOTH_WAYS) ? fareAfter(said, ONE_WAY) : 0;
  return fare && paidOnce({ after, name: BOTH_WAYS, except: ONE_WAY, one: fare, all: fare * 2 })
    ? [`편도 ${fare.toLocaleString("ko-KR")}원의 왕복은 ${(fare * 2).toLocaleString("ko-KR")}원인데 왕복을 편도 값으로 적음(합계와 한글 금액도 함께)`]
    : [];
};

const NIGHT = "하룻밤";
const LODGING = "숙박";
const STAY = "박";
const DAYS = "일";
/** 「2박 3일」의 밤 수. 없으면 0 */
const nightsIn = (said) => Number([...said.matchAll(/(\d{1,2})(\p{L})\s*\d{1,2}(\p{L})/gu)].find((m) => m[2] === STAY && m[3] === DAYS)?.[1] || 0);
/** 「2박 3일, 숙박 하룻밤 70,000원」의 숙박비를 하룻밤 값으로 적은 줄(2026-12-28 시험판 ch-04b). */
const oneNightForAll = ({ request, after }) => {
  const said = String(request || "");
  const nights = nightsIn(said);
  const fare = nights > 1 ? fareAfter(said, NIGHT) : 0;
  return fare && paidOnce({ after, name: LODGING, one: fare, all: fare * nights })
    ? [`하룻밤 ${fare.toLocaleString("ko-KR")}원씩 ${nights}박이면 ${(fare * nights).toLocaleString("ko-KR")}원인데 숙박비를 하룻밤 값으로 적음(합계와 한글 금액도 함께)`]
    : [];
};

/** 출장비에서 한 번 값을 모두 합한 값으로 적은 곳. 문서(writeDocument.tool.js)와 답(agent/finalChecks.js)이 함께 본다. */
export const wrongTripCosts = (turn) => [...oneWayAsBoth(turn), ...oneNightForAll(turn)];
export const tripCostsNote = (wrong) => `사용자가 준 값으로 셈한 금액이 맞지 않습니다: ${wrong.join("; ")}. 표와 합계를 다시 셈해 답 전체를 고쳐 쓰세요. 준 말에 뜻이 드러나 있으니 다른 셈을 나란히 적거나 되묻지 마세요.`;

const PER_DAY = "하루";
const MEAL_DAYS = { 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5 };
const won = (value) => `${value.toLocaleString("ko-KR")}원`;
/**
 * 출장비를 쓰기 전에 주는 셈. 틀린 뒤에 되돌리는 것만으로는 「편도인가요 왕복인가요」로 되묻고 끝난 턴을 막지 못했고,
 * 그다음 턴은 처음 말의 값을 보지 않아 「확인 필요」가 끝까지 남았다(2026-12-28 full1·full2 ch-04b 세 번 다 0점).
 */
export const tripSumsNote = (request) => {
  const said = String(request || "");
  const nights = nightsIn(said);
  const fare = said.includes(BOTH_WAYS) ? fareAfter(said, ONE_WAY) : 0;
  const night = nights > 1 ? fareAfter(said, NIGHT) : 0;
  if (!fare && !night) return "";
  const lines = [fare && `왕복 = 편도 ${won(fare)} × 2 = ${won(fare * 2)}`, night && `숙박 ${nights}박 = 하룻밤 ${won(night)} × ${nights} = ${won(night * nights)}`];
  const daily = fareAfter(said, PER_DAY);
  const days = Object.entries(MEAL_DAYS).find(([word]) => said.includes(word))?.[1] || 0;
  if (daily && days) lines.push(`하루 ${won(daily)} × ${days}일 = ${won(daily * days)}`);
  return `사용자가 적은 값의 셈입니다(한 사람 기준): ${lines.filter(Boolean).join("; ")}. 뜻이 드러나 있으니 편도인지 왕복인지, 하룻밤 값인지 전체 값인지 되묻지 말고 이 값으로 쓰고 합계를 냅니다. 사람이 여럿이면 사람 수를 곱합니다.`;
};
