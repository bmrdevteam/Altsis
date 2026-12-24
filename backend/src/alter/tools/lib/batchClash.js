/**
 * 한 확인 카드에 함께 담긴 일정끼리의 겹침(#763).
 * 쓰기 도구의 겹침 검사(timeClash)는 이미 저장된 일정만 본다. "회의 A 10시, 회의 B 10시 반 둘 다 넣어 줘"처럼
 * 같은 카드에서 함께 저장할 일정끼리 겹치면 두 항목 모두 "겹치는 다른 일정은 없습니다"라고 적혔다.
 * 각 도구가 저장 뒤 차지할 시간(span)을 내고, 카드를 합칠 때 여기서 서로 비교해 그 문장을 고친다.
 * 같은 시간에 두 반을 합치는 것처럼 일부러 겹치게 하는 일도 있으므로 알리기만 하고 저장은 막지 않는다.
 */

import { NO_CLASH } from "./timeClash.js";
import { seoulParts } from "./wallTime.js";
import { rememberJoined, saidOf, saidPartsWithout, sayAs } from "../../core/say.js";

const SHOWN = 3;

const range = (span) => {
  if (!span || span.isAllDay === true) return null;
  const from = new Date(span.start).getTime();
  const to = new Date(span.end).getTime();
  return Number.isFinite(from) && Number.isFinite(to) && to > from ? { from, to } : null;
};

/** 항목마다 같은 카드의 다른 항목 가운데 시간이 겹치는 것의 span 목록. 같은 일정을 두 번 다루는 항목은 서로 비교하지 않는다. */
export const batchOverlaps = (items = []) =>
  items.map((item, i) => {
    const mine = range(item?.span);
    if (!mine) return [];
    return items
      .filter((other, j) => j !== i)
      .filter((other) => !(item.span.eventId && other?.span?.eventId && String(item.span.eventId) === String(other.span.eventId)))
      .map((other) => other?.span)
      .filter((span) => {
        const theirs = range(span);
        return theirs && theirs.from < mine.to && mine.from < theirs.to;
      });
  });

/** 겹치는 항목을 적는 한 문장. 없으면 "". */
export const batchClashLine = (spans = [], at = undefined) => {
  if (!spans.length) return "";
  const shown = spans.slice(0, SHOWN).map((span) => {
    const title = String(span.title || "일정").slice(0, 40);
    return `「${title}」(${seoulParts(new Date(span.start), at).time}~${seoulParts(new Date(span.end), at).time})`;
  });
  const rest = spans.length > SHOWN ? ` 외 ${spans.length - SHOWN}건` : "";
  const text = ` 이 카드에 함께 담긴 일정과 시간이 겹칩니다: ${shown.join(", ")}${rest}.`;
  return sayAs(text, rest ? "say.note.batchClashMore" : "say.note.batchClash", { list: shown.join(", "), ...(rest ? { n: spans.length - SHOWN } : {}) }).text;
};

const rewrite = (text, line, { trim = false } = {}) => {
  const base = String(text || "");
  const cleared = trim ? base.replace(NO_CLASH.trim(), "").trim() : base.replace(NO_CLASH, "").trimEnd();
  const out = trim ? `${cleared}${line}`.trim() : `${cleared}${line}`;
  // 고쳐 쓴 글의 종류: 원래 조각에서 「겹치는 일정 없음」을 빼고 겹침 조각을 잇는다(글은 위 그대로).
  rememberJoined(out, saidPartsWithout(base, "say.note.noClash"), saidOf(line));
  return out;
};

/**
 * 카드에 보일 항목. 겹치는 항목이 있으면 "겹치는 다른 일정은 없습니다"를 빼고 겹침 문장을 붙인다.
 * 원래 항목은 바꾸지 않는다(다음 쓰기를 합칠 때 다시 계산한다).
 */
export const withBatchClashes = (items = [], at = undefined) => {
  const overlaps = batchOverlaps(items);
  return items.map((item, i) => {
    const line = batchClashLine(overlaps[i], at);
    if (!line) return item;
    return {
      ...item,
      summary: rewrite(item.summary, line),
      ...(item.card ? { card: { ...item.card, note: rewrite(item.card.note, line, { trim: true }) } } : {}),
    };
  });
};
