/**
 * 꾸러미 화면(#2791)이 쓰는 셈: 담긴 것을 갈래로 묶고, 계획·결과의 줄을 세고, 문구를 고른다.
 * 화면 없이 시험할 수 있게 따로 둔다.
 */
import i18n from "i18n";
import {
  PACK_PARTS,
  TPackPart,
  TPackPayload,
  TPackPlan,
  TPackPlanItem,
  TTemplatePreviewRow,
} from "types/template";

/** 한 갈래에 담긴 것의 이름들 */
export type TPackGroup = { part: TPackPart; names: string[] };

/** 계획의 줄은 add·skip, 결과의 줄은 done·skipped·failed·pending */
export type TPackItemState =
  "add" | "skip" | "done" | "skipped" | "failed" | "pending";

const PACK_STATES: TPackItemState[] = [
  "add",
  "skip",
  "done",
  "skipped",
  "failed",
  "pending",
];

/** 꾸러미 본문에 담긴 것을 갈래마다. 빈 갈래는 뺀다. 순서는 들어가는 순서다. */
export const packGroups = (payload: TPackPayload | undefined): TPackGroup[] => {
  const forms = payload?.forms ?? [];
  const titlesOf = (type: string) =>
    forms.filter((form) => form.type === type).map((form) => form.title);
  const names: Record<TPackPart, string[]> = {
    formArchive: (payload?.formArchive ?? []).map((item) => item.label),
    formEvaluation: (payload?.formEvaluation ?? []).map((item) => item.label),
    timetable: titlesOf("timetable"),
    syllabus: titlesOf("syllabus"),
    print: titlesOf("print"),
  };
  return PACK_PARTS.map((part) => ({ part, names: names[part] })).filter(
    (group) => group.names.length > 0,
  );
};

/** 낱개 양식이 담기는 갈래: 수보다 이름이 뜻이 있다 */
const FORM_PARTS: readonly TPackPart[] = ["timetable", "syllabus", "print"];

/**
 * 꾸러미에 담긴 것 한 줄 요약(#2813): 「기록 양식 11 · 평가 항목 4 · 시간표 · 강의계획서 · 생활기록부」.
 * 기록 양식·평가 항목은 수를, 관리자 양식은 이름을 적는다.
 */
export const packContentsLine = (payload: TPackPayload | undefined): string =>
  packGroups(payload)
    .flatMap((group) =>
      FORM_PARTS.includes(group.part)
        ? group.names
        : [
            `${i18n.t(`common:template.pack.part.${group.part}`)} ${group.names.length}`,
          ],
    )
    .join(" · ");

/** 카드의 작은 미리 보기에 쓸 줄(#2813): 갈래마다 이름과 담긴 수 */
export const packPeekRows = (
  payload: TPackPayload | undefined,
): TTemplatePreviewRow[] =>
  packGroups(payload).map((group) => ({
    key: group.part,
    label: i18n.t(`common:template.pack.part.${group.part}`),
    meta: String(group.names.length),
  }));

/** 「학기에 지정」 줄인지 */
export const isSeasonAssign = (item: TPackPlanItem) =>
  item.part === "seasonTimetable" || item.part === "seasonSyllabus";

/** 그 줄이 보일 갈래. 학기에 지정하는 줄은 그 양식의 갈래 아래에 둔다. */
export const packGroupOf = (item: TPackPlanItem): TPackPart =>
  item.part === "seasonTimetable"
    ? "timetable"
    : item.part === "seasonSyllabus"
      ? "syllabus"
      : item.part;

export const packItemState = (item: TPackPlanItem): TPackItemState =>
  item.status ?? item.action;

export const packCounts = (
  items: TPackPlanItem[],
): Record<TPackItemState, number> => {
  const counts = Object.fromEntries(
    PACK_STATES.map((state) => [state, 0]),
  ) as Record<TPackItemState, number>;
  items.forEach((item) => {
    counts[packItemState(item)] += 1;
  });
  return counts;
};

/** 적용한 결과인지(미리 보기에는 complete가 없다) */
export const isPackResult = (plan: TPackPlan | null | undefined) =>
  typeof plan?.complete === "boolean";

/**
 * 한 줄 요약. 미리 보기면 「들어갈 것 9 · 건너뛸 것 3」,
 * 결과면 「들어간 것 9 · 건너뛴 것 3」에 실패했으면 「실패 1 · 남은 것 2」가 붙는다.
 */
export const packSummary = (plan: TPackPlan): string => {
  const counts = packCounts(plan.items);
  const say = (key: TPackItemState, n: number) =>
    i18n.t(`common:template.pack.sum.${key}`, { n });
  if (!isPackResult(plan))
    return [say("add", counts.add), say("skip", counts.skip)].join(" · ");
  return [
    say("done", counts.done),
    say("skipped", counts.skipped),
    ...(counts.failed > 0 ? [say("failed", counts.failed)] : []),
    ...(counts.pending > 0 ? [say("pending", counts.pending)] : []),
  ].join(" · ");
};

/**
 * 「적용」을 누를 수 있는지: 미리 보기에 들어갈 것이 있거나, 실패한 결과라 다시 해 볼 것이 남았을 때.
 */
export const packCanApply = (plan: TPackPlan | null | undefined) => {
  if (!plan) return false;
  const counts = packCounts(plan.items);
  return counts.add + counts.failed + counts.pending > 0;
};

/** 줄 끝에 붙는 글: 상태와, 건너뛰었으면 그 까닭. 예) 「건너뜀 · 이미 있음」 */
export const packItemNote = (item: TPackPlanItem): string => {
  const state = i18n.t(`common:template.pack.state.${packItemState(item)}`);
  return item.reason && item.action === "skip"
    ? `${state} · ${i18n.t(`common:template.pack.reason.${item.reason}`)}`
    : state;
};
