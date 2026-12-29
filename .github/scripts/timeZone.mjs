/**
 * 시간대 래칫. 노드 기본 모듈만 쓴다.
 * 학교 시간대는 backend/src/utils/schoolTime.js와 frontend/src/i18n/schoolTime.ts가 셈한다(CLAUDE.md 「시간대」).
 * 서울을 박아 쓴 자리("Asia/Seoul", "+09:00", 9 * 60 * 60)와 서버·브라우저 시간대에 기대는 자리(.setHours, 현지 getter,
 * toISOString().slice(0, 10), timeZone 없는 toLocaleDateString)를 파일마다 세어 늘지 못하게 한다. 줄이는 것은 언제나 된다.
 * 이 수가 진짜 어긋남인지(브라우저 시각을 일부러 쓰는 화면도 있다)는 검사가 가릴 수 없으므로,
 * 늘려야 하면 예외 파일에 까닭을 적고 사람 리뷰를 받는다.
 */
import { isTarget as isSizeTarget } from "./fileSize.mjs";

/** 집: 시간대 셈이 있어야 할 곳. 세지 않는다. */
export const TIME_ZONE_HOMES = [
  "backend/src/utils/schoolTime.js",
  "frontend/src/i18n/schoolTime.ts",
  "frontend/src/i18n/format.ts",
];

/** 검사 대상: 큰 파일 검사와 같은 범위에서 집과 Alter 측정 코드(alter/eval)를 뺀다. */
export const isTimeZoneTarget = (file) => {
  const name = String(file || "");
  return isSizeTarget(name) && !TIME_ZONE_HOMES.includes(name) && !/(^|\/)alter\/eval\//.test(name);
};

const stripComments = (text) =>
  String(text || "")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:\\"'`])\/\/[^\n]*/g, "$1");

