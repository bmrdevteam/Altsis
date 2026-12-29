import i18n from "i18n";
import { weekdayLabel } from "i18n/format";

/** 「요일마다」 회차 이름: 「1회차 · 월 12/7 · 마감 수 18:00」. 요일은 0=일. */
export const occurrenceLabel = (index: number, startDow: number, date: string, endDow: number, time: string): string =>
  i18n.t("forms:occurrence.label", { n: index, startDow: weekdayLabel(startDow), date, endDow: weekdayLabel(endDow), time });
