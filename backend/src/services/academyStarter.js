/**
 * 새 학원의 시작 꾸러미(#2798): 소유자가 학원을 추가하며 고른 「전체」 꾸러미를, 방금 만든 학원의 첫 학교·학기에 적용한다.
 * 학원 관리자가 학원 안에서 학교를 추가할 때(#2808)도 같은 두 단계를 쓴다 — 고를 수 있는 꾸러미(아카데미·전체)와
 * 학교를 누가 만드는지(학교 추가 API가 만든 학교를 넘긴다)만 다르다.
 *
 * 두 단계로 나눈다.
 *  - checkStarter: 학원을 만들기 **전에** 입력과 꾸러미를 본다. 틀리면 아무것도 만들지 않고 거절한다.
 *  - runStarter: 학원과 관리자가 만들어진 **뒤에** 첫 학교·학기를 만들고 꾸러미를 적용한다.
 *    여기서의 실패는 학원 만들기를 되돌리지 않는다 — 던지지 않고 어디서 멈췄는지를 결과로 돌려준다.
 *    남은 것은 그 학원의 관리자가 양식 관리의 「템플릿」 → 꾸러미에서 같은 꾸러미를 다시 적용해 넣는다(이미 들어간 것은 건너뛴다).
 *
 * 쓰는 일은 꾸러미 적용(services/templatePack.js) 그대로다: 덧붙이기뿐이고 이미 있는 것을 덮어쓰지 않는다.
 * 양식의 작성자는 소유자가 아니라 새 학원의 관리자다(소유자는 그 학원의 사람이 아니다).
 */
import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { FIELD_INVALID, FIELD_REQUIRED, __NOT_FOUND } from "../messages/index.js";
import { School, Season } from "../models/index.js";
import { PACK, TEMPLATE_FORMAT_VERSION } from "../constants/templates.js";
import { validate } from "../utils/validate.js";
import { schoolAiSwitch } from "./schoolAi.js";
import { refusalOfConverterError } from "./boardActivityTransfer.js";
import { importFromTransfer } from "./templateConverter/index.js";
import { applyPack } from "./templatePack.js";
import { partsOf } from "./templatePackPlan.js";
import { findGlobalPack } from "./templates.js";

/** 학년도·학기 이름의 길이 상한. */
const SEASON_NAME_MAX = 40;

const refuse = (status, message) => ({ error: { status, body: { message } } });
const seasonName = (value) => (typeof value === "string" && value.trim().length > 0 && value.trim().length <= SEASON_NAME_MAX ? value.trim() : null);

/**
 * 학원을 만들기 전에 시작 꾸러미 입력을 본다. 아무것도 쓰지 않는다.
 * @param {object} [asked] req.body.starter. 없으면 빈 학원이다
 * @param {string} asked.template 「전체」 꾸러미의 _id
 * @param {string[]} [asked.parts] 적용할 갈래. 없으면 전부
 * @param {{ schoolId: string, schoolName: string }} asked.school 첫 학교
 * @param {{ year: string, term: string }} asked.season 첫 학기
 * @param {object} [options]
 * @param {(templateId: string) => Promise<object|null>} [options.findPack] 고를 수 있는 꾸러미를 찾는 길. 기본은 「전체」 꾸러미(소유자의 학원 추가)
 * @param {{ schoolId: string, schoolName: string }} [options.school] 학교를 부르는 쪽이 만들 때(학교 추가)의 그 학교. 주면 asked.school은 읽지 않는다
 * @returns {Promise<{ starter?: object, error?: { status: number, body: object } }>} 입력이 없으면 둘 다 없다
 */
