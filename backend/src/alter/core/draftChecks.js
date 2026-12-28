/**
 * 초안 정적 검사(2026-12-12 이음오피스 아이디어 7). No domain imports.
 *
 * 초안 검토(agent/reviewDraft.js)는 모델을 한 번 더 부른다. 코드로 볼 수 있는 것을 먼저 보고, 걸린 초안만 검토를 탄다.
 * 검토가 고치는 일 가운데 코드가 셀 수 있는 것:
 *  - unsourced: 요청·조회 자료·오늘 날짜에 없는 학교 사실 값(날짜, 시각, 전화번호, 금액, 인원)
 *  - holes: 내용 대신 남긴 자리(추후 안내, TBD, [이름 입력], XX)
 *  - empty: 제목만 있고 내용이 없는 칸
 * 빠진 항목·AI용 문장·단계 시간·빈칸 표시·지난 기록·영문 이름은 docContracts가 이미 본다.
 */

const FACT_RE =
  /\d{4}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*\/\s*\d{1,2}|\d{1,2}:\d{2}|(?:오전|오후)\s*\d{1,2}\s*시(?:\s*\d{1,2}\s*분)?|0\d{1,2}-\d{3,4}-\d{4}|\d[\d,]*\s*원|\d+\s*명/g;
const HOLE_RE = /추후\s*(?:안내|공지|기재)|\(기입 필요\)|\bTBD\b|\bTBA\b|\[\s*[^\]\n]{0,12}(?:입력|작성|기재|이름|날짜|연락처)\s*\]|X{2,}|ㅇㅇ/i;
/** 내용 대신 남긴 자리가 있는 줄인가. */
export const hasHole = (line) => HOLE_RE.test(String(line || ""));
// 1 pm, 1:00 PM, 1 p.m.
const EN_TIME = /\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\b\.?/i;
const HEADING_RE = /^\s{0,3}#{1,6}\s+\S/;

const squash = (value) => String(value || "").replace(/[\s,]+/g, "");

/** 같은 날짜를 다르게 쓴 것(3월 5일, 3/5, 03-05)을 한 꼴로. */
const dateKey = (value) => {
  const m = String(value).match(/(\d{1,2})\s*(?:월|\/)\s*(\d{1,2})/);
  return m ? `${Number(m[1])}-${Number(m[2])}` : "";
};

/** 같은 시각을 다르게 쓴 것(16:50, 오후 4시 50분, 16시 50분, 4:50 pm)을 한 꼴로. */
const timeKey = (value) => {
  const text = String(value);
  const english = text.match(EN_TIME);
  if (english) {
    const hour = Number(english[1]) % 12;
    return `${/^p/i.test(english[3]) ? hour + 12 : hour}:${Number(english[2] || 0)}`;
  }
  const colon = text.match(/(\d{1,2}):(\d{2})/);
  if (colon) return `${Number(colon[1])}:${Number(colon[2])}`;
  const m = text.match(/(오전|오후)?\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분|\s*(반))?/);
  if (!m) return "";
  let hour = Number(m[2]);
  if (m[1] === "오후" && hour < 12) hour += 12;
  return `${hour}:${m[4] ? 30 : Number(m[3] || 0)}`;
};

/** 오전·오후(am·pm)가 없는 12시 전 시각은 오후일 수도 있다. */
const timeKeys = (value) => {
  const key = timeKey(value);
  if (!key) return [];
  const [h, min] = key.split(":").map(Number);
  return h < 12 && !/오전/.test(value) && !EN_TIME.test(value) ? [key, `${h + 12}:${min}`] : [key];
};

/** 글에 든 시각 꼴(한국어·영어)을 모두 한 꼴로 모은다. */
export const timeKeysIn = (text) =>
  new Set(
    [
      ...String(text || "").matchAll(/\d{1,2}:\d{2}|(?:(?:오전|오후)\s*)?\d{1,2}\s*시(?:\s*\d{1,2}\s*분|\s*반)?/g),
      ...String(text || "").matchAll(new RegExp(EN_TIME.source, "gi")),
    ].flatMap((m) => timeKeys(m[0])),
  );

/** 글에 든 날짜 꼴(3월 5일, 3/5, 03-05)을 「달-날」로 모은다. */
export const dateKeysIn = (text) =>
  new Set([...String(text || "").matchAll(/(\d{1,2})\s*(?:월|\/|-|\.)\s*(\d{1,2})/g)].map((m) => `${Number(m[1])}-${Number(m[2])}`));

