/**
 * 꾸러미(#2791): 지금 학교의 설정에서 꾸러미를 만들고, 다른 학교에 미리 보고 적용한다.
 * 본문을 옮겨 적는 일은 변환기(services/templateConverter)가, 무엇을 넣고 건너뛸지는 templatePackPlan.js가 정한다.
 * 이 파일은 권한을 보고, 대상 학교·학기를 읽고, 계획대로 쓴다.
 *
 * 쓰기는 「덧붙이기」뿐이다. 기록 양식 저장 API(PUT /schools/:_id/formArchive)는 목록 전체를 바꿔서
 * 읽고 쓰는 사이에 누가 더한 항목이 휴지통으로 갈 수 있으므로, 같은 이름이 없을 때만 끝에 더하는 갱신을 쓴다.
 * 이미 있는 항목·칸·양식은 어떤 경우에도 고치지 않는다.
 */
import mongoose from "mongoose";
import { logger } from "../log/logger.js";
import { FIELD_INVALID, FIELD_REQUIRED, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { sentence } from "../messages/sentences.js";
import { Form, School, Season } from "../models/index.js";
import { ADMIN_FORM_TYPES, EVALUATION_ITEM, PACK, RECORD_FORM } from "../constants/templates.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { receiveAdminForm } from "./adminFormTransfer.js";
import { localeOfUser } from "./creatorLocale.js";
import { getSeasonFormUsage, syncRegistrationFormEvaluation } from "./seasonFormValidation.js";
import { exportForTransfer, importFromTransfer } from "./templateConverter/index.js";
import { PACK_LIMITS } from "./templateConverter/pack.js";
import { matchForSchool } from "./templatePackMatch.js";
import { countTemplateUse } from "./templates.js";
import { SEASON_FORM_PARTS, SKIP_REASONS, packFormAltTitle, partsOf, planPackApply } from "./templatePackPlan.js";

const isId = (value) => typeof value === "string" && mongoose.isValidObjectId(value);
const refuse = (status, message) => ({ error: { status, body: { message } } });

/** 글자 목록(이름·번호). 없으면 빈 목록, 모양이 틀리면 null. */
const stringList = (value, max) => {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > max || value.some((one) => typeof one !== "string" || one === "")) return null;
  return [...new Set(value)];
};

/**
 * 학교와 (골랐으면) 학기를 읽고, 그 학교의 학교 관리자인지 본다.
 * 학기는 그 학교의 학기여야 한다 — 다른 학교의 학기에 쓰는 길을 막는다.
 * @returns {Promise<{ school?: object, season?: object|null, error?: { status: number, body: object } }>}
 */
const loadSchoolAndSeason = async (user, schoolId, seasonId) => {
  if (!schoolId) return refuse(400, FIELD_REQUIRED("school"));
  if (!isId(schoolId)) return refuse(404, __NOT_FOUND("school"));
  if (!isSchoolManager(user, schoolId)) return refuse(403, PERMISSION_DENIED);
  const school = await School(user.academyId).findById(schoolId).select("schoolId schoolName formArchive deletedFormArchive").lean();
  if (!school) return refuse(404, __NOT_FOUND("school"));
  if (!seasonId) return { school, season: null };
  const season = isId(seasonId) ? await Season(user.academyId).findById(seasonId).select("school year term formEvaluation formTimetable formSyllabus").lean() : null;
  if (!season || String(season.school) !== String(school._id)) return refuse(404, __NOT_FOUND("season"));
  return { school, season };
};

/**
 * 꾸러미에 담을 것을 지금 학교의 설정에서 모은다(학교 관리자).
 * @param {object} user
 * @param {object} body
 * @param {string} body.school 기록 양식을 고를 학교의 _id
 * @param {string} [body.season] 평가 항목을 고를 학기의 _id(평가 항목을 담을 때 꼭 있어야 한다)
 * @param {string[]} [body.formArchive] 담을 기록 양식의 이름
 * @param {string[]} [body.formEvaluation] 담을 평가 항목의 이름
 * @param {string[]} [body.forms] 담을 관리자 양식(시간표·강의계획서·출력)의 _id
 * @param {string} title 꾸러미 이름
 * @returns {Promise<{ payload?: object, error?: { status: number, body: object } }>}
 * @throws 변환기 오류(틀린 칸 종류·권한 값 등 — 컨트롤러가 400으로 답한다)
 */
