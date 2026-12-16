/**
 * 한국어 정규식 래칫(#870·#872). 노드 기본 모듈만 쓴다.
 * 사용자 말의 뜻(의도)은 모델과 라우팅 골든 세트(#862)가 정한다. 코드는 명시적 명령·날짜·학기·교시·이름 같은 값만 다룬다.
 * 그런데 "저장되면 …", "옮겨 줘" 같은 한국어 정규식을 도구 파일에 바로 더하는 일이 반복됐다(#1122 afterSaveSteps).
 * 줄 수와 같이 파일마다 한국어(한글이 든) 정규식 수를 세어 늘지 못하게 한다. 이 수가 의도 규칙인지 값 규칙인지는
 * 검사가 가릴 수 없으므로, 늘려야 하면 예외 파일에 까닭을 적고 사람 리뷰(CODEOWNERS)를 받는다.
 */

const HANGUL = /[가-힣ㄱ-ㆎ]/;

/** 검사 대상: isTarget(fileSize.mjs)과 같은 범위. */
export { isTarget } from "./fileSize.mjs";

/**
 * 글 안의 한국어 정규식 수. 정규식 글자(/…/flags)와 new RegExp("…")·RegExp(`…`)를 센다.
 * 주석 안의 /…/ 꼴 글은 세지 않으려고 줄 주석과 블록 주석을 먼저 지운다.
 */
