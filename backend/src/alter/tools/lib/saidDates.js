/**
 * 사용자가 말한 날짜가 기안에 없으면 한 번 돌려보낸다(2026-12-26 forms tf-recalc: 「2027년 7월 14일 특강 운영 기안」에
 * 일시를 「추후 안내」로 비우고, 답에서는 일시를 말씀하지 않으셨다고 했다). 달과 날로만 견주어 적는 꼴은 묻지 않는다.
 */
import { dateKeysIn } from "../../core/draftChecks.js";
import { koWeekday } from "../../core/koDates.js";

const MONTH = "월";
/** 앞에 붙은 해를 떼어 「2027. 7. 14.」의 27과 7을 달과 날로 읽지 않게 한다. */
const daysIn = (text) => dateKeysIn(String(text || "").replace(/\d{4}\D{1,3}(?=\d)/g, ""));

const label = (keys) => keys.map((key) => `${key.split("-").join(`${MONTH} `)}일`).join(", ");

const DRAFTED = "기안일";
/** 「기안일」이라고 적은 줄들(그 말부터 끝까지). 날짜가 없는 줄은 뺀다. */
const draftedLines = (text) => String(text || "").split("\n").filter((line) => line.includes(DRAFTED)).map((line) => line.slice(line.indexOf(DRAFTED))).filter((line) => daysIn(line).size);
/** 기안일을 행사 「일시」로 적거나, 오늘로 채워지는 시행일 칸에 들어간다며 본문에서 뺐다(2026-12-29 #2847 48~50묶음). */
const draftedHint = (text) =>
  draftedLines(text).length ? " 사용자가 「기안일」이라고 한 날은 본문에 「기안일: (그 날짜와 요일)」 꼴의 줄로 적으세요. 일시로 바꾸지 말고 어느 날인지 묻지도 마세요. 시행일 칸은 오늘 날짜로 채워지니 거기에 들어간다고 하지 마세요." : "";

const DELIVERY = "납품";
/** 납품일은 올려 달라는 기한이 아니라 산 물건이 들어올 날이다. 답에는 적었다면서 카드 어느 칸에도 없었다(2026-12-28 chain ch-01a). */
const deliveryHint = (text) =>
  String(text || "").includes(DELIVERY) ? " 납품 날짜는 결재자가 볼 기안의 내용입니다. 날짜 칸이 없는 양식이면 품목이나 내용 칸의 끝에 「납품 기한: (해·날짜·요일)까지」로 꼭 적으세요. 칸에 적지 않고 답에만 적으면 결재자는 보지 못합니다." : "";

/** 턴 앞에 미리 알리는 한 줄. 되돌려 보내면 모델을 한 번 더 부르고, 어느 날인지 묻고 끝내기도 했다(forms 9차 tf-recalc). 없으면 "". */
export const saidDatesNote = (message) => {
  const said = missingSaidDates(message, "");
  return said.length ? `사용자가 적은 날짜 ${label(said)}: 행사·운영·구입하는 날로 보고 본문의 일시에 해와 요일까지 넣으세요(올려 달라는 기한이면 빼세요). 어느 날인지 묻지 말고, 사용자 말에 어느 날인지 드러나지 않으면 그렇게 보았다고 답에 한 줄로 밝히세요.${draftedHint(message)}${deliveryHint(message)}` : "";
};