export const packPayloadFromSchool = async (user, body, title) => {
  const picks = {
    formArchive: stringList(body.formArchive, PACK_LIMITS.formArchive),
    formEvaluation: stringList(body.formEvaluation, PACK_LIMITS.formEvaluation),
    forms: stringList(body.forms, PACK_LIMITS.forms),
  };
  for (const [field, list] of Object.entries(picks)) if (list === null) return refuse(400, FIELD_INVALID(field));
  if (picks.forms.some((id) => !isId(id))) return refuse(400, FIELD_INVALID("forms"));
  if (picks.formArchive.length + picks.formEvaluation.length + picks.forms.length === 0) return refuse(400, FIELD_REQUIRED("pack"));
  if (picks.formEvaluation.length > 0 && !body.season) return refuse(400, FIELD_REQUIRED("season"));

  const { school, season, error } = await loadSchoolAndSeason(user, body.school, body.season);
  if (error) return { error };

  /** 고른 이름을 그 목록에서 찾는다. 하나라도 없으면 null. */
  const byLabel = (items, labels) => {
    const found = labels.map((label) => (items || []).find((item) => item.label === label));
    return found.includes(undefined) ? null : found;
  };
  const formArchive = byLabel(school.formArchive, picks.formArchive);
  if (!formArchive) return refuse(404, __NOT_FOUND(RECORD_FORM));
  const formEvaluation = byLabel(season?.formEvaluation, picks.formEvaluation);
  if (!formEvaluation) return refuse(404, __NOT_FOUND(EVALUATION_ITEM));

  const stored = picks.forms.length > 0 ? await Form(user.academyId).find({ _id: { $in: picks.forms }, type: { $in: ADMIN_FORM_TYPES } }).select("type title data").lean() : [];
  const forms = picks.forms.map((id) => stored.find((form) => String(form._id) === id));
  if (forms.includes(undefined)) return refuse(404, __NOT_FOUND("form"));
  // 시간표 → 강의계획서 → 출력 순으로 담는다(적용 순서와 같다).
  forms.sort((a, b) => ADMIN_FORM_TYPES.indexOf(a.type) - ADMIN_FORM_TYPES.indexOf(b.type));

  return { payload: exportForTransfer(PACK, { title, language: await localeOfUser(user), formArchive, formEvaluation, forms }, "template") };
};

/** 변환기가 읽지 못하는 옛 양식은 「내용이 다른 양식」으로 본다(그 양식 때문에 적용을 막지 않는다). */
const normalizedForm = (form) => {
  try {
    return importFromTransfer(form.type, exportForTransfer(form.type, form, "clone"));
  } catch (err) {
    if (!err?.isConverterError) throw err;
    return { type: form.type, title: form.title, data: null };
  }
};

/**
 * 적용 계획을 세운다: 대상 학교·학기를 읽고, 본문 전체를 변환기로 검사한 뒤, 들어갈 것과 건너뛸 것을 정한다.
 * 맞추기(#2808)를 골랐으면 꾸러미 원본이 아니라 이름을 바꿔 쓴 본문으로 계획을 세운다(원본은 고치지 않는다). 고르지 않았으면 원본 그대로다.
 * 아무것도 쓰지 않는다.
 * @returns {Promise<{ plan?: { school: object, season: object|null, payload: object, values: object, items: object[], match?: object[] }, error?: object }>}
 *   payload는 적용할 본문(맞추기를 건 것), match는 맞출 이름이 있을 때의 맞추기 표
 * @throws 변환기 오류
 */
