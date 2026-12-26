/**
 * 차시 묶음(「2차시 프로젝트 수업안」) 문서에 어느 차시의 계획이 들어 있는지 센다. No domain imports.
 * 제목이나 표의 줄이 「1차시」로 시작하면 그 차시의 계획이 있는 것으로 본다. 다른 차시 줄 안에서 이름만 말한 것
 * (「2차시 (1차시: 아이디어 스케치)」)은 세지 않는다(#2895).
 */
const LESSON = "차시";
const LEAD_RE = /^(?:#{1,6}\s+|\|)[\s*_]*(?:\p{L}\s?)?(\d{1,2})(?:\s*[~∼–-]\s*(\d{1,2}))?\s*/u;

/** @returns {Set<number>} */
export const lessonsIn = (content) => {
  const found = new Set();
  for (const line of String(content || "").split("\n")) {
    const lead = LEAD_RE.exec(line.trim());
    if (!lead || !line.trim().slice(lead[0].length).startsWith(LESSON)) continue;
    const from = Number(lead[1]);
    for (let n = from; n <= Number(lead[2] || from) && n < from + 40; n += 1) found.add(n);
  }
  return found;
};

/** 짧은 묶음은 차시마다 제 절이 있어야 한다. 이보다 길면 표의 줄 하나로 차시를 적기도 한다. */
const OWN_SECTION_MAX = 3;
const NUMBER_END_RE = /(\d{1,2})(?:\s*[~∼–-]\s*(\d{1,2}))?\s*$/;

const depthOf = (line) => /^\s*(#+)\s/.exec(line)?.[1].length || 0;
/** 활동마다 시간이 적힌 곳이 이보다 적으면 앞 차시 요약이지 계획이 아니다(#2895: 「## 1차시 요약」 두 줄). */
const TIMED_LINES = 2;
const MINUTE = "분";
const NUMBER_RE = /\d\s*/g;
const hasMinutes = (line) => [...line.matchAll(NUMBER_RE)].some((m) => line.startsWith(MINUTE, m.index + m[0].length));
/** 제목 아래, 같은 깊이나 더 얕은 다음 제목 앞까지에 시간 적은 줄이 충분한가. */
const isPlanned = (lines, at) => {
  const next = lines.findIndex((line, i) => i > at && depthOf(line) > 0 && depthOf(line) <= depthOf(lines[at]));
  return lines.slice(at + 1, next < 0 ? undefined : next).filter(hasMinutes).length >= TIMED_LINES;
};

/** 제 절을 가진 차시: 「## 1차시: 스케치」「### 4-2. 2차시 수업 흐름」. 문서 제목(#)과 여러 차시를 함께 말한 제목은 세지 않는다. */
const sectionsIn = (content) => {
  const found = new Set();
  const lines = String(content || "").split("\n");
  for (const [at, line] of lines.entries()) {
    if (!line.trim().startsWith("##") || !isPlanned(lines, at)) continue;
    const named = line.split(LESSON).slice(0, -1).map((part) => NUMBER_END_RE.exec(part)).filter(Boolean);
    if (named.length !== 1) continue;
    const from = Number(named[0][1]);
    for (let n = from; n <= Number(named[0][2] || from) && n < from + 40; n += 1) found.add(n);
  }
  return found;
};

/**
 * 1차시부터 total차시까지 가운데 계획이 없는 차시. 2~3차시 묶음은 개요 표의 한 줄로는 계획으로 치지 않는다
 * (2026-12-26 재측정: 개요 표에 「1차시」 줄만 넣고 2차시 수업안만 씀).
 */
export const missingLessons = (content, total) => {
  const found = total <= OWN_SECTION_MAX ? sectionsIn(content) : lessonsIn(content);
  return Array.from({ length: total }, (_, i) => i + 1).filter((n) => !found.has(n));
};
