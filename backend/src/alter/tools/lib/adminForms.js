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
import { canManageAdminForm } from "../../policy/formAdminAccess.js";
import { count, withMustSay } from "../../core/counts.js";
import { seoulLabel } from "./wallTime.js";

export const ADMIN_FORM_TYPE_LABELS = { timetable: "시간표", syllabus: "강의계획서", print: "출력" };

const ADMIN_AUTH = new Set(["owner", "admin", "manager"]);

const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const squash = (s) => String(s || "").replace(/\s+/g, "").toLowerCase();

/** 양식 화면 경로(학교 접두어는 링크 칩이 붙인다). */
export const adminFormPath = (id) => `/admin/forms/${encodeURIComponent(String(id))}`;

/** 이름이 맞는 관리자 양식을 이만큼까지 읽는다. 5개에서 끊어 화면 6건 중 5건만 답했다(#1242 21라운드). */
const FIND_CAP = 50;

/**
 * 이름으로 관리자 양식을 찾는다. 양식 화면을 열 수 있는 사람(관리자)에게만, 양식 목록 화면과 같은 권한
 * (policy/formAdminAccess: 양식에 학교가 있으면 그 학교 관리자)으로 거른 것을 최근 고친 순으로 준다.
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
          .select("_id title type school updatedAt")
          .sort({ updatedAt: -1 })
          .limit(FIND_CAP)
          .lean();
      });
    const rows = ((await load(query)) || []).filter((row) => !row.school || canManageAdminForm(ctx.user, row));
    const exact = rows.filter((row) => squash(row.title) === squash(query));
    return (exact.length ? exact : rows).map((row) => ({
      id: String(row._id),
      title: String(row.title || ""),
      type: String(row.type || ""),
      ...(row.updatedAt ? { savedAt: row.updatedAt } : {}),
    }));
  } catch (err) {
    logger.error(`alter admin forms: ${err.message}`);
    return [];
  }
};

const LIST_MAX = 12;

/** 활동에서 찾지 못한 이름이 관리자 양식이면, 양식 화면에서 고치라는 결과와 바로가기. 아니면 null. */
export const adminFormElsewhere = async (ctx, name) => {
  // 「이 양식」처럼 이름 없이 가리키면 지금 연 관리자 양식이다(#846 재검증).
  const screen = screenAdminForm(ctx?.pageContext);
  let forms = await findAdminForms(ctx, name);
  // 양식 화면을 연 채 「이 양식」이나 흔한 말(「양식」)로 부르면 그 말이 든 다른 양식 4개로 바로가기를 붙였다(#846 47R).
  // 화면 양식이 있으면, 다른 양식의 이름과 똑같거나 그 하나만 가리킬 때가 아니면 화면 양식으로 정한다.
  const exactOther = forms.filter((form) => squash(form.title) === squash(name));
  if (screen && !exactOther.length && (forms.length !== 1 || squash(screen.title).includes(squash(name)))) {
    const onScreen = (await findAdminForms(ctx, screen.title)).filter((form) => squash(form.title) === squash(screen.title));
    if (onScreen.length) forms = onScreen;
  } else if (exactOther.length) forms = exactOther;
  if (!forms.length && screen) forms = await findAdminForms(ctx, screen.title);
  if (!forms.length) return null;
  const links = forms
    .slice(0, 3)
    // continues: 그 양식 화면에서 이 요청을 이어 하므로, 바로가기에 원래 요청을 실어 입력란에 채운다(#808).
    .map((form) => ({ kind: "page", title: form.title.slice(0, 40), path: adminFormPath(form.id), continues: true }))
    .filter((link) => isSafeAppPath(link.path));
  const one = forms.length === 1 ? forms[0] : null;
  const listed = forms.slice(0, LIST_MAX).map((f) => `「${f.title}」`);
  const rest = forms.length > listed.length ? ` 외 ${forms.length - listed.length}개` : "";
  // 「이 양식 저장하고 다시 열어줘」(#846 재검증): 저장 상태·마지막 저장 시각을 함께 준다. 화면의 저장 안 한 고침은 화면 「저장」 몫.
  const saved = one?.savedAt ? ` 저장되어 있고 마지막 저장은 ${seoulLabel(new Date(one.savedAt), ctx)}입니다. 화면에서 아직 저장하지 않은 고침은 Alter가 저장하지 않으니 화면의 「저장」을 누르라고 알리고, 바로가기로 다시 열 수 있다고 하세요.` : "";
  const what = one
    ? `${quoteWith(one.title, "은/는")} 보드 활동 아니라 관리자 양식(${ADMIN_FORM_TYPE_LABELS[one.type] || "양식"})입니다.${saved}`
    : `이름이 맞는 관리자 양식이 ${forms.length}개 있습니다(${listed.join(", ")}${rest}). 몇 개인지와 제목은 이 목록 그대로 답하세요.`;
  return {
    // 여러 개면 개수가 답이 지킬 수다(core/counts). 제목은 요약의 「」로 지켜진다(core/quotedName).
    ...(one ? {} : withMustSay([count({ what: "이름이 맞는 관리자 양식", n: forms.length, unit: "개" })])),
    error: "ADMIN_FORM",
    summary: `${what} 찾지 못했다고 하지 마세요. 찾거나 보여 달라는 요청이면 이 양식들을 답하면 됩니다. 고치려는 요청이면, 관리자 양식은 채팅에서 바로 고치지 않고 바로가기로 양식 화면을 연 뒤 그 화면 Alter 입력란에 지금 요청이 채워져 있어 「초안 작성」만 누르면 「해당 부분만 수정」 초안을 양식에 반영한다고 안내하세요.`,
    links,
  };
};

