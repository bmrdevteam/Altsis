/**
 * @file 템플릿의 특징(#2813): 본문에서 계산한다(따로 저장하지 않는다).
 * 목록의 본문 조각(peek)과 내용 보기의 본문(payload) 어느 쪽을 줘도 같은 결과가 나온다 —
 * 여기서 읽는 칸은 서버가 조각에 싣는 칸(services/templates.js의 PEEK_PATHS)뿐이어야 한다.
 * 지금은 보드 활동만 특징이 있다(관리자 양식·꾸러미는 빈 목록). 화면 없이 시험할 수 있게 따로 둔다.
 */
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import { weekdayLabel } from "i18n/format";
import { TTemplateKind, TTemplateTrait } from "types/template";

const listOf = (value: unknown): any[] => (Array.isArray(value) ? value : []);
const labelOf = (field: any) => String(field?.label || "").trim();
const join = (texts: string[]) => texts.filter(Boolean).join(" · ");

/** 요일 번호(0=일 … 6=토)를 월요일부터 놓은 이름으로. 틀린 값과 겹친 값은 뺀다 */
const weekdayNames = (days: unknown): string =>
  join(
    [1, 2, 3, 4, 5, 6, 0]
      .filter((day) => listOf(days).includes(day))
      .map(weekdayLabel),
  );

const boardActivityTraits = (payload: any): TTemplateTrait[] => {
  const fields = listOf(payload?.fields);
  const settings = payload?.settings || {};
  const traits: TTemplateTrait[] = [];

  // 결재: 결재 칸이 여럿이면 가장 긴 결재선을 적는다
  const lines = fields
    .map((field) => listOf(field?.approvalLine?.steps))
    .sort((a, b) => b.length - a.length);
  if (lines[0]?.length > 0) {
    const steps = [...lines[0]].sort(
      (a, b) => (Number(a?.order) || 0) - (Number(b?.order) || 0),
    );
    traits.push({
      key: "approval",
      chip: true,
      n: steps.length,
      detail: join(steps.map(labelOf)),
    });
  }

  const guarded = fields.filter((field) => field?.duplicateCheck?.enabled);
  if (guarded.length > 0)
    traits.push({
      key: "duplicate",
      chip: true,
      detail: join(guarded.map(labelOf)),
    });

  const rubrics = listOf(payload?.rubrics);
  if (rubrics.length > 0)
    traits.push({
      key: "rubric",
      chip: true,
      n: rubrics.length,
      detail: join(rubrics.map((rubric) => String(rubric?.title || "").trim())),
    });

  if (fields.some((field) => field?.type === "aiChat"))
    traits.push({ key: "aiChat", chip: true });
  if (fields.some((field) => field?.type === "docResponse"))
    traits.push({ key: "doc", chip: true });

  // 매주 반복: 요일마다 회차가 열리는 활동. 그 요일이 곧 받는 요일이다
  const schedule = settings.weekdaySchedule;
  if (schedule?.enabled)
    traits.push({
      key: "weekly",
      chip: true,
      detail: weekdayNames(schedule.daysOfWeek),
    });
  else {
    // 받는 요일: 날짜 칸이 받는 요일을 좁혀 둔 것
    const days = fields.flatMap((field) =>
      listOf(field?.validation?.allowedDays),
    );
    if (days.length > 0)
      traits.push({ key: "weekdays", chip: false, detail: weekdayNames(days) });
  }

  if (settings.allowResubmit) traits.push({ key: "resubmit", chip: false });
  if (settings.shareResponses) traits.push({ key: "shared", chip: false });
  return traits;
};

/** 본문(또는 본문 조각)에서 특징을 계산한다. 켜진 것만 나온다 */
export const templateTraits = (
  kind: TTemplateKind,
  payload: unknown,
): TTemplateTrait[] =>
  kind === "boardActivity" ? boardActivityTraits(payload) : [];

/** 카드에 보이는 표시의 글: 「결재 2단계」 「겹침 방지」 「채점 기준표 2개」 … */
export const traitChipLabel = (trait: TTemplateTrait): string =>
  trait.n === undefined
    ? i18n.t(
        `common:template.trait.${trait.key}` as "common:template.trait.duplicate",
      )
    : i18n.t(
        `common:${countKey(`template.trait.${trait.key}` as "template.trait.approval", trait.n)}`,
        { n: trait.n },
      );

/** 설정 요약의 이름: 「결재 단계」 「겹침 방지」 「받는 요일」 … */
export const traitSettingName = (trait: TTemplateTrait): string =>
  i18n.t(`common:template.setting.${trait.key}`);
