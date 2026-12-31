/**
 * 등급·단계처럼 짧은 값을 고르는 평가 항목의 값별 인원. 입력 수만 주면 「등급별로 몇 명이야?」에 셀 수 없다고 답하거나
 * 모델이 이름을 세다 틀린다. 점수(숫자) 항목은 courseEvaluations.js numberStats가 평균으로, 글 항목은 여기서 세지 않는다.
 */

import { evaluationText } from "../../../utils/evaluationText.js";

const MAX_LEVELS = 10;
const MAX_CHARS = 12;
const NAME_LIMIT = 15;
const COURSE_SHOWN = 6;

const levelOf = (raw) => {
  const value = evaluationText(raw);
  return typeof value === "string" ? value.trim() : "";
};

/**
 * 한 항목의 값별 학생. 값이 모두 짧고 가짓수가 적을 때만 센다: 짧은 글이 우연히 모인 항목을 등급으로 읽지 않게
 * 가짓수는 입력한 학생의 절반을 넘지 않아야 한다(두 명 이하는 등급인지 알 수 없어 세지 않는다).
 * @param {Array<{ name: string, value: unknown }>} given
 * @returns {Array<{ value: string, n: number, names: string[] }> | undefined}
 */
export const levelsOf = (given = []) => {
  const groups = new Map();
  let total = 0;
  for (const { name, value } of given) {
    const level = levelOf(value);
    if (!level) continue;
    if (level.length > MAX_CHARS || Number.isFinite(Number(level))) return undefined;
    total += 1;
    if (!groups.has(level)) groups.set(level, []);
    groups.get(level).push(String(name || "").trim());
  }
  if (total < 3 || groups.size > MAX_LEVELS || groups.size * 2 > total) return undefined;
  return [...groups].map(([value, names]) => ({ value, n: names.length, names })).sort((a, b) => a.value.localeCompare(b.value, "ko", { numeric: true }));
};

const levelText = (level, names) => {
  const shown = names ? level.names.filter(Boolean).slice(0, NAME_LIMIT) : [];
  const rest = shown.length && level.n > shown.length ? ` 외 ${level.n - shown.length}명` : "";
  return `${level.value} ${level.n}명${shown.length ? `(${shown.join(", ")}${rest})` : ""}`;
};

/** 요약에 붙일 값별 인원 한 줄. 이름은 수업이 하나로 정해졌을 때만 적는다. */
export const levelLine = (levels = [], { names = false } = {}) => {
  if (!levels.length) return "";
  const lines = levels.slice(0, COURSE_SHOWN).map((one) => `${one.classTitle} 「${one.label}」 ${[...one.levels.map((level) => levelText(level, names)), ...(one.left ? [`빈칸 ${one.left}명`] : [])].join(", ")}`);
  const more = levels.length > COURSE_SHOWN ? ` 외 ${levels.length - COURSE_SHOWN}개 항목` : "";
  return `. 값별 인원(센 수 그대로 쓰세요): ${lines.join(" / ")}${more}`;
};