const planFor = async (user, template, body) => {
  const parts = partsOf(body.parts);
  if (!parts) return refuse(400, FIELD_INVALID("parts"));
  const { school, season, error } = await loadSchoolAndSeason(user, body.school, body.season);
  if (error) return { error };

  const matched = await matchForSchool({ academyId: user.academyId, school, payload: template.payload, asked: body.match });
  if (matched.error) return { error: matched.error };
  const { payload, match } = matched;
  const values = importFromTransfer(PACK, payload, { schoolId: school.schoolId });
  // 양식은 학원 공용이라 이름이 겹칠 수 있다. 겹칠 수 있는 이름(그대로, 학교 이름을 붙인 것)의 양식만 읽어 내용을 견준다.
  const wanted = values.forms.filter((form) => parts.includes(form.type));
  const [found, usage] = await Promise.all([
    wanted.length > 0
      ? Form(user.academyId)
          .find({ $or: wanted.flatMap(({ type, title }) => [{ type, title }, { type, title: packFormAltTitle(title, school) }]) })
          .select("type title data")
          .lean()
      : [],
    season ? getSeasonFormUsage(user.academyId, season._id) : {},
  ]);
  // 있는 양식도 변환기를 거친 모양으로 견준다(옛 표기·화면 내부 키가 정리된 본문끼리).
  const existingForms = found.map(normalizedForm);
  const items = planPackApply({ values, parts, school, season, existingForms, usage });
  return { plan: { school, season, payload, values, items, ...(match ? { match } : {}) } };
};

const targetOf = ({ school, season }) => ({
  school: { _id: String(school._id), schoolId: school.schoolId, schoolName: school.schoolName },
  season: season ? { _id: String(season._id), year: season.year, term: season.term } : null,
});

/**
 * 미리 보기: 적용하면 들어갈 것과 건너뛸 것. 실제로 쓰지 않는다.
 * 꾸러미에 맞출 이름(학기·학년·교과)이 있으면 plan.match에 「꾸러미의 이름 → 이 학교의 이름」과 고를 수 있는 이름을 싣는다(#2808).
 * @returns {Promise<{ status: number, body: object }>}
 */
export const previewPackApply = async (user, template, body) => {
  const { plan, error } = await planFor(user, template, body);
  if (error) return error;
  return { status: 200, body: { plan: { ...targetOf(plan), items: plan.items, ...(plan.match ? { match: plan.match } : {}) } } };
};

/** 계획의 한 갈래에서 넣을 것들. */
const toAdd = (items, part) => items.filter((item) => item.part === part && item.action === "add");

/** 읽고 쓰는 사이에 대상이 바뀌어 같은 이름이 생겼다. 덮어쓰지 않고 멈춘다. */
const assertAppended = (written) => {
  if (written.matchedCount !== 1) throw new Error("PACK_TARGET_CHANGED");
};

/**
 * 계획대로 쓴다: 기록 양식 → 평가 항목 → 시간표·강의계획서(양식 만들고 학기에 지정) → 출력 양식.
 * 도중에 실패하면 거기서 멈추고, 항목마다의 상태(done · skipped · failed · pending)와 실패한 자리를 결과에 남긴다.
 * @returns {Promise<{ status: number, body: object }>}
 */
