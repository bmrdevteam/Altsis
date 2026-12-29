/**
 * 학교가 부르는 이름 → 제품 안내가 부르는 이름.
 *
 * 제품 안내는 모든 학교에 같은 말("평가", "수업")로 쓰여 있고, 학교는 자기 이름("수행평가", "세특", "2학년 과학")으로
 * 묻는다. 학교 이름이 안내 어디에도 없으니 검색은 그 말을 "안내가 다루지 않는 기능"으로 보고 맞는 안내를
 * 지나가는 언급으로만 쳤다(2026-12-12 측정: "2학년 과학 수행평가 점수 한꺼번에" → 평가 일괄 입력 안내를 못 씀).
 * 학기 설정에 학교 이름이 다 있다: 평가 양식 항목 이름은 평가 기능이고, 교과·과목 이름은 기능이 아니라 자료다.
 */
import { givesNotes } from "../../routing/rules/givenNotes.js";
import { isGradeWord } from "../../routing/rules/gradeWord.js";
import { quoteWith } from "../../core/particle.js";
import { withoutQuotedExcept } from "../../core/quotedName.js";
import { searchWords } from "../../core/searchTerms.js";

const words = (text) => searchWords(text).map((word) => word.full);

const textsOf = (value) => (Array.isArray(value) ? value.flat(2) : [value]).map((v) => String(v || "").trim()).filter(Boolean);

/**
 * @param {object} [season] 학기 문서(formEvaluation·subjects·classrooms)
 * @returns {{ evaluation: string[], data: string[] }} 평가 항목 이름, 자료 이름(교과·과목)
 */
export const schoolVocabulary = (season) => {
  const evaluation = textsOf((season?.formEvaluation || []).map((item) => item?.label));
  // 강의실 이름("과학실")은 빼 둔다: "과학실 예약"처럼 그 이름이 묻는 기능의 일부일 수 있다.
  const data = textsOf(season?.subjects?.data || []);
  return { evaluation: [...new Set(evaluation)], data: [...new Set(data)] };
};

const ABBREVIATIONS = [[/세특/g, /세부\s*능력/]];

/** 이 이름을 띄어쓰기와 상관없이 찾는 꼴("세부 능력 및 특기 사항" = "세부능력및특기사항"). */
const namePattern = (name) => {
  const chars = [...String(name || "").replace(/\s+/g, "")].map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return chars.length >= 2 ? new RegExp(chars.join("\\s*"), "g") : null;
};

/**
 * 안내 검색에 쓸 말. 학교의 평가 항목 이름은 안내의 기능 이름 "평가"로 바꾼다. 이름을 그대로 두면 그 안의 흔한
 * 낱말("세부", "사항")이 엉뚱한 안내(설정의 세부 조정)를 고른다.
 * @returns {{ query: string, known: Set<string> }} known: 학교 자료 이름에서 나온 낱말(안내에 없어도 묻는 기능이 아님)
 */
export const guideQueryForSchool = (query, season) => {
  let text = String(query || "");
  const vocab = schoolVocabulary(season);
  // 학년은 학기 설정에 없어도 늘 학교 자료다.
  const known = new Set(words(text).filter(isGradeWord));
  // 긴 이름부터 바꾼다("수행평가 점수" 같은 항목이 "수행평가"보다 먼저).
  for (const name of [...vocab.evaluation].sort((a, b) => b.length - a.length)) {
    const re = namePattern(name);
    if (re && re.test(text)) text = text.replace(re, "평가");
  }
  // 학교에서 흔히 줄여 부르는 평가 항목 이름. 그 학교 평가 양식에 그 항목이 있을 때만 평가로 본다.
  for (const [short, full] of ABBREVIATIONS) {
    if (short.test(text) && vocab.evaluation.some((name) => full.test(name))) text = text.replace(short, "평가");
  }
  text = text.replace(/평가(\s*평가)+/g, "평가");
  for (const name of vocab.data) {
    const re = namePattern(name);
    if (!re || !re.test(text)) continue;
    for (const word of words(name)) known.add(word);
  }
  return { query: text, known };
};

/**
 * 안내에 없는 낱말 가운데 학교 이름에서 나온 것은 빼 둔다. 그 말은 묻는 기능이 아니라 학교 자료라
 * 맞는 안내를 "다룬 곳 없음"으로 만들면 안 된다.
 * @param {Map<string, number>} weights termWeights 결과(actions·missing 속성)
 */
