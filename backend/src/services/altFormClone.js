import crypto from "crypto";
import { AltForm, AltSheet } from "../models/index.js";
import { AltApp } from "../models/AltApp.js";
import { AltAppCollection } from "../models/AltAppCollection.js";
import { sanitizeApprovalGroups } from "../utils/approvalLine.js";
import { defaultName } from "../utils/defaultNames.js";
import { localeOfUser } from "./creatorLocale.js";

/**
 * Alt Form 구조만 다른 보드로 복제 (응답/기록 행 없음). 빈 AltSheet 생성.
 * @param {string} academyId
 * @param {Object} original - AltForm document/lean
 * @param {Object} targetBoard - Board document
 * @param {Object} user - req.user
 * @param {{ keepTitle?: boolean, forceDraft?: boolean, title?: string }} [options] title: 복사본 이름(비거나 120자 넘으면 「원래 이름 (복사)」)
 * @returns {Promise<{ form: Object, sheet: Object }>}
 */
/** 조건의 칸 id를 복제본의 새 id로. 시스템 변수(_system_)와 모르는 id는 그대로 둔다. */
export const remapDisplayCondition = (cond, newIds) => {
  if (!cond || !Array.isArray(cond.conditions)) return cond;
  const plain = typeof cond.toObject === "function" ? cond.toObject() : cond;
  return {
    ...plain,
    conditions: plain.conditions.map((c) => ({ ...c, fieldId: newIds.get(String(c.fieldId)) || c.fieldId })),
  };
};

export const cloneAltFormToBoard = async (
  academyId,
  original,
  targetBoard,
  user,
  options = {}
) => {
  const keepTitle = options.keepTitle === true;
  const forceDraft = options.forceDraft === true;
  const asked = typeof options.title === "string" ? options.title.trim() : "";
  const named = asked && asked.length <= 120 ? asked : "";
  // 칸마다 새 id를 주므로, 「조건부 표시」가 가리키는 칸 id도 새 id로 바꾼다(#2582: 복제하면 조건이 「필드 선택」으로 풀렸다).
  const newIds = new Map((original.fields || []).map((f) => [String(f._id), crypto.randomUUID()]));
  const clonedFields = (original.fields || []).map((f) => ({
    _id: newIds.get(String(f._id)),
    label: f.label,
    type: f.type,
    permission: f.permission,
    visibleToRespondent: f.visibleToRespondent,
    required: f.required,
    options: f.options ? [...f.options] : undefined,
    validation: f.validation,
    content: f.content,
    order: f.order,
    displayCondition: remapDisplayCondition(f.displayCondition, newIds),
    correctAnswer: f.correctAnswer,
    points: f.points,
    gradingMethod: f.gradingMethod,
    rubricId: f.rubricId,
    rubricIds: f.rubricIds ? [...f.rubricIds] : undefined,
    duplicateCheck: f.duplicateCheck,
    approvalLine: f.approvalLine,
    circulation: f.circulation,
    attachments: Array.isArray(f.attachments)
      ? f.attachments.map((a) => ({
          originalName: a.originalName,
          key: a.key,
          mimeType: a.mimeType || "",
          size: a.size,
        }))
      : undefined,
    links: Array.isArray(f.links)
      ? f.links.map((l) => ({
          title: l.title || "",
          url: l.url,
          ogTitle: l.ogTitle || "",
          ogDescription: l.ogDescription || "",
          ogImage: l.ogImage || "",
        }))
      : undefined,
  }));

  const clonedRubrics = (original.rubrics || []).map((r) => ({
    id: r.id || crypto.randomUUID(),
    title: r.title,
    levels: (r.levels || []).map((l) => ({
      id: l.id || crypto.randomUUID(),
      label: l.label,
      description: l.description || "",
      points: l.points,
    })),
  }));

  const clonedApprovalGroups = sanitizeApprovalGroups(
    original.approvalGroups
  ).map((g) => ({
    ...g,
    id: g.id || crypto.randomUUID(),
  }));

  const form = await AltForm(academyId).create({
    board: targetBoard._id,
    school: targetBoard.school,
    creator: user._id,
    creatorId: user.userId,
    creatorName: user.userName,
    title: named || (keepTitle ? original.title : defaultName("copy", await localeOfUser(user), { title: original.title })),
    description: original.description,
    kind: original.kind === "app" ? "app" : "form",
    fields: clonedFields,
    rubrics: clonedRubrics,
    approvalGroups: clonedApprovalGroups,
    isDraft: forceDraft ? true : !!original.isDraft,
    // 「멤버」로 일부에게만 보이던 활동이 복제로 보드 전체에 열리지 않게 그대로 옮긴다(#2582)
    members: original.members ? JSON.parse(JSON.stringify(original.members)) : undefined,
    settings: {
      allowResubmit: original.settings?.allowResubmit,
      allowMultipleResponses: original.settings?.allowMultipleResponses,
      requiredResponseCount: original.settings?.requiredResponseCount,
      requiredMode: original.settings?.requiredMode === true,
      quizMode: original.settings?.quizMode,
      quizSettings: original.settings?.quizSettings,
      assessmentMode: original.settings?.assessmentMode,
      assessmentSettings: original.settings?.assessmentSettings,
      directInputMode: original.settings?.directInputMode,
      shareResponses: original.settings?.shareResponses,
      showOwnerFields: original.settings?.showOwnerFields,
      showOwnResponse: original.settings?.showOwnResponse,
      openAt: original.settings?.openAt,
      closeAt: original.settings?.closeAt,
      weekdaySchedule: original.settings?.weekdaySchedule,
    },
  });

  const sheet = await AltSheet(academyId).create({
    form: form._id,
    board: form.board,
    school: form.school,
    name: form.title,
  });

  form.sheet = sheet._id;
  await form.save();

  if (original.kind === "app") {
    const source = await AltApp(academyId).findOne({ form: original._id, isActive: true }).lean();
    if (source) {
      const app = await AltApp(academyId).create({
        form: form._id,
        board: targetBoard._id,
        school: targetBoard.school,
        html: source.html || "",
        policyTemplate: source.policyTemplate || "submission",
        sdkVersion: source.sdkVersion || "1",
        status: "draft",
      });
      const collections = await AltAppCollection(academyId)
        .find({ app: source._id, isActive: true })
        .lean();
      for (const collection of collections) {
        await AltAppCollection(academyId).create({
          app: app._id,
          form: form._id,
          name: collection.name,
          label: collection.label,
          fields: collection.fields || [],
        });
      }
    }
  }

  return { form, sheet };
};
