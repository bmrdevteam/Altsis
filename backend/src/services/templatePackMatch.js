/**
 * 꾸러미 맞추기(#2808)의 대상 쪽: 받는 학교가 쓰는 이름(학기·학년·교과)을 읽고, 고른 짝을 검사해 바꿔 쓴 본문을 만든다.
 * 본문에서 이름을 찾고 바꿔 쓰는 일은 변환기(templateConverter/packMatch.js)가 한다. 이 파일은 아무것도 쓰지 않는다.
 *
 * 맞출 이름이 없는 꾸러미는 학교의 이름을 읽지도 않고 받은 본문을 그대로 돌려준다 — 전과 같은 길이다.
 */
import { FIELD_INVALID } from "../messages/index.js";
import { Registration, Season } from "../models/index.js";
import { MATCH_KINDS, matchPack, packNames } from "./templateConverter/packMatch.js";

/** 한 종류에서 고를 수 있는 짝의 수(꾸러미에 그보다 많은 이름이 있으면 앞의 것만 보여 준다). */
const MATCH_MAX = 200;

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
/** 이름으로 쓸 수 있는 글자. 경로 구분자(`//`)가 든 이름은 출력 양식 경로를 깨므로 고를 수 없다. */
const usable = (list) => [...new Set(list.filter((one) => typeof one === "string" && one !== "" && !one.includes("//")))];

/**
 * 받는 학교가 쓰는 이름들.
 *  - 학기: 그 학교의 학기 이름(Season.term)
 *  - 학년: 그 학교 기록 양식의 「학년」 칸 선택지와, 등록에 적힌 학년(Registration.grade)
 *  - 교과: 그 학교 학기들의 교과목 표에 든 이름(Season.subjects.data)
 * @param {string} academyId
 * @param {{ _id: unknown, formArchive?: object[] }} school
 * @returns {Promise<{ term: string[], grade: string[], subject: string[] }>}
 */
const schoolNames = async (academyId, school) => {
  const [seasons, grades] = await Promise.all([
    Season(academyId).find({ school: school._id }).select("term subjects").sort({ _id: 1 }).lean(),
    Registration(academyId).distinct("grade", { school: school._id }),
  ]);
  // 기록 양식의 학년 선택지는 꾸러미에서 찾을 때와 같은 규칙(변환기)으로 읽는다.
  const recordGrades = packNames({ formArchive: school.formArchive || [] }).grade;
  return {
    term: usable(seasons.map((season) => season.term)),
    grade: usable([...recordGrades, ...grades.filter((grade) => typeof grade === "string").sort()]),
    subject: usable(seasons.flatMap((season) => (season.subjects?.data || []).flat())),
  };
};

/**
 * 고른 짝(req.body.match)을 종류마다의 Map으로. 모양이 틀리면 null.
 * 꾸러미에 없는 이름, 받는 학교에 없는 이름은 받지 않는다. 빈 글자는 「그대로 둔다」다.
 */
const choiceOf = (asked, names, options) => {
  if (asked === undefined || asked === null) return {};
  if (!isRecord(asked) || Object.keys(asked).some((kind) => !MATCH_KINDS.includes(kind))) return null;
  const choice = {};
  for (const kind of Object.keys(asked)) {
    if (!isRecord(asked[kind])) return null;
    const pairs = Object.entries(asked[kind]);
    if (pairs.some(([from, to]) => !names[kind].includes(from) || typeof to !== "string" || (to !== "" && !options[kind].includes(to)))) return null;
    choice[kind] = new Map(pairs);
  }
  return choice;
};

/**
 * 맞추기를 건 본문과, 미리 보기에 실을 맞추기 표.
 * @param {object} input
 * @param {string} input.academyId
 * @param {object} input.school 받는 학교(formArchive 포함)
 * @param {object} input.payload 꾸러미 본문. 고치지 않는다
 * @param {unknown} [input.asked] req.body.match: { term?: { "꾸러미의 이름": "이 학교의 이름" }, grade?, subject? }
 * @returns {Promise<{ payload?: object, match?: { kind: string, names: { from: string, to: string }[], options: string[] }[], error?: object }>}
 *   match는 맞출 이름이 있을 때만 있다. to는 고른 이름, 고르지 않았으면 같은 이름이 이 학교에 있을 때 그 이름, 없으면 ""(그대로 둔다)
 */
export const matchForSchool = async ({ academyId, school, payload, asked }) => {
  const found = packNames(payload);
  const names = Object.fromEntries(MATCH_KINDS.map((kind) => [kind, found[kind].slice(0, MATCH_MAX)]));
  const kinds = MATCH_KINDS.filter((kind) => names[kind].length > 0);
  const refuse = { error: { status: 400, body: { message: FIELD_INVALID("match") } } };
  if (kinds.length === 0) {
    // 맞출 것이 없는 꾸러미: 빈 짝만 받고, 본문은 그대로다.
    return choiceOf(asked, names, names) ? { payload } : refuse;
  }
  const options = await schoolNames(academyId, school);
  const choice = choiceOf(asked, names, options);
  if (!choice) return refuse;
  const match = kinds.map((kind) => ({
    kind,
    names: names[kind].map((from) => ({ from, to: choice[kind]?.get(from) ?? (options[kind].includes(from) ? from : "") })),
    options: options[kind],
  }));
  return { payload: matchPack(payload, choice), match };
};
