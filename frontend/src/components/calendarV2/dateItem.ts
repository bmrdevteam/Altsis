import { formatLongDay } from "i18n/format";
import { allDayKey, dayStartInstant, instantDayKey, textDayKey, todayKey } from "./calendarTime";

export type TDay = "일" | "월" | "화" | "수" | "목" | "금" | "토";
export const DayList: TDay[] = ["일", "월", "화", "수", "목", "금", "토"];

const DAY_MS = 1000 * 60 * 60 * 24;

/**
 * 달력의 하루(연·월·일). 시간대가 없다 — 순간이나 글에서 만들 때만 화면 시각으로 읽는다(calendarTime.ts).
 * 날짜 셈(며칠 뒤, 요일)은 UTC 칸으로 해서 브라우저 시간대와 상관없다.
 */
export class DateItem {
  public yyyy: number;
  public mm: number;
  public dd: number;
  public text: string;

  /**
   * date: 순간 → 그 순간의 화면 날짜. allDay: Date에 담긴 날짜(종일 일정). fields: 연·월·일(넘치면 넘겨 센다).
   * text: 화면이 만든 날짜 글. 아무것도 없으면 오늘.
   */
  constructor(props: {
    date?: Date;
    allDay?: Date;
    fields?: { yyyy: number; mm: number; dd: number };
    text?: string;
  }) {
    const fields = props.fields ?? keyFields(dayKeyOf(props));
    const day = new Date(Date.UTC(fields.yyyy, fields.mm - 1, fields.dd));

    this.yyyy = day.getUTCFullYear();
    this.mm = day.getUTCMonth() + 1;
    this.dd = day.getUTCDate();

    this.text =
      this.yyyy +
      "-" +
      (this.mm >= 10 ? this.mm : "0" + this.mm) +
      "-" +
      (this.dd >= 10 ? this.dd : "0" + this.dd);
  }

  /** 날짜를 하루 단위 수로(날짜 사이의 차를 셀 때) */
  private dayNumber() {
    return Date.UTC(this.yyyy, this.mm - 1, this.dd) / DAY_MS;
  }

  /** 요일 0(일)~6(토) */
  weekday() {
    return new Date(Date.UTC(this.yyyy, this.mm - 1, this.dd)).getUTCDay();
  }

  getDayString() {
    return DayList[this.weekday()];
  }

  getDaysBetween(dateItem: DateItem) {
    return Math.abs(this.dayNumber() - dateItem.dayNumber());
  }

  getDateItemsBetween(_dateItem: DateItem) {
    const dateItems: DateItem[] = [];
    for (
      let dateItem: DateItem = this.getDateItemAfter(0);
      dateItem.text <= _dateItem.text;
      dateItem = dateItem.getDateItemAfter(1)
    ) {
      dateItems.push(dateItem);
    }
    return dateItems;
  }

  getDateItemAfter(days: number) {
    return new DateItem({ fields: { yyyy: this.yyyy, mm: this.mm, dd: this.dd + days } });
  }

  getDateItemBefore(days: number) {
    return this.getDateItemAfter(-days);
  }

  /** 이 날이 화면 시각으로 시작하는 순간 */
  startInstant() {
    return dayStartInstant(this.text);
  }

  /** 날짜 글. 화면 언어를 따른다(한국어: 「2026년 12월 23일 수요일」). */
  formatText(opts: 1 | 2 | 3 | 4) {
    return formatLongDay(
      { year: this.yyyy, month: this.mm, day: this.dd },
      (["y", "ym", "ymd", "ymdw"] as const)[opts - 1]
    );
  }
}

const dayKeyOf = (props: { date?: Date; allDay?: Date; text?: string }) => {
  if (props.date) return instantDayKey(props.date);
  if (props.allDay) return allDayKey(props.allDay);
  if (props.text) return textDayKey(props.text);
  return todayKey();
};

const keyFields = (dayKey: string) => {
  const [yyyy, mm, dd] = dayKey.split("-").map(Number);
  return { yyyy, mm, dd };
};
