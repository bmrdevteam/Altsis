/**
 * 학교의 AI가 켜져 있는지. AI를 켜고 끄는 단위는 학교 하나다(School.aiEnabled). 판정은 이 파일 한 곳에서만 한다.
 *
 * 2026-12-28까지는 학기마다 스위치(Season.aiSettings.enabled)가 따로 있었고, 학교 스위치는 처음부터 켜져 있었다.
 * 그래서 학기 스위치만 없애면 AI를 쓰지 않던 학교도 켜진다. 학교 단위로 정했다는 표시(School.aiBySchool)가 없는 학교는
 * 예전 학기 값에서 켜짐을 읽고, 학교 화면에서 스위치를 누르거나 옮기기(scripts/moveSeasonAiToSchool.js)를 돌리면
 * 그 뒤로는 학교 값만 본다. 저장된 자료를 고치지 않아도 되므로 배포만으로는 어느 학교의 설정도 바뀌지 않는다.
 */
import _ from "lodash";
import { School, Season } from "../models/index.js";

const SEASON_FIELDS = "school isActivated period.start createdAt aiSettings.enabled";

/** 나중 학기가 앞. 시작일이 같거나 없으면 나중에 만든 것. */
const newestFirst = (a, b) =>
  String(b.period?.start || "").localeCompare(String(a.period?.start || "")) ||
  new Date(b.createdAt || 0) - new Date(a.createdAt || 0);

/**
 * 표시가 없는 학교의 켜짐: 활성 학기 가운데 하나라도 켜져 있으면 켜짐. 활성 학기가 없으면 가장 최근 학기를 따른다.
 * 지난 학기에만 켜 두고 이번 학기에 끈 학교는 꺼진 것이다. 학기가 없으면 꺼진 것이다.
 */
export const aiOnFromSeasons = (seasons = []) => {
  const active = seasons.filter((season) => season.isActivated === true);
  const pool = active.length ? active : [...seasons].sort(newestFirst).slice(0, 1);
  return pool.some((season) => season.aiSettings?.enabled === true);
};

const listSeasons = (academyId, schoolIds) =>
  Season(academyId).find({ school: { $in: schoolIds } }).select(SEASON_FIELDS).lean();

const followsSeasons = (school) => school.aiEnabled !== false && school.aiBySchool !== true;

/**
 * 학교 여럿의 켜짐을 한 번에 읽는다. 학기는 표시가 없는 학교 것만 읽는다.
 * @param {string} academyId
 * @param {object[]} schools aiEnabled·aiBySchool을 읽은 학교 문서
 * @param {{ listSeasons?: (academyId: string, schoolIds: unknown[]) => Promise<object[]> }} [deps]
 * @returns {Promise<Map<string, boolean>>} 학교 _id → 켜짐
 */
export const schoolsAiOn = async (academyId, schools, deps = {}) => {
  const waiting = schools.filter(followsSeasons);
  const seasons = waiting.length ? await (deps.listSeasons || listSeasons)(academyId, waiting.map((school) => school._id)) : [];
  const seasonsOf = _.groupBy(seasons, (season) => String(season.school));
  return new Map(
    schools.map((school) => [
      String(school._id),
      school.aiEnabled !== false && (school.aiBySchool === true || aiOnFromSeasons(seasonsOf[String(school._id)])),
    ])
  );
};

/** 학교 하나의 켜짐. 학교를 모르면 꺼진 것이다. */
export const isSchoolAiOn = async (academyId, school, deps = {}) =>
  school?._id ? (await schoolsAiOn(academyId, [school], deps)).get(String(school._id)) : false;

/** 학교 스위치를 저장할 때 함께 쓰는 값. 한 번 누르면 그 뒤로는 학기 값을 보지 않는다. */
export const schoolAiSwitch = (enabled) => ({ aiEnabled: enabled === true, aiBySchool: true });

/** 새로 만드는 학교의 AI: 학교 AI 탭에서 켤 때까지 학교도, 학생의 활동 챗봇도 쓰지 않는다. */
export const newSchoolAi = () => ({ ...schoolAiSwitch(false), aiConfig: { permission: { formChat: false } } });

/**
 * 학기를 켜고 끄거나 지우기 직전에 부른다. 켜져 있던 학교는 켜짐을 학교 값으로 굳혀, 학기만 바꿨는데 AI가 저절로 꺼지지 않게 한다.
 * 꺼진 학교는 적지 않는다: 같은 DB를 쓰는 옛 서버에서 학기 스위치로 켤 수 없게 된다(scripts/moveSeasonAiToSchool.js).
 * @param {string} academyId
 * @param {unknown} schoolId
 * @param {{ listSeasons?: Function, readSchool?: Function, writeSchool?: Function }} [deps]
 */
export const keepSchoolAiOn = async (academyId, schoolId, deps = {}) => {
  const undecided = { _id: schoolId, aiBySchool: { $ne: true } };
  const read = deps.readSchool || (() => School(academyId).findOne(undecided).select("aiEnabled aiBySchool").lean());
  const write = deps.writeSchool || ((value) => School(academyId).updateOne(undecided, { $set: value }));
  const school = await read();
  if (school && followsSeasons(school) && (await isSchoolAiOn(academyId, school, deps))) await write(schoolAiSwitch(true));
};

/** 응답에 싣는 학교. 화면이 학기 값을 몰라도 되게 aiEnabled를 실제 켜짐으로 바꾼다. */
export const withSchoolAi = async (academyId, school, deps = {}) => {
  const plain = school?.toObject ? school.toObject() : { ...school };
  return { ...plain, aiEnabled: await isSchoolAiOn(academyId, plain, deps) };
};