export const countKoreanRegex = (text) => {
  const source = stripComments(text);
  let count = 0;
  const literal = /(^|[=(,:!&|?;{}\[\s+\-*%<>~^])\/((?:\\.|\[(?:\\.|[^\]\n\\])*\]|[^/\n\\[])+)\/([dgimsuyv]*)/gm;
  for (let match = literal.exec(source); match; match = literal.exec(source)) {
    if (HANGUL.test(match[2])) count += 1;
  }
  const built = /\bRegExp\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g;
  for (let match = built.exec(source); match; match = built.exec(source)) {
    if (HANGUL.test(match[2])) count += 1;
  }
  return count;
};

/**
 * 낱말 목록과 끝말 비교(6단계). 정규식을 줄이면 같은 판정이 ["옮겨", "바꿔"] 목록이나 .endsWith("줘")로 옮겨 가기 쉽다.
 * 그래서 Alter 코드(backend/src/alter·services/alter*)에서 둘을 같이 센다.
 *   - 낱말 목록: 문자열만 든 배열 글자([…], 둘 이상)의 한글 항목 하나하나
 *   - 끝말 비교: .endsWith·.startsWith·.includes에 한글 문자열을 바로 넘긴 부름 하나하나
 * 화면 글(frontend)의 요일·라벨 목록은 판정이 아니므로 세지 않는다.
 */
export const isWordTarget = (file) =>
  /^backend\/src\/(alter\/|services\/alter)/.test(String(file || "")) && !/(^|\/)eval\//.test(String(file || ""));

const stripComments = (text) =>
  String(text || "")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:\\"'`])\/\/[^\n]*/g, "$1");

const STRING = ["\"(?:\\\\.|[^\"\\\\\\n])*\"", "'(?:\\\\.|[^'\\\\\\n])*'", "`(?:\\\\.|[^`\\\\$])*`"].join("|");
const WORD_LIST = new RegExp(String.raw`\[\s*((?:${STRING})\s*(?:,\s*(?:${STRING})\s*)+,?)\s*\]`, "g");
const ONE_STRING = new RegExp(STRING, "g");
const ENDING_CALL = /\.(?:endsWith|startsWith|includes)\(\s*(["'`])((?:\\.|(?!\1)[^\\\n])*)\1\s*[,)]/g;

/** 글 안의 한글 낱말 목록 항목 수와 한글 끝말 비교 수를 더한 값. */
export const countKoreanWords = (text) => {
  const source = stripComments(text);
  let count = 0;
  for (let match = WORD_LIST.exec(source); match; match = WORD_LIST.exec(source)) {
    for (const item of match[1].match(ONE_STRING) || []) if (HANGUL.test(item)) count += 1;
  }
  for (let match = ENDING_CALL.exec(source); match; match = ENDING_CALL.exec(source)) {
    if (HANGUL.test(match[2])) count += 1;
  }
  return count;
};

const MIN_REASON = 20;
/** 말 판정 규칙이 있어야 할 곳(#870). 여기로 옮기는 것은 되고, 바깥에서 줄어든 만큼만 늘 수 있다. */
export const RULE_HOMES = ["backend/src/alter/routing/rules/"];
const homeOf = (file) => RULE_HOMES.find((home) => file.startsWith(home)) || "";
const HINT =
  "사용자 말의 뜻을 가르는 규칙이면 routing/rules/로 옮기고 routeTurn으로 내보내세요(바깥에서 줄어든 만큼만 늘 수 있습니다). " +
  "새 판정이면 정규식·낱말 목록·끝말 비교 대신 라우팅 골든 케이스(#862)를 더하고 모델 판정(routing/modelRouter.js)에 맡기세요. " +
  "날짜·학기·교시·이름 같은 값 정규화나 모델 출력 검사라면 .github/korean-regex-exceptions.json(낱말 목록·끝말 비교는 korean-words-exceptions.json)에 까닭을 적고 사람 리뷰를 받으세요.";

const sum = (values) => values.reduce((total, value) => total + value, 0);

/** 파일 수를 { outside: 파일 → 수, home: 집 → 수 }로 나눈다. */
export const splitCounts = (counts) => {
  const outside = {};
  const home = {};
  for (const [file, count] of Object.entries(counts)) {
    if (!count) continue;
    const at = homeOf(file);
    if (at) home[at] = (home[at] || 0) + count;
    else outside[file] = count;
  }
  return { outside, home };
};

/**
 * @param {Record<string, number>} counts 대상 파일 → 지금 한국어 정규식 수(0이면 빼도 된다)
 * @param {{ files: Record<string, number>, home?: Record<string, number> }} baseline
 * @param {{ files: Record<string, { max: number, reason: string }> }} exceptions
 * @param {{ targetCountOf?: (file: string) => number | null, sourceCountOf?: (file: string) => number | null, ratchetOnTarget?: boolean, label?: string }} [sides]
 *   label: 메시지에 쓸 이름(정규식·낱말 목록과 끝말 비교가 같은 검사를 쓴다).
 *   ratchetOnTarget: 작업 PR이면 대상 브랜치의 수가 상한이다(줄어든 파일은 다시 늘 수 없다).
 *   반영 PR(→ v20·test)은 큰 파일 검사와 같이, 대상 브랜치에 이미 있던 수이거나 PR 쪽(작업 브랜치)에서는 상한 안이면
 *   이 PR 탓이 아니므로 넘어간다(반영 브랜치에만 있는 다른 사람 변경, 예: chartGeometry.ts).
 */
export const checkKoreanRegex = (
  counts,
  baseline,
  exceptions,
  { targetCountOf = () => null, sourceCountOf = () => null, ratchetOnTarget = false, label = "한국어 정규식 수가" } = {}
) => {
  const notThisPr = (now, limit, onTarget, onSource) =>
    !ratchetOnTarget && ((Number.isInteger(onTarget) && now <= onTarget) || (Number.isInteger(onSource) && onSource <= limit));
  const errors = [];
  const shrunk = [];
  const base = baseline?.files || {};
  const baseHome = baseline?.home || {};
  const allowed = exceptions?.files || {};
  const { outside, home } = splitCounts(counts);
  let freed = 0;
  for (const [file, max] of Object.entries(base)) freed += Math.max(0, max - (outside[file] || 0));
  for (const [file, count] of Object.entries(outside)) {
    const known = Object.prototype.hasOwnProperty.call(base, file);
    let limit = known ? base[file] : 0;
    if (ratchetOnTarget && known) {
      const onTarget = targetCountOf(file);
      if (Number.isInteger(onTarget)) limit = Math.min(limit, onTarget);
    }
    const exception = allowed[file];
    if (exception) {
      if (String(exception.reason || "").trim().length < MIN_REASON) {
        errors.push(`${file}: 예외에 근거가 없습니다(${MIN_REASON}자 이상).`);
        continue;
      }
      if (Number.isInteger(exception.max)) limit = Math.max(limit, exception.max);
    }
    if (count > limit && notThisPr(count, limit, targetCountOf(file), sourceCountOf(file))) continue;
    if (count > limit) {
      errors.push(`${file}: ${label} ${limit}개에서 ${count}개로 늘었습니다. ${HINT}`);
    } else if (known && count < base[file]) shrunk.push(`${file}: ${base[file]} → ${count}`);
  }
  // 집(routing/rules/)은 바깥 파일에서 줄어든 만큼까지 늘 수 있다. 옮기기는 되고 새로 더하기는 안 된다.
  const homeBase = sum(Object.values(baseHome));
  const homeNow = sum(Object.values(home));
  const homeFiles = Object.keys(counts).filter((file) => homeOf(file));
  const homeSide = (countOf) => {
    const values = homeFiles.map((file) => countOf(file));
    return values.every((value) => Number.isInteger(value) || value === null) && values.some(Number.isInteger)
      ? sum(values.map((value) => value || 0))
      : null;
  };
  if (homeNow > homeBase + freed && !notThisPr(homeNow, homeBase + freed, homeSide(targetCountOf), homeSide(sourceCountOf))) {
    errors.push(
      `${RULE_HOMES.join(", ")}: ${label} ${homeBase}개(+ 바깥에서 줄어든 ${freed}개)에서 ${homeNow}개로 늘었습니다. ` +
        "말 판정 규칙을 새로 더하지 말고 라우팅 골든 케이스(#862)와 모델 판정에 맡기세요."
    );
  }
  const gone = Object.keys(base).filter((file) => !outside[file]);
  return { errors, shrunk, gone };
};

/**
 * 기준선을 낮추기만 한다. 새로 생긴 바깥 파일은 올리지 않는다. 없어지거나 0이 된 파일은 뺀다.
 * 집은 바깥에서 줄어든 만큼 옮겨 온 것을 받아들인다(전체 수는 늘지 않는다).
 */
export const lowerKoreanRegexBaseline = (counts, baseline) => {
  const { outside, home } = splitCounts(counts);
  const files = {};
  let freed = 0;
  for (const [file, max] of Object.entries(baseline?.files || {})) {
    freed += Math.max(0, max - (outside[file] || 0));
    if (!outside[file]) continue;
    files[file] = Math.min(max, outside[file]);
  }
  const baseHome = baseline?.home || {};
  const nextHome = {};
  let room = freed;
  for (const at of RULE_HOMES) {
    const was = baseHome[at] || 0;
    const now = home[at] || 0;
    const grow = Math.min(Math.max(0, now - was), room);
    room -= grow;
    nextHome[at] = Math.min(now, was + grow);
  }
  return { ...baseline, files, home: nextHome };
};
