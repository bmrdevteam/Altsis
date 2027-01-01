/**
 * 목표 표시(School.goalDisplay) 항목 카탈로그와 고치는 규칙 — 서버 쪽.
 *
 * 학교 관리 「목표」 탭(frontend/src/pages/admin/schools/tab/GoalForm.tsx)과 사이드바가 쓰는
 * frontend/src/pages/goals/goalItemCatalog.ts·goalItemOrder.ts를 옮긴 것이다. 항목 id·섹션 순서·
 * 섹션을 켜고 끌 때 항목을 어떻게 남기는지(setSection), 항목 하나를 바꾸면 섹션이 어떻게 되는지(setItemEnabled),
 * 표시 순서 맞추기(syncItemOrder)가 화면과 같아야 Alter가 저장한 값을 화면이 똑같이 읽는다.
 * 화면 쪽을 바꾸면 여기도 같이 바꾼다(tests/services/goalDisplayCatalog.test.js가 화면 동작을 적어 둔다).
 */

import { mergeGoalDisplay } from "../constants/defaultGoalDisplay.js";

export const GOAL_ROLES = ["student", "teacher"];
export const GOAL_ROLE_LABEL = { student: "학생", teacher: "교사" };

const ENROLLED_BASE = [
  { id: "enrolled:수강 과목", label: "수강 과목", allowTarget: true },
  { id: "enrolled:총 학점", label: "총 학점", allowTarget: true },
  { id: "enrolled:최대", label: "최대", allowTarget: false },
  { id: "enrolled:최소", label: "최소", allowTarget: false },
  { id: "enrolled:주간 수업 시수", label: "주간 수업 시수", allowTarget: true },
];

const CREATED_STATIC = [
  { id: "created:개설 수업", label: "개설 수업", allowTarget: true },
  { id: "created:총 학점", label: "총 학점", allowTarget: true },
  { id: "created:총 수강생", label: "총 수강생", allowTarget: true },
  { id: "created:총 정원", label: "총 정원", allowTarget: true },
  { id: "created:승인 완료", label: "승인 완료", allowTarget: false },
];

const MENTORING_BASE = [
  { id: "mentoring:담당 수업", label: "담당 수업", allowTarget: true },
  { id: "mentoring:총 학점", label: "총 학점", allowTarget: true },
  { id: "mentoring:총 수강생", label: "총 수강생", allowTarget: true },
  { id: "mentoring:총 정원", label: "총 정원", allowTarget: true },
  { id: "mentoring:승인 완료", label: "승인 완료", allowTarget: false },
];

// 평가·양식은 이미 n/n(제출/전체)이라 목표 숫자를 받지 않는다(화면과 같음).
const evaluationItems = (section, labels = []) =>
  labels.map((label) => ({ id: `${section}:eval:${label}`, label, allowTarget: false }));

const boardItems = (forms = []) => [
  { id: "board:전체 할 일", label: "전체 할 일", allowTarget: false },
  ...forms.map((form) => ({ id: `board:form:${form.formId}`, label: form.title || "양식", allowTarget: false })),
];

// 학생이 쓰는 기록 양식만. object형은 이미 0/1이라 목표 숫자를 받지 않는다.
const archiveItems = (formArchive = []) =>
  (formArchive || [])
    .filter((form) => form?.authStudent && form.authStudent !== "undefined")
    .map((form) => ({ id: `archive:${form.label}`, label: form.label, allowTarget: form.dataType === "array" }));

/** 역할의 섹션 목록(화면 buildStudentSections·buildTeacherSections와 같은 순서). */
export const goalSections = (role, options = {}) => {
  const evalLabels = options.evaluationLabels || [];
  const enrolled = { key: "enrolled", title: "수강 현황", items: [...ENROLLED_BASE, ...evaluationItems("enrolled", evalLabels)] };
  const archive = { key: "archive", title: "기록", items: archiveItems(options.formArchive) };
  const board = { key: "board", title: "보드", items: boardItems(options.boardForms) };
  if (role === "student") return [enrolled, archive, board];
  return [
    enrolled,
    { key: "created", title: "개설 수업", items: CREATED_STATIC },
    { key: "mentoring", title: "담당 수업", items: [...MENTORING_BASE, ...evaluationItems("mentoring", evalLabels)] },
    archive,
    board,
  ];
};

/** types/goals.ts normalizeGoalItemPref와 같음: 값이 없으면 켜짐. */
export const readItemPref = (raw) => {
  if (raw == null) return { enabled: true, target: null };
  if (typeof raw === "boolean") return { enabled: raw, target: null };
  if (typeof raw === "object") {
    const n = Number(raw.target);
    return { enabled: raw.enabled !== false, target: raw.target != null && Number.isFinite(n) && n > 0 ? n : null };
  }
  return { enabled: true, target: null };
};