export const checkStarter = async (asked, { findPack = findGlobalPack, school: given } = {}) => {
  if (asked === undefined || asked === null) return {};
  if (typeof asked !== "object" || Array.isArray(asked)) return refuse(400, FIELD_INVALID("starter"));
  if (!asked.template) return refuse(400, FIELD_REQUIRED("template"));

  const school = given ? { schoolId: given.schoolId, schoolName: given.schoolName } : {};
  for (const field of given ? [] : ["schoolId", "schoolName"]) {
    const value = asked.school?.[field];
    if (!value) return refuse(400, FIELD_REQUIRED(field));
    if (typeof value !== "string" || !validate(field, value)) return refuse(400, FIELD_INVALID(field));
    school[field] = value;
  }
  const season = {};
  for (const field of ["year", "term"]) {
    if (!asked.season?.[field]) return refuse(400, FIELD_REQUIRED(field));
    season[field] = seasonName(asked.season[field]);
    if (!season[field]) return refuse(400, FIELD_INVALID(field));
  }
  const parts = partsOf(asked.parts);
  if (!parts) return refuse(400, FIELD_INVALID("parts"));

  const template = typeof asked.template === "string" && mongoose.isValidObjectId(asked.template) ? await findPack(asked.template) : null;
  if (!template) return refuse(404, __NOT_FOUND("template"));
  if (!(template.version <= TEMPLATE_FORMAT_VERSION)) return refuse(400, FIELD_INVALID("version"));
  // 본문이 틀린 꾸러미는 학원을 만들기 전에 거절한다(적용도 쓰기 전에 같은 검사를 한다).
  try {
    importFromTransfer(PACK, template.payload, { schoolId: school.schoolId });
  } catch (err) {
    const refusal = refusalOfConverterError(err);
    if (!refusal) throw err;
    return { error: { status: refusal.status, body: refusal.body } };
  }
  return { starter: { template, parts, school, season } };
};

/**
 * 첫 학교·학기를 만들고 꾸러미를 적용한다. 던지지 않는다.
 * @param {object} input
 * @param {string} input.academyId 방금 만든 학원, 또는 학교를 추가하는 학원
 * @param {{ _id: unknown, userId: string, userName: string }} input.admin 그 학원의 관리자. 양식의 작성자가 된다
 * @param {object} input.starter checkStarter의 결과
 * @param {{ _id: unknown, schoolId: string, schoolName: string }} [input.school] 부르는 쪽이 이미 만든 학교(학교 추가). 없으면 여기서 만든다
 * @returns {Promise<{ template: object, school: object|null, season: object|null, result?: object, stoppedAt?: "school"|"season"|"apply" }>}
 *   result는 꾸러미 적용의 결과(항목마다의 상태, complete, failed). stoppedAt은 결과 없이 멈춘 단계다
 */
export const runStarter = async ({ academyId, admin, starter, school: made }) => {
  const { template, parts } = starter;
  const report = { template: { _id: String(template._id), title: template.title }, school: null, season: null };
  let step = "school";
  try {
    const school = made || (await School(academyId).create({ ...starter.school, ...schoolAiSwitch(false) }));
    report.school = { _id: String(school._id), schoolId: school.schoolId, schoolName: school.schoolName };
    step = "season";
    const season = await Season(academyId).create({ school: school._id, schoolId: school.schoolId, schoolName: school.schoolName, ...starter.season });
    report.season = { _id: String(season._id), year: season.year, term: season.term };
    step = "apply";
    const actor = { _id: admin._id, userId: admin.userId, userName: admin.userName, academyId, auth: "admin" };
    const applied = await applyPack(actor, template, { school: report.school._id, season: report.season._id, parts });
    if (applied.body?.result) report.result = applied.body.result;
    else {
      logger.error(`[academyStarter] apply refused (academy: ${academyId}, template: ${template._id}): ${applied.status} ${applied.body?.message}`);
      report.stoppedAt = step;
    }
  } catch (err) {
    logger.error(`[academyStarter] failed at ${step} (academy: ${academyId}, template: ${template._id}): ${err.message}`);
    report.stoppedAt = step;
  }
  return report;
};