/** 종류마다 세는 정규식. 한 자리가 두 종류에 걸리지 않게 나눴다. */
const SIMPLE_KINDS = {
  /** 서울을 이름으로 박은 자리 */
  seoulName: /Asia\/Seoul/g,
  /** 서울 오프셋을 글로 박은 자리 */
  seoulOffsetText: /\+09:00/g,
  /** 서울 오프셋을 셈으로 박은 자리: 9 * 60, 9 * 60 * 60(* 1000) */
  seoulOffsetMath: /(?<![\w.])9\s*\*\s*60(?:\s*\*\s*60)?(?![\w.])/g,
  /** KST_MS·KST_OFFSET_MS 같은 상수(정의와 쓰는 자리 모두) */
  kstConstant: /\bKST_[A-Z0-9_]*(?:MS|OFFSET|HOURS|MINUTES)[A-Z0-9_]*\b/g,
  /** 서버·브라우저 시간대의 자정을 만드는 자리 */
  setHours: /\.setHours\(/g,
  /** 서버·브라우저 시간대로 읽는 자리 */
  localGetter: /\.get(?:Day|Hours|Minutes|Date|Month|FullYear)\(/g,
  /** UTC 날짜를 「오늘」로 쓰는 자리 */
  utcDayKey: /\.toISOString\(\)\s*\.\s*(?:slice\(\s*0\s*,\s*10\s*\)|split\(\s*(["'`])T\1\s*\)\s*\[\s*0\s*\])/g,
};
const LOCALE_CALL = /\.toLocale(?:Date|Time)String\(/g;

export const TIME_ZONE_KINDS = [...Object.keys(SIMPLE_KINDS), "localeNoZone"];

/** 여는 괄호 바로 뒤(start)부터 짝이 맞는 닫는 괄호까지의 글. 안쪽 부름의 인자(괄호 안)는 뺀다. */
const argumentsFrom = (source, start) => {
  let depth = 1;
  let own = "";
  for (let at = start; at < source.length && depth > 0; at += 1) {
    if (source[at] === "(") depth += 1;
    else if (source[at] === ")") depth -= 1;
    else if (depth === 1) own += source[at];
  }
  return own;
};

/**
 * 글 안의 종류별 수. 주석은 세지 않는다.
 * @param {string} text
 * @returns {Record<string, number>}
 */
export const countTimeZoneKinds = (text) => {
  const source = stripComments(text);
  const kinds = {};
  for (const [kind, pattern] of Object.entries(SIMPLE_KINDS)) kinds[kind] = (source.match(pattern) || []).length;
  kinds.localeNoZone = 0;
  for (const match of source.matchAll(LOCALE_CALL)) {
    if (!/\btimeZone\b/.test(argumentsFrom(source, match.index + match[0].length))) kinds.localeNoZone += 1;
  }
  return kinds;
};

/** 글 안의 수(모든 종류의 합). */
export const countTimeZone = (text) => Object.values(countTimeZoneKinds(text)).reduce((total, value) => total + value, 0);

const MIN_REASON = 20;
const HINT =
  "시각은 학교 시간대로 셈합니다: 서버는 backend/src/utils/schoolTime.js, 화면은 frontend/src/i18n/schoolTime.ts와 i18n/format.ts를 쓰세요(CLAUDE.md 「시간대」). " +
  "브라우저 시각을 일부러 쓰는 자리라면 .github/timezone-exceptions.json에 까닭을 적고 사람 리뷰를 받으세요.";

/**
 * @param {Record<string, number>} counts 대상 파일 → 지금 수(0이면 빼도 된다)
 * @param {{ files: Record<string, number> }} baseline
 * @param {{ files: Record<string, { max: number, reason: string }> }} exceptions
 * @param {{ targetCountOf?: (file: string) => number | null, sourceCountOf?: (file: string) => number | null }} [sides]
 *   반영 PR(→ v20·test)은 한국어 정규식 래칫과 같이, 대상 브랜치에 이미 있던 수이거나 PR 쪽에서는 상한 안이면 이 PR 탓이 아니므로 넘어간다.
 * @returns {{ errors: string[], shrunk: string[], gone: string[] }}
 */
export const checkTimeZone = (counts, baseline, exceptions, { targetCountOf = () => null, sourceCountOf = () => null } = {}) => {
  const errors = [];
  const shrunk = [];
  const base = baseline?.files || {};
  const allowed = exceptions?.files || {};
  for (const [file, count] of Object.entries(counts)) {
    if (!count) continue;
    const known = Object.prototype.hasOwnProperty.call(base, file);
    let limit = known ? base[file] : 0;
    const exception = allowed[file];
    if (exception) {
      if (String(exception.reason || "").trim().length < MIN_REASON) {
        errors.push(`${file}: 예외에 근거가 없습니다(${MIN_REASON}자 이상).`);
        continue;
      }
      if (Number.isInteger(exception.max)) limit = Math.max(limit, exception.max);
    }
    if (count > limit) {
      const onTarget = targetCountOf(file);
      const onSource = sourceCountOf(file);
      if ((Number.isInteger(onTarget) && count <= onTarget) || (Number.isInteger(onSource) && onSource <= limit)) continue;
      errors.push(`${file}: 시간대에 기대는 자리가 ${limit}곳에서 ${count}곳으로 늘었습니다. ${HINT}`);
    } else if (known && count < base[file]) shrunk.push(`${file}: ${base[file]} → ${count}`);
  }
  const gone = Object.keys(base).filter((file) => !counts[file]);
  return { errors, shrunk, gone };
};

/** 기준선을 낮추기만 한다. 새로 생긴 파일은 올리지 않는다. 없어지거나 0이 된 파일은 뺀다. */
export const lowerTimeZoneBaseline = (counts, baseline) => {
  const files = {};
  for (const [file, max] of Object.entries(baseline?.files || {})) {
    if (!counts[file]) continue;
    files[file] = Math.min(max, counts[file]);
  }
  return { ...baseline, files };
};

/** 보고용: 파일 수를 영역(backend/src/<폴더>, frontend/src/<폴더>)별로 더한다. */
export const sumByArea = (counts) => {
  const areas = {};
  for (const [file, count] of Object.entries(counts)) {
    const area = file.split("/").slice(0, 3).join("/").replace(/\.[a-z]+$/, "");
    areas[area] = (areas[area] || 0) + count;
  }
  return Object.fromEntries(Object.entries(areas).sort(([a], [b]) => a.localeCompare(b)));
};