const groupOf = (id) => id?.split(":")[0];

/** goalItemOrder.ts syncItemOrder와 같음: 저장된 순서를 지키고 새로 켠 항목은 같은 묶음 곁에 둔다. */
export const syncItemOrder = (stored, enabledIds) => {
  const enabled = new Set(enabledIds);
  const kept = [...new Set(stored || [])].filter((id) => enabled.has(id));
  enabledIds.forEach((id, index) => {
    if (kept.includes(id)) return;
    const before = enabledIds[index - 1];
    const next = kept.findIndex((one) => groupOf(one) === groupOf(id));
    const at = groupOf(before) === groupOf(id) ? kept.indexOf(before) + 1 : next;
    kept.splice(at < 0 ? kept.length : at, 0, id);
  });
  return kept;
};

const enabledIds = (sections, roleDisplay) => {
  const ids = [];
  for (const section of sections) {
    if (roleDisplay[section.key] === false) continue;
    for (const item of section.items) if (readItemPref(roleDisplay.items?.[item.id]).enabled) ids.push(item.id);
  }
  return ids;
};

const withSyncedOrder = (sections, roleDisplay) => ({
  ...roleDisplay,
  itemOrder: syncItemOrder(roleDisplay.itemOrder, enabledIds(sections, roleDisplay)),
});

/** 섹션 켜기·끄기(GoalForm setSection과 같음): 끄면 항목마다 꺼짐을 적고, 켜면 목표 숫자가 없는 항목은 기본(켜짐)으로 되돌린다. */
export const setSection = (roleDisplay, sections, key, on) => {
  const next = { ...roleDisplay, [key]: on, items: { ...(roleDisplay.items || {}) } };
  const section = sections.find((row) => row.key === key);
  for (const item of section?.items || []) {
    const prev = readItemPref(next.items[item.id]);
    if (on) {
      if (prev.target != null && prev.target > 0) next.items[item.id] = { enabled: true, target: prev.target };
      else delete next.items[item.id];
    } else {
      next.items[item.id] = { enabled: false, target: prev.target ?? null };
    }
  }
  return withSyncedOrder(sections, next);
};

/** 항목 하나 켜기·끄기(GoalForm setItemEnabled와 같음): 섹션은 켜진 항목이 하나라도 있으면 켜짐. */
export const setItemEnabled = (roleDisplay, sections, sectionKey, itemId, on) => {
  const items = { ...(roleDisplay.items || {}) };
  items[itemId] = { enabled: on, target: readItemPref(items[itemId]).target ?? null };
  const next = { ...roleDisplay, items };
  const section = sections.find((row) => row.key === sectionKey);
  if (section) next[sectionKey] = section.items.some((item) => (item.id === itemId ? on : readItemPref(items[item.id]).enabled));
  return withSyncedOrder(sections, next);
};

/** 목표 숫자(GoalForm setItemTarget과 같음): 0·빈 값이면 목표 없음. 켜짐 여부는 그대로. */
export const setItemTarget = (roleDisplay, itemId, target) => {
  const n = Number(target);
  const value = target != null && Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), 1_000_000) : null;
  const items = { ...(roleDisplay.items || {}) };
  items[itemId] = { enabled: readItemPref(items[itemId]).enabled, target: value };
  return { ...roleDisplay, items };
};

/** 화면처럼 학교의 기록 양식·학기 평가 항목·alt 보드 양식을 읽어 카탈로그 옵션을 만든다. */
export const loadGoalCatalogOptions = async (academyId, school) => {
  const { Season, Board, AltForm } = await import("../models/index.js");
  const [seasons, boards] = await Promise.all([
    Season(academyId).find({ school: school._id }).select("formEvaluation").lean(),
    Board(academyId).find({ school: school._id, boardMode: "alt" }).select("_id").lean(),
  ]);
  const labels = new Set();
  for (const season of seasons || []) for (const field of season.formEvaluation || []) if (field?.label) labels.add(String(field.label));
  const forms = boards.length
    ? await AltForm(academyId)
        .find({ board: { $in: boards.map((board) => board._id) }, isActive: true, isDraft: { $ne: true } })
        .select("_id title")
        .sort({ createdAt: -1 })
        .lean()
    : [];
  return {
    formArchive: school.formArchive || [],
    evaluationLabels: [...labels],
    boardForms: forms.map((form) => ({ formId: String(form._id), title: form.title || "양식" })),
  };
};

/** 저장된 goalDisplay를 화면이 쓰는 모양으로(기본값 채움). */
export const readGoalDisplay = (raw) => mergeGoalDisplay(raw);
