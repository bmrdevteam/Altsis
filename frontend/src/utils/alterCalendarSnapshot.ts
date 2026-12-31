/** 캘린더 화면의 일정을 Alter 챗봇이 읽을 글로 바꾼다(다른 화면의 것은 utils/alterChatSnapshot.ts). */
import { screenClock, screenDateOnlyKey, screenDayKey } from "i18n/schoolTime";
import { clipText, finalizeChatSnapshot, type TAlterChatSnapshot } from "utils/alterChatSnapshot";

const eventStartMs = (e: any): number => {
  const raw = e?.startDate || e?.start || e?.endDate || e?.end;
  if (!raw) return Number.POSITIVE_INFINITY;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
};

const eventEndMs = (e: any): number => {
  const raw = e?.endDate || e?.end || e?.startDate || e?.start;
  if (!raw) return Number.NEGATIVE_INFINITY;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
};

const isClassSourceType = (sourceType: unknown): boolean => {
  const t = String(sourceType || "");
  return t === "enrollment" || t === "syllabus";
};

const eventOverlapsRange = (
  e: any,
  visibleStart?: string,
  visibleEnd?: string
): boolean => {
  if (!visibleStart && !visibleEnd) return true;
  const startBound = visibleStart
    ? new Date(visibleStart).getTime()
    : Number.NEGATIVE_INFINITY;
  const endBound = visibleEnd
    ? new Date(visibleEnd).getTime()
    : Number.POSITIVE_INFINITY;
  if (!Number.isFinite(startBound) && !Number.isFinite(endBound)) return true;
  const eStart = eventStartMs(e);
  const eEnd = eventEndMs(e);
  if (!Number.isFinite(eStart) && !Number.isFinite(eEnd)) return true;
  return eStart <= endBound && eEnd >= startBound;
};

/** 일정의 시작·끝을 화면에 보이는 날짜와 시각으로 적는다. 저장된 UTC 글을 그대로 보내 Alter가 종일 일정을 「09:00」으로 읽었다(2026-12-31 피클 132묶음). */
const eventTimeText = (e: any, raw: unknown): string => {
  if (!raw) return "";
  const at = new Date(raw as string);
  if (!Number.isFinite(at.getTime())) return String(raw).slice(0, 32);
  return e?.isAllDay ? `${screenDateOnlyKey(at)} 종일` : `${screenDayKey(at)} ${screenClock(at)}`;
};

/**
 * 캘린더 이벤트 목록 → chat 스냅샷
 * @description 가시 기간으로 거른 뒤 수업(enrollment/syllabus)을 앞에 두고 상한을 적용한다.
 */
export const buildCalendarEventsChatSnapshot = (
  events: any[],
  opts: {
    label?: string;
    rangeLabel?: string;
    visibleStart?: string;
    visibleEnd?: string;
    dataExpand?: boolean;
  } = {}
): TAlterChatSnapshot => {
  const list = Array.isArray(events) ? events : [];
  const visible = list.filter((e) =>
    eventOverlapsRange(e, opts.visibleStart, opts.visibleEnd)
  );
  visible.sort((a, b) => {
    const classDiff =
      Number(isClassSourceType(b?.sourceType)) -
      Number(isClassSourceType(a?.sourceType));
    if (classDiff !== 0) return classDiff;
    return eventStartMs(a) - eventStartMs(b);
  });

  const items = visible.map((e) => {
    const fields: Record<string, string> = {};
    const start = eventTimeText(e, e?.startDate || e?.start);
    const end = eventTimeText(e, e?.endDate || e?.end);
    if (start) fields["시작"] = start;
    if (end) fields["종료"] = end;
    if (e?.scope) fields["범위"] = String(e.scope);
    if (e?.sourceType) fields["출처"] = String(e.sourceType);
    if (e?.description)
      fields["설명"] = clipText(e.description, 200);
    return {
      title: String(e?.title || e?.name || "(일정 없음)"),
      fields,
    };
  });
  const range = opts.rangeLabel ? ` · ${opts.rangeLabel}` : "";
  return finalizeChatSnapshot(
    {
      summary: `${opts.label || "캘린더"}${range} — 가시 일정 ${visible.length}건. 달력의 일정만 있고 할 일·결재·과제는 들어 있지 않음`,
      items,
      totalCount: visible.length,
    },
    { dataExpand: opts.dataExpand }
  );
};