export const withoutSchoolWords = (weights, known) => {
  if (!weights?.missing?.length || !known?.size) return weights;
  const out = new Map(weights);
  Object.defineProperty(out, "actions", { value: weights.actions || new Set() });
  Object.defineProperty(out, "missing", { value: weights.missing.filter((term) => !known.has(term)) });
  return out;
};

/**
 * 말에 들어 있는 이 학교 평가 항목 이름(짧게 부른 "세특"은 그 항목의 이름으로). 세 글자보다 짧은 항목 이름("점수")은
 * 흔한 말과 겹쳐 세지 않는다.
 * @returns {string[]}
 */
export const evaluationNamesIn = (message, season) => {
  const names = schoolVocabulary(season).evaluation;
  // 따옴표 이름 안의 항목 이름은 그 이름의 일부다(「수행평가 결과 통지표」 양식을 물었는데 수업 평가 현황을 덧붙였다, #1159). 항목 이름만 따옴표에 넣었으면 센다.
  const text = withoutQuotedExcept(message, names);
  const found = names.filter((name) => {
    const re = name.replace(/\s+/g, "").length >= 3 ? namePattern(name) : null;
    return Boolean(re && re.test(text));
  });
  for (const [short, full] of ABBREVIATIONS) {
    if (!new RegExp(short.source).test(text)) continue;
    for (const name of names) if (full.test(name) && !found.includes(name)) found.push(name);
  }
  return found;
};

// 관찰 메모를 줘도 입력 현황을 읽고 그 표로 답을 끝냈다(#2830 실무 측정: 세특 글이 한 줄도 없음).
const MATERIAL_GIVEN =
  "평가 글에 쓸 재료를 사용자가 이번 말에 적어 주었습니다. 그 재료로 부탁한 글을 답에 바로 쓰세요(이름이 여럿이면 한 사람씩, 이름이 없으면 이름 없이 한 편). 어느 수업·학생인지나 입력 현황을 먼저 찾거나 묻지 말고, 묻지 않은 저장 가능 여부도 말하지 마세요.";

/**
 * "2학년 과학 수행평가 채점"처럼 학교 평가 항목 이름으로 물으면 그 말이 수업 평가(수업마다 교사가 쓰는 점수·글)를
 * 가리킨다는 사실을 턴 앞에 둔다. 저가 모델은 "채점"을 보고 보드 평가 활동만 찾아 "채점할 답이 없다"고 끝냈다.
 * 수업 평가 항목 「수행평가」는 46명 중 13명만 입력된 상태였다(2026-12-12 햇살중 실측).
 */
export const evaluationTermNote = (message, season) => {
  const names = evaluationNamesIn(message, season).slice(0, 3);
  if (!names.length) return "";
  if (givesNotes(message)) return MATERIAL_GIVEN;
  const list = names.map((name) => `「${name}」`).join("·");
  return [
    `이 학교 수업 평가 항목 이름이 말에 있습니다: ${list}.`,
    "수업 평가는 선생님이 수업마다 학생별로 쓰는 점수·글이고, 입력 현황은 get_course_evaluations, 글 초안은 use_skill evaluation-draft(저장은 그 수업 평가 화면)입니다.",
    "학생이 낸 답을 채점하는 보드 평가 활동(grade_responses)과 다릅니다. 사용자가 보드 활동 이름을 말하지 않았으면 수업 평가 현황부터 보고, 답에 입력된 수와 빈 학생 수를 씁니다.",
    "수업 평가에는 학생이 낸 답이 없습니다. 학생 답을 보여 달라고 했으면 grade_responses(grades 없이)로 보드 평가 활동을 확인하고, 자료가 어디 있다고 말할 때는 도구 결과에 나온 곳만 씁니다.",
  ].join(" ");
};

/** 학교 평가 항목 이름으로 물은 턴은 답하기 전에 수업 평가 현황을 읽어야 한다(실행 고리의 mustRead). */
export const evaluationTermReads = (message, season) => {
  const names = evaluationNamesIn(message, season).slice(0, 3);
  if (!names.length || givesNotes(message)) return []; // 쓸 재료를 받은 턴의 바탕은 그 재료다
  const head = names.slice(0, -1).map((name) => `「${name}」·`).join("");
  const last = quoteWith(names[names.length - 1], "이/가");
  return [{ tool: "get_course_evaluations", why: `말에 수업 평가 항목 ${head}${last} 있어 입력 현황을 봐야 합니다` }];
};