/**
 * 양식 편집 화면이 지금 연 관리자 양식. 화면 스냅샷(useRegisterAlterForm: 「관리자 양식 — 제목」 한 항목)에서 읽는다.
 * 양식 목록 화면이나 다른 화면이면 null.
 */
export const ADMIN_FORM_SNAPSHOT_HEAD = "관리자 양식 —";
export const screenAdminForm = (pageContext) => {
  const page = pageContext && typeof pageContext === "object" ? pageContext : {};
  if (page.pageType !== "form-editor") return null;
  const snap = page.chatSnapshot && typeof page.chatSnapshot === "object" ? page.chatSnapshot : {};
  if (!String(snap.summary || "").startsWith(ADMIN_FORM_SNAPSHOT_HEAD)) return null;
  const item = Array.isArray(snap.items) ? snap.items[0] : null;
  const title = String(item?.title || "").trim();
  if (!title || title === "(제목 없음)") return null;
  const label = String(item?.fields?.유형 || "");
  const type = Object.keys(ADMIN_FORM_TYPE_LABELS).find((key) => ADMIN_FORM_TYPE_LABELS[key] === label) || "";
  return { title, type };
};

/**
 * 관리자 양식은 시간표·강의계획서·출력의 틀이라 응답을 받지 않는다(Form 모델에 응답이 없다).
 * 이 사실이 없어 지금 연 관리자 양식의 응답 현황을 "양식을 찾을 수 없다"고 하고(#1184), 응답 제출을 양식 초안 카드로
 * 바꿨다(#1195). 응답을 읽거나 내려는 도구가 관리자 양식을 만나면 이 말을 돌려준다.
 */
export const adminFormNoResponsesText = (form) => {
  const kind = ADMIN_FORM_TYPE_LABELS[form?.type];
  return (
    `${quoteWith(String(form?.title || "").slice(0, 60), "은/는")} 관리자 양식${kind ? `(${kind} 틀)` : ""}입니다. ` +
    "관리자 양식은 시간표·강의계획서·출력에 쓰는 틀이라 응답을 받거나 제출할 수 없고 응답 목록도 없습니다. " +
    "응답 0건이 아니라 응답 기능이 없는 양식이니, 찾지 못했다거나 0건이라고 하지 말고 이 사실을 전하세요. " +
    "양식 원본을 바꾸거나 새 양식을 만드는 카드로 대신하지 마세요. 이름·날짜 같은 답을 받으려면 보드에 활동으로 만들어야 합니다(create_activity, 어느 보드인지 정해야 함)."
  );
};

const noResponses = (form) => {
  const text = adminFormNoResponsesText(form);
  return { error: text, code: "ADMIN_FORM_NO_RESPONSES", summary: text, display: "관리자 양식은 응답을 받지 않음" };
};

/**
 * 응답을 묻거나 내려는 양식이 관리자 양식이면 그 사실을, 아니면 null.
 * 이름이 없거나 지금 연 관리자 양식의 이름이면 그 양식, 아니면 이름이 똑같은 관리자 양식만 본다(활동과 이름이 겹치면 활동이 먼저다: 부르는 쪽이 활동에서 못 찾았을 때만 부른다).
 */