/**
 * 사용자가 요청에 준 날짜·시각 가운데 고치기 전 초안에는 있었는데 고친 초안에서 사라진 것. 검토는 요청에 없는
 * 값을 지우는 일을 하지만, 요청 값을 다른 꼴로 썼다고 지우면 안 된다(2026-12-16 10회차: 「1 pm」을 「1:00 PM」으로
 * 쓴 영어 안내문을 검토가 「(추후 안내)」로 바꿈).
 */
export const droppedGivenValues = ({ request, before, after }) => {
  const given = { time: timeKeysIn(request), date: dateKeysIn(request) };
  const was = { time: timeKeysIn(before), date: dateKeysIn(before) };
  const now = { time: timeKeysIn(after), date: dateKeysIn(after) };
  return ["time", "date"].flatMap((kind) =>
    [...given[kind]].filter((key) => was[kind].has(key) && !now[kind].has(key)).map((key) => `${kind}:${key}`),
  );
};

/**
 * 금액·인원의 수(쉼표·단위 없이). 근거는 단위 없이 숫자만 줄 수 있다(양식 칸 「금액: 225000」, JSON 값): 2026-12-21 측정
 * sk-resp-refine에서 「225000」을 「225,000원」으로 바르게 옮긴 초안을 근거 없는 값으로 봤다. 100보다 작은 수는 날짜·시각
 * 숫자와 우연히 같을 수 있어 단위까지 같아야 한다(squash 비교).
 */
const countOf = (value) => {
  const m = String(value).match(/^(\d[\d,]*)\s*\D$/); // FACT_RE에서 수 하나에 단위 한 글자인 것은 금액·인원뿐이다
  return m ? Number(m[1].replace(/,/g, "")) : NaN;
};
const numbersIn = (text) => new Set([...String(text || "").matchAll(/\d[\d,]*/g)].map((m) => Number(m[0].replace(/,/g, ""))));

/** 요청·자료에 없는 학교 사실 값(최대 6개). */
export const unsourcedFacts = (text, sources = []) => {
  const pool = sources.map((one) => String(one || "")).join("\n");
  const flat = squash(pool);
  const dates = dateKeysIn(pool);
  const times = timeKeysIn(pool);
  const numbers = numbersIn(pool);
  const out = [];
  for (const match of String(text || "").matchAll(FACT_RE)) {
    const value = match[0].trim();
    const day = dateKey(value);
    const clock = /[:시]/.test(value) && !/[월/]/.test(value) ? timeKeys(value) : [];
    const count = countOf(value);
    const known =
      flat.includes(squash(value)) || (day && dates.has(day)) || clock.some((key) => times.has(key)) || (count >= 100 && numbers.has(count));
    if (!known && !out.includes(value)) out.push(value);
    if (out.length >= 6) break;
  }
  return out;
};

/** 내용 대신 남긴 자리가 든 줄(최대 5개). */
export const holeLines = (text) =>
  String(text || "")
    .split(/\n+/)
    .filter(hasHole)
    .map((line) => line.trim().slice(0, 120))
    .slice(0, 5);

/** 제목만 있고 다음 제목이나 끝까지 내용이 없는 칸의 제목(최대 5개). */
export const emptySections = (text) => {
  const lines = String(text || "").split("\n");
  const out = [];
  lines.forEach((line, index) => {
    if (!HEADING_RE.test(line)) return;
    const level = line.match(/#+/)[0].length;
    let body = false;
    for (let at = index + 1; at < lines.length; at += 1) {
      const next = lines[at];
      if (HEADING_RE.test(next)) {
        // 아래 단계 제목은 이 칸의 내용이다.
        if (next.match(/#+/)[0].length > level) body = true;
        break;
      }
      if (next.trim()) {
        body = true;
        break;
      }
    }
    if (!body) out.push(line.replace(/^\s*#+\s*/, "").trim().slice(0, 40));
  });
  return out.slice(0, 5);
};

/**
 * @param {{ text: string, sources?: string[] }} params sources: 요청, 조회 자료, 오늘 날짜, 학교 이름 등 근거가 되는 글
 * @returns {{ unsourced: string[], holes: string[], empty: string[] }}
 */
export const draftFlags = ({ text, sources = [] }) => ({
  unsourced: unsourcedFacts(text, sources),
  holes: holeLines(text),
  empty: emptySections(text),
});

export const hasDraftFlags = (flags) => Boolean(flags && (flags.unsourced?.length || flags.holes?.length || flags.empty?.length));
