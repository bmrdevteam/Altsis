/**
 * 관리자 양식(시간표·강의계획서·출력, Form 모델) 찾기.
 *
 * Alter가 만든 양식 초안을 「양식으로 저장」하면 관리자 양식이 된다. 같은 대화에서 "방금 저장한 양식 고쳐 줘"라고 하면
 * 모델은 보드 활동 고치기(edit_activity)를 불렀고, 활동에서만 찾아 "찾지 못했다"고 끝났다(#755).
 * 관리자 양식은 양식 화면을 열어야 「해당 부분만 수정」 초안이 반영되므로, 찾으면 그 화면 바로가기를 준다.
 */

import { quoteWith } from "../../core/particle.js";
import { isSafeAppPath } from "../../../services/alterGuideLinks.js";
import { logger } from "../../../log/logger.js";

export const ADMIN_FORM_TYPE_LABELS = { timetable: "시간표", syllabus: "강의계획서", print: "출력" };

const ADMIN_AUTH = new Set(["owner", "admin", "manager"]);

const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const squash = (s) => String(s || "").replace(/\s+/g, "").toLowerCase();

/** 양식 화면 경로(학교 접두어는 링크 칩이 붙인다). */
export const adminFormPath = (id) => `/admin/forms/${encodeURIComponent(String(id))}`;

/**
 * 이름으로 관리자 양식을 찾는다. 양식 화면을 열 수 있는 사람(관리자)에게만 찾아 준다.
 * @returns {Promise<Array<{ id: string, title: string, type: string }>>}
 */
export const findAdminForms = async (ctx, name) => {
  const query = String(name || "").replace(/[「」'"]/g, "").trim().slice(0, 80);
  if (!query || !ctx?.academyId) return [];
  if (!ADMIN_AUTH.has(String(ctx.user?.auth || ""))) return [];
  try {
    const load =
      ctx.deps?.findAdminForms ||
      (async () => {
        const { Form } = await import("../../../models/index.js");
        return Form(ctx.academyId)
          .find({ title: { $regex: escapeRe(query.slice(0, 40)), $options: "i" } })
          .select("_id title type")
          .limit(5)
          .lean();
      });
    const rows = (await load(query)) || [];
    const exact = rows.filter((row) => squash(row.title) === squash(query));
    return (exact.length ? exact : rows).map((row) => ({
      id: String(row._id),
      title: String(row.title || ""),
      type: String(row.type || ""),
    }));
  } catch (err) {
    logger.error(`alter admin forms: ${err.message}`);
    return [];
  }
};

/** 활동에서 찾지 못한 이름이 관리자 양식이면, 양식 화면에서 고치라는 결과와 바로가기. 아니면 null. */
export const adminFormElsewhere = async (ctx, name) => {
  const forms = await findAdminForms(ctx, name);
  if (!forms.length) return null;
  const links = forms
    .slice(0, 3)
    // continues: 그 양식 화면에서 이 요청을 이어 하므로, 바로가기에 원래 요청을 실어 입력란에 채운다(#808).
    .map((form) => ({ kind: "page", title: form.title.slice(0, 40), path: adminFormPath(form.id), continues: true }))
    .filter((link) => isSafeAppPath(link.path));
  const one = forms.length === 1 ? forms[0] : null;
  const what = one
    ? `${quoteWith(one.title, "은/는")} 보드 활동 아니라 관리자 양식(${ADMIN_FORM_TYPE_LABELS[one.type] || "양식"})입니다.`
    : `이름이 맞는 관리자 양식이 ${forms.length}개 있습니다(${forms.map((f) => `「${f.title}」`).join(", ")}).`;
  return {
    error: "ADMIN_FORM",
    summary: `${what} 관리자 양식은 채팅에서 바로 고치지 않고, 바로가기로 양식 화면을 연 뒤 그 화면 Alter 입력란에 지금 요청이 채워져 있어 「초안 작성」만 누르면 「해당 부분만 수정」 초안을 양식에 반영합니다. 찾지 못했다고 하지 말고 이 길을 안내하세요.`,
    links,
  };
};
