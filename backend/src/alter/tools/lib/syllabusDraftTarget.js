/**
 * 강의계획서 초안(syllabus-draft)을 수업 개설·수정 화면 밖에서도 만들 수 있게, 화면이 넘기던 문맥을 서버가 만든다.
 *
 * 예전에는 수업 개설·수정 화면을 연 채로만 초안을 만들 수 있었다. 강의계획서 양식(formSyllabus)과 지금 쓴 내용을
 * 화면이 넘겼기 때문이다. 화면 밖에서는 실행기가 "작성할 강의계획서 입력 항목이 없습니다"로 끝났다.
 * 요청 문장과 내 수업 목록에서 수업을 고르고, 학기 양식과 지금 내용으로 같은 문맥을 채운다.
 * 이미 쓴 칸은 다시 쓰라고 할 때만 초안에 넣는다(저장 카드도 같은 기준). 결과는 초안이고,
 * 저장은 초안 뒤의 확인 카드(save_syllabus_info)를 교사가 눌러야 한다.
 */

import { Registration, Season, Syllabus } from "../../../models/index.js";
import { isSchoolManager } from "../../../utils/schoolManager.js";
import { quoteWith } from "../../core/particle.js";
import { matchCourse, pickTargetLabels, wantsRewrite } from "./evaluationDraftTarget.js";
import { placeStop } from "./draftPlace.js";
import { syllabusEditBlock, syllabusFields } from "./syllabusWrite.js";

const COURSE_SCAN = 300;
const COURSE_FIELDS = "classTitle subject user teachers count school season info";

const filled = (info, field) => String(info?.[field.id] ?? info?.[field.name] ?? "").trim().length > 0;

/** 실행기는 양식의 입력 칸을 모두 쓴다. 쓸 칸만 남긴 양식을 넘겨 그 칸만 초안을 만들게 한다. */
export const formForFields = (fields = []) => ({
  data: [
    {
      type: "table",
      data: { table: fields.map((field) => [{ type: "input", id: field.id, name: field.name }]) },
    },
  ],
});

/**
 * 초안을 만들 칸. 말한 칸이 있으면 그 칸, 없으면 빈 칸 전부. 다시 쓰라고 하면 이미 쓴 칸도.
 * @returns {{ fields: object[], kept: string[] }}
 */
export const pickSyllabusDraftFields = ({ fields = [], info = {}, text = "" }) => {
  const named = pickTargetLabels(
    fields.map((field) => field.name),
    text
  );
  const asked = named.length ? fields.filter((field) => named.includes(field.name)) : fields;
  if (wantsRewrite(text)) return { fields: asked, kept: [] };
  return {
    fields: asked.filter((field) => !filled(info, field)),
    kept: asked.filter((field) => filled(info, field)).map((field) => field.name),
  };
};

/**
 * @returns {Promise<{ pageContext?: object, summary?: string }>}
 */
