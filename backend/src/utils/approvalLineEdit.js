/**
 * 결재선 수정 — 지금 차례인 승인자가 자기 다음 단계들을 더하거나 뺀다.
 * 이미 지난 단계와 지금 단계는 그대로 두고, 양식이 정한 고정 승인자는 뺄 수 없다.
 */
import {
  MAX_GROUP_MEMBERS,
  isCurrentApprover,
  normalizeApprovalValue,
  resolveCandidate,
} from "./approvalLine.js";
import { autoStepLabel, parseAutoStepLabel } from "./autoStepLabel.js";
import { sentence } from "../messages/sentences.js";

export const LINE_EDIT_HISTORY_MAX = 20;

/** "3차 승인"·"Approval step 3"처럼 순서로 붙인 이름이면 순서가 바뀔 때 다시 붙인다. */
export const isAutoStepLabel = (label) => parseAutoStepLabel(label) !== null;

/**
 * 바뀐 자리의 단계 이름. 지은 이름은 그대로, 순서로 붙은 이름은 원래와 같은 꼴로 번호만 다시 붙인다.
 * 이름이 없는 새 단계는 그 결재선이 쓰는 꼴(lineForm)을 따른다.
 */
function relabel(label, position, lineForm) {
  if (!label) return autoStepLabel(position + 1, lineForm);
  const auto = parseAutoStepLabel(label);
  return auto ? autoStepLabel(position + 1, auto.form) : label;
}

function personOf(approver) {
  return {
    userId: String(approver?.userId || "").slice(0, 80),
    userName: String(approver?.userName || "").slice(0, 100),
  };
}

function sanitizePeople(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, MAX_GROUP_MEMBERS)
    .filter((p) => p?.userId)
    .map(personOf);
}

/**
 * 저장된 수정 기록을 정해진 모양과 길이로 맞춘다.
 * @param {any} raw
 * @returns {{ userId: string, userName: string, stepIndex: number, added: object[], removed: object[], editedAt?: string }[]}
 */
export function sanitizeLineEdits(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw.slice(-LINE_EDIT_HISTORY_MAX)) {
    if (!item || typeof item !== "object") continue;
    const entry = {
      ...personOf(item),
      stepIndex: Number.isInteger(item.stepIndex) ? item.stepIndex : 0,
      added: sanitizePeople(item.added),
      removed: sanitizePeople(item.removed),
    };
    if (typeof item.editedAt === "string" && item.editedAt.length <= 40) {
      entry.editedAt = item.editedAt;
    }
    out.push(entry);
  }
  return out;
}

/**
 * 요청한 다음 단계 목록을 실제 단계로 바꾼다.
 * 항목은 기존 단계를 가리키는 { fromIndex } 또는 새 승인자 { approver }다.
 */
function buildLaterSteps(v, requested, candidates) {
  const idx = v.currentStep;
  const used = new Set();
  const later = [];
  for (const item of requested) {
    if (Number.isInteger(item?.fromIndex)) {
      const from = item.fromIndex;
      if (from <= idx || from >= v.steps.length || used.has(from)) {
        return { error: sentence("approvalLineUnverified") };
      }
      used.add(from);
      later.push({ step: { ...v.steps[from] }, from, added: false });
      continue;
    }
    const approver = resolveCandidate(item?.approver, candidates);
    if (!approver) return { error: sentence("approverNotAssignable") };
    later.push({
      step: { label: "", mode: "pick", approver, status: "waiting" },
      from: -1,
      added: true,
    });
  }

  const fixedOrder = later.filter((s) => s.step.mode === "fixed").map((s) => s.from);
  const keptFixedInOrder = fixedOrder.every((from, i) => i === 0 || fixedOrder[i - 1] < from);
  const allFixedKept = v.steps
    .slice(idx + 1)
    .every((s, i) => s.mode !== "fixed" || used.has(idx + 1 + i));
  if (!keptFixedInOrder || !allFixedKept) {
    return { error: sentence("fixedApproversLocked") };
  }

  const removed = v.steps
    .slice(idx + 1)
    .filter((s, i) => !used.has(idx + 1 + i))
    .map((s) => personOf(s.approver));
  const unchanged =
    removed.length === 0 &&
    later.every((s, i) => s.from === idx + 1 + i) &&
    later.length === v.steps.length - idx - 1;
  return { later, removed, unchanged };
}

/**
 * 지금 차례인 승인자가 자기 다음 결재 단계를 바꾼다.
 * @param {any} value - 저장된 승인 값
 * @param {object} field - 승인 항목
 * @param {string} userId - 요청한 사람
 * @param {Array<{ fromIndex?: number, approver?: object }>} requested - 지금 단계 다음에 올 단계들
 * @param {Map<string, object>} candidates - 서버가 정한 승인 후보
 * @returns {{ ok: true, changed: boolean, value: object, added: object[], removed: object[] } | { ok: false, message: string }}
 */
export function applyApprovalLineEdit(value, field, userId, requested, candidates, fromStep = null) {
  const v = normalizeApprovalValue(value, field);
  if (!v || !isCurrentApprover(v, userId, field)) {
    return { ok: false, ...sentence("notCurrentApprover") };
  }
  if (!Array.isArray(requested)) {
    return { ok: false, ...sentence("approvalLineUnverified") };
  }
  const idx = v.currentStep;
  // 고치기 칸을 연 뒤 결재 단계가 바뀌었으면(승인 취소 등) 낡은 칸으로 다음 단계를 덮지 않는다(#2663: 2차 승인자가 빠짐).
  if (fromStep != null && Number(fromStep) !== idx) {
    return { ok: false, stale: true, ...sentence("approvalStepChanged") };
  }
  if (idx + 1 + requested.length > MAX_GROUP_MEMBERS) {
    return { ok: false, ...sentence("approvalLineMax", { n: MAX_GROUP_MEMBERS }) };
  }
  const built = buildLaterSteps(v, requested, candidates);
  if (built.error) return { ok: false, ...built.error };
  if (built.unchanged) {
    return { ok: true, changed: false, value: v, added: [], removed: [] };
  }

  // 이 결재선이 쓰는 기본 이름의 꼴(첫 「순서로 붙은 이름」의 꼴). 없으면 한국어 꼴.
  const lineForm = v.steps.map((s) => parseAutoStepLabel(s.label)).find(Boolean)?.form;
  const steps = [
    ...v.steps.slice(0, idx + 1),
    ...built.later.map(({ step }, i) => {
      const position = idx + 1 + i;
      return { ...step, order: position, label: relabel(step.label, position, lineForm) };
    }),
  ];
  const added = built.later.filter((s) => s.added).map((s) => personOf(s.step.approver));
  const history = sanitizeLineEdits(v.lineEdits);
  history.push({
    userId: String(userId),
    userName: personOf(v.steps[idx].approver).userName,
    stepIndex: idx,
    added,
    removed: built.removed,
    editedAt: new Date().toISOString(),
  });
  return {
    ok: true,
    changed: true,
    value: { ...v, steps, lineEdits: sanitizeLineEdits(history) },
    added,
    removed: built.removed,
  };
}
