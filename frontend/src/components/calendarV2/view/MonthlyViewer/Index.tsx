import i18n from "i18n";
import { formatLongDay, weekdayLabel } from "i18n/format";
import React, { useEffect, useMemo, useRef } from "react";
import style from "./style.module.scss";

import { todayKey } from "../../calendarTime";
import { pressProps } from "utils/pressProps";
import { findScrollParent } from "utils/scrollParent";

import {
  DateItem,
  EventItem,
  resolveEventColor,
  computeSpanningEvents,
  isMultiDay,
} from "components/calendarV2/calendarData";

type Props = {
  year: number;
  month: number;
  eventMap?: Map<string, EventItem[]>;
  onClickEvent: any;
  onClickCreate?: (date: string) => void;
  customCategoryColors?: Record<string, string>;
};

const SPAN_HEIGHT = 20;

const addLabel = (dateText: string) => {
  const [year, month, day] = dateText.split("-").map(Number);
  return `${formatLongDay({ year, month, day }, "mdw")} ${i18n.t("common:cal.addEvent")}`;
};

const MonthlyView = (props: Props) => {
  const todayString = todayKey();

  const curMonthStartDateItem = new DateItem({
    fields: {
      yyyy: props.year,
      mm: props.month,
      dd: 1,
    },
  });

  const curMonthEndDateItem = new DateItem({
    fields: {
      yyyy: props.year,
      mm: props.month + 1,
      dd: 0,
    },
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  // 주 보기에서 내려가 있던 달력 상자를 맨 위로 (바깥 화면은 움직이지 않는다)
  useEffect(() => {
    if (!scrollRef.current) return;
    findScrollParent(scrollRef.current)?.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const dateKeys = Array.from(props.eventMap?.keys() ?? []);

  // Group dates into weeks (rows of 7)
  const weeks: string[][] = useMemo(() => {
    const result: string[][] = [];
    for (let i = 0; i < dateKeys.length; i += 7) {
      result.push(dateKeys.slice(i, i + 7));
    }
    return result;
  }, [dateKeys.length, dateKeys[0], dateKeys[dateKeys.length - 1]]);

  // Pre-compute spanning events for all weeks at once
  const weekSpans = useMemo(() => {
    return weeks.map((weekDates) =>
      computeSpanningEvents(weekDates, props.eventMap ?? new Map())
    );
  }, [weeks, props.eventMap]);

  return (
    <div className={style.viewer} ref={scrollRef}>
      <div className={style.days}>
        {[0, 1, 2, 3, 4, 5, 6].map((day) => (
          <div className={style.day} key={day}>{weekdayLabel(day)}</div>
        ))}
      </div>
      <div className={style.weeks}>
        {weeks.map((weekDates, weekIdx) => {
          const { spans, colLanes } = weekSpans[weekIdx];

          return (
            <div key={weekIdx} className={style.weekRow}>
              {/* Date cells */}
              <div className={style.weekGrid}>
                {weekDates.map((dateText, col) => {
                  const isCurrent =
                    dateText >= curMonthStartDateItem.text &&
                    dateText <= curMonthEndDateItem.text;
                  const singleEvents = (
                    props.eventMap?.get(dateText) ?? []
                  )
                    .filter((e) => !isMultiDay(e))
                    .sort((a, b) => {
                      // All-day events first, then by start time
                      if (a.isAllday && !b.isAllday) return -1;
                      if (!a.isAllday && b.isAllday) return 1;
                      return a.startTimeText.localeCompare(b.startTimeText);
                    });

                  return (
                    <div
                      key={col}
                      className={`${style.cell} ${
                        isCurrent ? style.current : ""
                      }`}
                      data-value={dateText}
                      onClick={() => props.onClickCreate?.(dateText)}
                    >
                      <div
                        className={`${style.date} ${
                          todayString === dateText ? style.today : ""
                        }`}
                        {...(props.onClickCreate && {
                          ...pressProps(() => props.onClickCreate?.(dateText)),
                          "aria-label": addLabel(dateText),
                        })}
                      >
                        {dateText.split("-")[2]}
                      </div>
                      {colLanes[col] > 0 && (
                        <div
                          className={style.spanSpacer}
                          style={{ height: `${colLanes[col] * SPAN_HEIGHT}px` }}
                        />
                      )}
                      <div className={style.itemList}>
                        {singleEvents.map((item, itemIdx) => {
                          const color = resolveEventColor(item, props.customCategoryColors);
                          return (
                            <div
                              className={style.item}
                              key={itemIdx}
                              style={{
                                borderLeft: `3px solid ${color}`,
                                paddingLeft: "4px",
                              }}
                              {...pressProps(() => props.onClickEvent(item))}
                            >
                              {item.title}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              {/* Spanning events overlay */}
              {spans.map((span, spanIdx) => {
                const color = resolveEventColor(span.event, props.customCategoryColors);
                const { isContinued, isContinuing } = span;
                const colsInSpan = span.endCol - span.startCol + 1;

                return (
                  <div
                    key={spanIdx}
                    className={style.spanningEvent}
                    style={{
                      left: `calc(${span.startCol} / 7 * 100%${
                        isContinued ? "" : " + 2px"
                      })`,
                      width: `calc(${colsInSpan} / 7 * 100%${
                        isContinued ? "" : " - 2px"
                      }${isContinuing ? "" : " - 2px"})`,
                      top: `${28 + span.lane * SPAN_HEIGHT}px`,
                      backgroundColor: `${color}30`,
                      borderLeft: isContinued
                        ? "none"
                        : `3px solid ${color}`,
                      borderRadius: `${isContinued ? "0" : "3px"} ${
                        isContinuing ? "0" : "3px"
                      } ${isContinuing ? "0" : "3px"} ${
                        isContinued ? "0" : "3px"
                      }`,
                    }}
                    {...pressProps(() => props.onClickEvent(span.event))}
                  >
                    {span.event.title}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default MonthlyView;