export const loadSyllabusDraftContext = async ({ academyId, schoolId, seasonId, user, text = "", course = "" }) => {
  const userId = user?._id;
  const manager = isSchoolManager(user, schoolId);
  const filter = manager
    ? { season: seasonId, school: schoolId }
    : { season: seasonId, school: schoolId, $or: [{ user: userId }, { "teachers._id": userId }] };
  const [season, registration, courses] = await Promise.all([
    Season(academyId).findById(seasonId).select("formSyllabus").lean(),
    Registration(academyId).findOne({ season: seasonId, user: userId }).select("permissionSyllabusV2").lean(),
    Syllabus(academyId).find(filter).select(COURSE_FIELDS).sort({ classTitle: 1, _id: 1 }).limit(COURSE_SCAN).lean(),
  ]);
  const fields = syllabusFields(season?.formSyllabus);
  if (!fields.length) return { summary: "이번 학기 강의계획서 양식에 입력 칸이 없어 초안을 만들 수 없습니다. 양식은 학교 관리자가 정합니다.", byDoc: "이번 학기 강의계획서 양식에 입력 칸이 없어 문서로 썼습니다. 칸은 학교 관리자가 만들 수 있습니다." };
  if (!courses.length) return { summary: "이번 학기에 내가 개설했거나 멘토인 수업이 없어 강의계획서 초안을 만들 수 없습니다." };
  const picked = matchCourse(courses, text, course);
  const names = (rows) => rows.slice(0, 8).map((row) => row.classTitle).join(", ");
  const titles = (rows) => rows.map((row) => row.classTitle);
  if (picked.ambiguous) return { summary: `이름이 맞는 수업이 여럿입니다: ${names(picked.ambiguous)}. 어느 수업인지 물어보세요.`, names: titles(picked.ambiguous) };
  if (!picked.course) return { summary: `어느 수업의 강의계획서인지 찾지 못했습니다. 내 수업: ${names(courses)}. 어느 수업인지 물어보세요.`, names: titles(courses) };
  const syllabus = picked.course;
  const blocked = syllabusEditBlock({ syllabus, userId, manager, permitted: Boolean(registration?.permissionSyllabusV2) });
  if (blocked) return { summary: `${quoteWith(syllabus.classTitle, "은/는")} ${blocked}` };
  const info = syllabus.info && typeof syllabus.info === "object" ? syllabus.info : {};
  const target = pickSyllabusDraftFields({ fields, info, text });
  if (!target.fields.length) {
    const tell = `「${syllabus.classTitle}」 강의계획서는 ${target.kept.length ? `말한 칸(${target.kept.slice(0, 4).join(", ")})이 이미 채워져 있습니다` : "칸이 모두 채워져 있습니다"}. 고쳐 쓰려면 「${syllabus.classTitle} 강의계획서 다시 써 줘」라고 말해 주세요.`;
    return { summary: tell, tell };
  }
  return {
    pageContext: {
      pageType: "syllabus",
      syllabusId: String(syllabus._id),
      classTitle: syllabus.classTitle,
      subject: Array.isArray(syllabus.subject) ? syllabus.subject : [],
      formSyllabus: formForFields(target.fields),
      currentInfo: info,
      fillEmptyOnly: !wantsRewrite(text),
      keptFields: target.kept,
      fromServer: true,
    },
  };
};

/**
 * dispatch 문맥 단계(registerDispatchContext). 수업 개설·수정 화면이 열려 있으면 화면 문맥을 그대로 쓰고(화면에 반영해
 * 화면에서 저장), 아니면 요청 문장과 내 수업 목록(강의계획서 보기 화면이면 그 수업)으로 문맥을 만든다.
 */
export const resolveSyllabusDraftContext = async ({ ctx = {}, request = "", hints = {} } = {}, load = loadSyllabusDraftContext) => {
  const page = ctx.pageContext || {};
  if (page.pageType === "syllabus-edit" && page.formSyllabus) return null;
  const user = String(ctx.userMessage ?? ctx.message ?? "").trim();
  const asked = String(request || "").trim();
  const text = asked && !user.includes(asked) ? `${user} ${asked}` : user || asked;
  const loaded = await load({
    academyId: ctx.academyId,
    schoolId: ctx.school?._id,
    seasonId: String(ctx.seasonId || ctx.season?._id || ""),
    user: ctx.user,
    text,
    course: hints.course || (page.pageType === "syllabus" ? page.classTitle || "" : ""),
  });
  if (!loaded?.pageContext) return placeStop(loaded, { ctx, text, question: "read.ask.placeSyllabus", otherwise: "어느 수업의 강의계획서인지 찾지 못했습니다. 어느 수업인지 물어보세요." });
  const { classTitle, keptFields = [] } = loaded.pageContext;
  const kept = keptFields.length ? ` 이미 쓴 칸 ${keptFields.length}개는 그대로 두고 빈 칸만 씁니다.` : "";
  return {
    ctx: { ...ctx, pageContext: { ...page, ...loaded.pageContext } },
    // 저장 안내는 dispatch 저장 단계(syllabusDraftSave)가 붙인다. 여기서는 어느 수업을 골랐는지만.
    note: ` 수업은 ${quoteWith(classTitle, "으로/로")} 골랐습니다.${kept}`,
  };
};
