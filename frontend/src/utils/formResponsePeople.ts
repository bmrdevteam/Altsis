import { TAltFormField } from "types/altForm";
import {
  getApprovalCirculation,
  getCirculationConfig,
  getEffectiveApprovalLineSteps,
  TApprovalApprover,
  TApprovalLineStepDef,
  uniqueApproverList,
} from "utils/approvalLine";
import { shownStepLabel } from "utils/approvalStepLabel";

/**
 * 결재·회람 칸을 Alter 응답 초안과 주고받는 모양(#868 #829).
 * 결재 값은 결재선(고정·지정 단계 순서)에 맞춰 화면이 만든다. Alter는 「몇 번째 지정 단계에 누구」만 고르고,
 * 값을 짓는 일은 화면의 결재 칸과 같은 함수(buildApprovalFromPicks)가 한다.
 * 예전에는 모델이 결재 값 전체를 JSON으로 써서 고정 단계가 빠지고, 후보도 보드 회원뿐이라 결재 후보가 지정되지 않았다.
 */

/** 화면이 가진 사람 후보와 회람 위치 */
export type TPeopleContext = {
  approvalCandidates: TApprovalApprover[];
  circulationCandidates: TApprovalApprover[];
  /** 양식에 회람 칸이 따로 없으면 결재 칸 안의 회람을 쓴다 */
  nestedCirculation: boolean;
};

/** Alter에 보내는 결재·회람 칸 설명 */
export type TFormResponsePeople = {
  steps?: Array<{ no: number; label: string; current?: string }>;
  fixed?: Array<{ label: string; name: string }>;
  circulation?: { mode: "pick" | "fixed"; current: string[] };
  approvalCandidates?: TApprovalApprover[];
  circulationCandidates?: TApprovalApprover[];
};

/** 서버가 고른 사람. steps의 no는 지정 단계의 1부터 센 순서 */
export type TPeopleDraft = {
  kind: "people";
  steps?: Array<{ no: number; label?: string; approver: TApprovalApprover }>;
  circulation?: TApprovalApprover[];
  unresolved?: string[];
};

export const isPeopleDraft = (value: unknown): value is TPeopleDraft =>
  !!value &&
  typeof value === "object" &&
  (value as { kind?: unknown }).kind === "people";

const nameOf = (u?: Partial<TApprovalApprover> | null) =>
  String(u?.userName || u?.userId || "").trim();

/** 지금 값에서 지정 단계별 승인자(0부터 센 지정 순서) */
export const approvalPicks = (
  value: any,
  lineSteps: TApprovalLineStepDef[]
): Record<number, TApprovalApprover> => {
  const picks: Record<number, TApprovalApprover> = {};
  if (value?.version === 2 && Array.isArray(value.steps)) {
    let pickIdx = 0;
    value.steps.forEach((s: any) => {
      if (s?.mode !== "pick") return;
      if (s.approver) picks[pickIdx] = s.approver;
      pickIdx += 1;
    });
  } else if (value?.approver && lineSteps.filter((s) => s.mode === "pick").length === 1) {
    picks[0] = value.approver;
  }
  return picks;
};

/** 결재선 순서대로 고정·지정 단계를 채운 결재 값. 화면의 결재 칸과 Alter가 같이 쓴다. */
export const buildApprovalFromPicks = (
  lineSteps: TApprovalLineStepDef[],
  picks: Record<number, TApprovalApprover | undefined>,
  circulation: TApprovalApprover[],
  opts: { lineSource?: string; nestedCirculation: boolean }
) => {
  let pickIdx = 0;
  const steps = lineSteps.map((def) => ({
    order: def.order,
    label: def.label,
    mode: def.mode,
    approver: def.mode === "fixed" ? def.approver : picks[pickIdx++],
    status: "waiting" as const,
  }));
  return {
    version: 2 as const,
    lineSource: opts.lineSource === "group" ? ("group" as const) : undefined,
    currentStep: 0,
    overallStatus: "pending" as const,
    status: "pending",
    approver: steps[0]?.approver,
    steps,
    circulation: opts.nestedCirculation ? circulation : [],
  };
};

/** 결재 칸 안 회람의 지금 명단(고정이면 고정 명단) */
export const nestedCirculationUsers = (
  field: TAltFormField,
  value: any,
  nestedCirculation: boolean
): TApprovalApprover[] => {
  if (!nestedCirculation) return [];
  const def = getApprovalCirculation(field);
  if (def.mode === "off") return [];
  if (def.mode === "fixed") return def.users;
  return Array.isArray(value?.circulation) ? value.circulation : [];
};