export const adminFormNoResponses = async (ctx, name) => {
  const asked = String(name || "").replace(/[「」'"]/g, "").trim();
  const screen = screenAdminForm(ctx?.pageContext);
  if (screen && (!asked || squash(asked) === squash(screen.title))) return noResponses(screen);
  if (!asked) return null;
  const same = (await findAdminForms(ctx, asked)).filter((form) => squash(form.title) === squash(asked));
  return same.length ? noResponses(same[0]) : null;
};

/**
 * 관리자 양식 화면에서 「이 양식 마감을 …로」처럼 활동 설정을 바꾸라고 할 때(#1222 재검증).
 * 관리자 양식에는 공개·마감 같은 활동 설정이 없는데, 활동 설정은 이름으로 활동을 찾아 비슷한 이름의 다른 보드 활동
 * 「… 신청 양식 (복사)」에 마감 카드를 냈다. 화면의 관리자 양식을 가리키면 다른 활동을 찾지 않고 이 말을 돌려준다.
 */
/** 관리자 양식 목록 화면(frontend utils/alterFormList.ts가 이 머리로 요약을 시작한다). */
export const ADMIN_FORM_LIST_HEAD = "관리자 양식 목록(";
const onAdminFormList = (pageContext) =>
  pageContext?.pageType === "form-editor" && String(pageContext?.chatSnapshot?.summary || "").startsWith(ADMIN_FORM_LIST_HEAD);

export const adminFormSettingMiss = (pageContext, target) => {
  const screen = screenAdminForm(pageContext);
  const asked = squash(String(target || "").replace(/[「」'"]/g, ""));
  // 양식 목록 화면의 「이 양식」은 관리자 양식이다(#1222 46R ④: 마감을 바꿀 활동 이름을 주면 카드를 만들겠다고 약속함).
  if (!screen && !asked && onAdminFormList(pageContext)) {
    return "지금 화면은 관리자 양식 목록이고, 관리자 양식(시간표·강의계획서·출력 틀)에는 공개·마감 같은 활동 설정이 없어 바꿀 수 없습니다. 카드를 약속하지 말고 이 사실을 알리세요. 보드 활동의 설정이라면 어느 보드의 어느 활동인지 물으세요.";
  }
  if (!screen || (asked && !asked.includes(squash(screen.title)))) return "";
  const kind = ADMIN_FORM_TYPE_LABELS[screen.type];
  return `${quoteWith(screen.title.slice(0, 60), "은/는")} 관리자 양식${kind ? `(${kind} 틀)` : ""}이라 공개·마감 같은 활동 설정이 없어 바꿀 수 없습니다. 이름이 비슷한 다른 활동을 대신 고르지 말고 이 사실을 알리세요. 마감이 필요한 응답은 보드 활동으로 만들어야 합니다.`;
};

/**
 * 지금 연 관리자 양식의 서버 저장 상태(#846: 「이 양식 저장됐어?」에 저장된 양식을 「아직 저장 안 된 초안」이라 답함).
 * 화면은 저장 안 한 고침이 있는지(스냅샷 「저장」 칸)만 알고, 서버에 저장된 시각은 여기서 읽는다. 화면 양식이 아니거나 못 찾으면 null.
 */
export const screenAdminFormSaved = async (ctx) => {
  const screen = screenAdminForm(ctx?.pageContext);
  if (!screen) return null;
  const fields = ctx.pageContext.chatSnapshot.items[0]?.fields || {};
  const forms = await findAdminForms(ctx, screen.title);
  const byId = forms.filter((form) => form.id === String(fields.양식ID || ""));
  const same = byId.length ? byId : forms.filter((form) => squash(form.title) === squash(screen.title));
  if (same.length !== 1 || !same[0].savedAt) return null;
  const form = same[0];
  const path = adminFormPath(form.id);
  const pending = fields.저장전고침 ? " 다만 화면에 아직 저장하지 않은 고침이 있어, 그 고침은 화면의 「저장」을 눌러야 저장됩니다." : "";
  return {
    line: `${quoteWith(form.title.slice(0, 60), "은/는")} 서버에 저장된 관리자 양식입니다. 마지막 저장 ${seoulLabel(new Date(form.savedAt), ctx)}. 다시 열기: ${path}.${pending}`,
    links: isSafeAppPath(path) ? [{ kind: "page", title: form.title.slice(0, 40), path }] : [],
  };
};