/** 이번 말에 「7월 14일」·「2027-07-14」로 적은 날짜 가운데 쓴 글에 없는 것(달-날). */
export const missingSaidDates = (message, written) => {
  const said = String(message || "");
  const flat = said.replace(/\s+/g, "");
  const has = daysIn(written);
  return [...daysIn(said)].filter((key) => {
    const [month, day] = key.split("-");
    const iso = `-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    return (flat.includes(`${month}${MONTH}${day}`) || flat.includes(iso)) && !has.has(key);
  });
};

/**
 * 앞에서 정한 기안일. 고쳐 달라는 말에는 다시 적지 않으니, 본문에서 빠진 채 답은 「그대로 두었다」고 했다(2026-12-28 forms 16차 tf-cancel-fix).
 * 이번 말에 기안일을 새로 적었으면 "".
 */
export const heldDraftDay = (message, heard) => {
  if (draftedLines(message).length) return "";
  const [key] = daysIn(draftedLines(heard).pop() || "");
  return key || "";
};

/** 「기안일은 2027년 10월 18일(월)」처럼 말 바로 뒤에 해까지 적은 날짜. */
const FULL_DAY = /^\D{0,8}(\d{4})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})/;
/**
 * 본문 첫 줄에 둘 「기안일: 2027. 10. 18.(월)」. 안내하고 한 번 되돌려도 「기안일로만 넣었고 본문에는 넣지 않았다」며 빠뜨려(2026-12-29 #2847 50·52·53묶음)
 * 코드가 넣는다. 이번 말에 기안일이 있으면 그 말만 본다(빼 달라는 말에 앞 날짜를 되살리지 않게). 없으면 "".
 */
export const draftDayLine = (message, heard) => {
  const said = String(message || "").includes(DRAFTED) ? message : heard;
  const [, year, month, day] = FULL_DAY.exec(draftedLines(said).pop() || "") || [];
  const at = Date.UTC(Number(year), Number(month) - 1, Number(day));
  return year && new Date(at).getUTCDate() === Number(day) ? `${DRAFTED}: ${year}. ${Number(month)}. ${Number(day)}.(${koWeekday(at)})` : "";
};
const BODY = "본문";
/** 문서의 어느 자리에도 그 날이 없으면 본문 앞에 붙인 자리 값들. 카드에 보인 그대로 저장되게 채울 값 자체를 바꾼다. */
export const withDraftDay = (slots, line) => {
  const [key] = line ? daysIn(line) : [];
  if (!key || !slots?.length || daysIn(slots.map((one) => one.value).join("\n")).has(key)) return slots;
  const named = slots.findIndex((one) => one.slot.includes(BODY));
  // 자리를 이름 대신 번호로 적었으면 가장 긴 글이 본문이다.
  const longest = slots.reduce((best, one, i) => (/^\d+$/.test(one.slot) && one.value.length > (slots[best]?.value.length ?? 0) ? i : best), -1);
  const at = named >= 0 ? named : longest;
  return slots.map((one, i) => (i === at ? { ...one, value: `${line}\n${one.value}` } : one));
};

/** 돌려보낼 결과. 없거나 이번 턴에 이미 한 번 물었으면 null. */
export const saidDatesFirst = (ctx, written) => {
  const missing = ctx.turnFacts && !ctx.turnFacts.saidDatesAsked && !ctx.turnFacts.formalCard ? missingSaidDates(ctx.userMessage ?? ctx.message, written) : [];
  const held = ctx.turnFacts && !ctx.turnFacts.saidDatesAsked ? heldDraftDay(ctx.userMessage ?? ctx.message, ctx.heard) : "";
  if (!missing.length && held && !daysIn(written).has(held)) {
    ctx.turnFacts.saidDatesAsked = true;
    const kept = `앞에서 정한 기안일이 고친 기안의 본문에서 빠졌습니다: ${label([held])}. 묻지 말고 지금 같은 도구를 다시 부르세요: 앞 기안에 있던 줄 그대로 본문에 다시 넣습니다. 사용자가 이번 말에 기안일을 빼라고 했으면 같은 값으로 부릅니다.`;
    return { summary: kept, error: kept, redo: true };
  }
  if (!missing.length) return null;
  ctx.turnFacts.saidDatesAsked = true;
  const note = `사용자가 이번 말에 적은 날짜가 기안에 없습니다: ${label(missing)}. 사용자에게 묻지 말고 지금 같은 도구를 다시 부르세요: 행사·운영·구입하는 날로 보고 본문의 일시에 해와 요일까지 넣고, 올려 달라는 기한처럼 적을 날짜가 아니면 같은 값으로 부릅니다. 날짜를 듣지 못했다고 하지 마세요.${draftedHint(ctx.userMessage ?? ctx.message)}${deliveryHint(ctx.userMessage ?? ctx.message)}`;
  return { summary: note, error: note, redo: true };
};