export const describeFormResponsePeople = (
  field: TAltFormField,
  value: any,
  ctx?: TPeopleContext
): TFormResponsePeople | undefined => {
  if (!ctx) return undefined;
  if (field.type === "circulation") {
    const def = getCirculationConfig(field);
    if (def.mode === "off") return undefined;
    const current = def.mode === "fixed" ? def.users : Array.isArray(value) ? value : [];
    return {
      circulation: { mode: def.mode, current: current.map(nameOf).filter(Boolean) },
      circulationCandidates: def.mode === "pick" ? ctx.circulationCandidates : undefined,
    };
  }
  if (field.type !== "approval") return undefined;
  const lineSteps = getEffectiveApprovalLineSteps(field, value);
  const picks = approvalPicks(value, lineSteps);
  let no = 0;
  const steps: NonNullable<TFormResponsePeople["steps"]> = [];
  const fixed: NonNullable<TFormResponsePeople["fixed"]> = [];
  for (const s of lineSteps) {
    if (s.mode === "fixed") {
      fixed.push({ label: s.label, name: nameOf(s.approver) || "(없음)" });
      continue;
    }
    const current = nameOf(picks[no]);
    no += 1;
    steps.push({ no, label: s.label, ...(current ? { current } : {}) });
  }
  const circDef = ctx.nestedCirculation ? getApprovalCirculation(field) : null;
  const circulation =
    circDef && circDef.mode !== "off"
      ? {
          mode: circDef.mode,
          current: nestedCirculationUsers(field, value, true).map(nameOf).filter(Boolean),
        }
      : undefined;
  return {
    steps,
    ...(fixed.length ? { fixed } : {}),
    ...(circulation ? { circulation } : {}),
    approvalCandidates: steps.length ? ctx.approvalCandidates : undefined,
    circulationCandidates: circulation?.mode === "pick" ? ctx.circulationCandidates : undefined,
  };
};

/**
 * 서버가 고른 사람을 칸 값으로 바꾼다. 바꿀 것이 없으면 null.
 * fillEmptyOnly면 비어 있는 지정 단계·회람만 채운다.
 */
export const applyPeopleDraft = (
  field: TAltFormField,
  value: any,
  draft: TPeopleDraft,
  ctx: TPeopleContext,
  fillEmptyOnly = false
): unknown | null => {
  const wantCirculation = uniqueApproverList(draft.circulation);
  if (field.type === "circulation") {
    if (getCirculationConfig(field).mode !== "pick" || !wantCirculation.length) return null;
    if (fillEmptyOnly && Array.isArray(value) && value.length) return null;
    return wantCirculation;
  }
  if (field.type !== "approval") return null;
  const lineSteps = getEffectiveApprovalLineSteps(field, value);
  const pickCount = lineSteps.filter((s) => s.mode === "pick").length;
  const picks = approvalPicks(value, lineSteps);
  let changed = false;
  for (const step of draft.steps || []) {
    const idx = Number(step.no) - 1;
    if (!(idx >= 0 && idx < pickCount) || !step.approver?.userId) continue;
    if (fillEmptyOnly && picks[idx]) continue;
    if (picks[idx]?.userId === step.approver.userId) continue;
    picks[idx] = step.approver;
    changed = true;
  }
  let circulation = nestedCirculationUsers(field, value, ctx.nestedCirculation);
  const canPickCirculation =
    ctx.nestedCirculation && getApprovalCirculation(field).mode === "pick";
  if (canPickCirculation && wantCirculation.length && !(fillEmptyOnly && circulation.length)) {
    changed = changed || JSON.stringify(circulation) !== JSON.stringify(wantCirculation);
    circulation = wantCirculation;
  }
  if (!changed) return null;
  return buildApprovalFromPicks(lineSteps, picks, circulation, {
    lineSource: value?.lineSource,
    nestedCirculation: ctx.nestedCirculation,
  });
};

/** 미리보기 한 줄: 「부장 · 관리자뮤즈」, 「회람 · 관리자뮤즈」 */
export const formatPeopleDraft = (draft: TPeopleDraft) => {
  const lines = (draft.steps || []).map(
    (s) => `${shownStepLabel(s.label) || `${s.no}번째 지정 단계`} · ${nameOf(s.approver)}`
  );
  const circ = (draft.circulation || []).map(nameOf).filter(Boolean);
  if (circ.length) lines.push(`회람 · ${circ.join(", ")}`);
  return lines.join("\n");
};