const writePack = async (user, template, body) => {
  const { plan, error } = await planFor(user, template, body);
  if (error) return error;
  const { school, season, payload, values } = plan;
  const academyId = user.academyId;
  const items = plan.items.map((item) => ({ ...item, status: item.action === "add" ? "pending" : "skipped" }));
  /** 지금 쓰고 있는 항목들. 실패하면 이 항목들이 failed가 된다. */
  let writing = [];
  const done = () => writing.forEach((item) => (item.status = "done"));
  const skipNow = (item, reason) => Object.assign(item, { action: "skip", status: "skipped", reason });

  const appendRecordForms = async () => {
    writing = toAdd(items, RECORD_FORM);
    if (writing.length === 0) return;
    const labels = writing.map((item) => item.name);
    const written = await School(academyId).updateOne(
      { _id: school._id, "formArchive.label": { $nin: labels }, "deletedFormArchive.label": { $nin: labels } },
      { $push: { formArchive: { $each: values.formArchive.filter((item) => labels.includes(item.label)) } } },
      { runValidators: true }
    );
    assertAppended(written);
    done();
  };

  const appendEvaluationItems = async () => {
    writing = toAdd(items, EVALUATION_ITEM);
    if (writing.length === 0) return;
    const labels = writing.map((item) => item.name);
    const written = await Season(academyId).updateOne(
      { _id: season._id, "formEvaluation.label": { $nin: labels } },
      { $push: { formEvaluation: { $each: values.formEvaluation.filter((item) => labels.includes(item.label)) } } },
      { runValidators: true }
    );
    assertAppended(written);
    done();
    // 화면의 저장과 같이, 등록마다의 사본을 학기의 평가 양식에 맞춘다. 여기서 실패하면 항목은 들어간 채로 실패를 알린다.
    writing = [];
    const fresh = await Season(academyId).findById(season._id).select("formEvaluation").lean();
    await syncRegistrationFormEvaluation(academyId, season._id, fresh?.formEvaluation || []);
  };

  const createForms = async (type) => {
    /** 이번에 만든 양식(제목 → 문서). 학기에 지정할 때 쓴다. */
    const created = new Map();
    for (const item of toAdd(items, type)) {
      writing = [item];
      const portable = payload.forms.find((form) => form.type === type && form.title === (item.from ?? item.name));
      const { form, titleInUse } = await receiveAdminForm({ academyId, user, kind: type, portable, schoolId: school.schoolId, title: item.name });
      if (titleInUse) skipNow(item, SKIP_REASONS.EXISTS);
      else {
        created.set(item.name, form);
        done();
      }
    }
    const assign = SEASON_FORM_PARTS[type];
    if (!assign) return;
    for (const item of toAdd(items, assign.part)) {
      writing = [item];
      // 방금 만든 양식, 또는 내용이 같아 건너뛴 기존 양식.
      const form = created.get(item.name) || (await Form(academyId).findOne({ type, title: item.name }).select("title data").lean());
      if (!form) {
        skipNow(item, SKIP_REASONS.NOT_CREATED);
        continue;
      }
      // 그 사이에 누가 지정했으면 바꾸지 않는다.
      const written = await Season(academyId).updateOne({ _id: season._id, [`${assign.field}.data.0`]: { $exists: false } }, { $set: { [assign.field]: { title: form.title, data: form.data } } });
      if (written.matchedCount === 1) done();
      else skipNow(item, SKIP_REASONS.ASSIGNED);
    }
  };

  const steps = [
    [RECORD_FORM, appendRecordForms],
    [EVALUATION_ITEM, appendEvaluationItems],
    ...ADMIN_FORM_TYPES.map((type) => [type, () => createForms(type)]),
  ];
  const result = { ...targetOf(plan), items, complete: true };
  for (const [part, run] of steps) {
    try {
      await run();
    } catch (err) {
      logger.error(`[templatePack] apply failed at ${part} (template: ${template._id}, school: ${school._id}): ${err.message}`);
      writing.forEach((item) => (item.status = "failed"));
      result.complete = false;
      result.failed = { part };
      break;
    }
  }
  if (!result.complete) return { status: 500, body: { ...sentence("serverError"), result } };
  return { status: 200, body: { result } };
};

/**
 * 꾸러미를 적용한다(writePack). 끝까지 들어갔으면 그 꾸러미의 사용 횟수(#2813)를 하나 올린다 —
 * 양식 화면에서 적용하든 학원·학교를 추가하며 적용하든 이 한 곳을 지난다.
 * @returns {Promise<{ status: number, body: object }>}
 */
export const applyPack = async (user, template, body) => {
  const applied = await writePack(user, template, body);
  if (applied.status === 200) await countTemplateUse(template._id);
  return applied;
};
