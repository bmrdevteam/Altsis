/**
 * 사용자가 해 없이 준 날짜의 해를 초안이 지키게 한다. koDates.js의 날짜 꼴(WITH_DAY·NO_DAY)을 그대로 쓰고,
 * 요청 글을 읽어 「달-날 → 해」를 정하는 일과 초안의 해를 고치는 일만 여기에 둔다.
 */
import { NO_DAY, SHORT_NO_DAY, WITH_DAY, koWeekday, kstToday, resolveDate, yearBefore } from "./koDates.js";
import { yearSaidFor } from "./distantYear.js";
import { lastYearOf, recordedDays } from "./recordedDays.js";
import { plannedYear } from "./plannedYear.js";

const SPAN_RE = /(\d{1,2})\D{1,3}(\d{1,2})\D{0,9}~\s*(\d{1,2})(?=\D|$)/g;

/**
 * 적은 요일은 지난해에만 맞는데 다가올 그날이 더 가까운 날짜. 다가올 일의 요일을 잘못 적은 것인지 지난해 일을 적은 것인지 말만으로는 모른다.
 * 1월에 말한 「4월 10일 금요일」을 답은 2026년으로, 카드는 2027년(토)으로 적었다(#2847 154·155묶음). 해를 코드가 정하지 않고 글의 쓰임으로 정하게 한다.
 * @returns {Map<string, { past: number, coming: number }>} 「달-날」 → 두 날
 */
const SOON = 60 * 24 * 60 * 60 * 1000; // 이보다 가까운 앞날은 다가올 일의 요일을 잘못 적은 것으로 본다
const unsureDays = (request, today) => {
  const text = String(request || "");
  const recorded = recordedDays(text);
  const found = new Map();
  for (const { re, parts } of WITH_DAY) {
    for (const m of text.matchAll(re)) {
      const p = parts(m);
      const key = `${p.month}-${p.day}`;
      if (p.year || yearBefore(text, m.index) || recorded.has(key) || yearSaidFor([text], p.month, p.day)) continue;
      const coming = resolveDate({ ...p, weekday: m[6] }, today);
      if (coming == null || coming - today < SOON || koWeekday(coming) === m[6]) continue;
      const past = resolveDate({ ...p, year: new Date(coming).getUTCFullYear() - 1 }, today);
      if (past != null && koWeekday(past) === m[6]) found.set(key, { past, coming });
    }
  }
  return found;
};

/**
 * 요청 글에 해 없이 적힌 날짜(「1/30」, 「1월 30일」)의 해. 가장 가까운 해로 정하되 적은 요일이 다가올 해를 가리키면 그 해다(resolveDate). 「달-날」 → 해(같은 달·날이
 * 다른 해로 두 번 나오면 0). 분수처럼 보이는 M/D는 날짜 말(까지·시각)이 뒤따를 때만 날짜로 본다.
 * 같은 달·날을 해와 함께 적은 곳이 있으면 그 해이고, 다음 해 계획이면 다음 해다(plannedYear): 「2027년 5월 17일부터 7월 16일까지」의
 * 끝날을 가까운 해로 보아, 모델이 맞게 적은 「2027년 7월 16일」을 「2026년 7월 16일(목)」로 바꿨다(2026-12-28 #2847 32·33묶음).
 */
const givenYears = (request, today) => {
  const years = new Map();
  const text = String(request || "");
  const recorded = recordedDays(text);
  for (const form of [...WITH_DAY, ...NO_DAY, SHORT_NO_DAY]) {
    for (const m of text.matchAll(form.re)) {
      const p = form.parts(m);
      if (p.year || yearBefore(text, m.index) || (form.skip?.(m) && !form.dated?.([...m, m.index, text], text))) continue;
      const key = `${p.month}-${p.day}`;
      const weekday = WITH_DAY.includes(form) ? m[6] : "";
      if (!weekday && years.has(key)) continue; // 요일과 함께 적은 곳에서 정한 해를 따른다
      const said = yearSaidFor([text], p.month, p.day) || (!weekday && recorded.has(key) && lastYearOf(p, today)) || plannedYear({ text, said: "", ...p, weekday }, today);
      const t = resolveDate(said ? { ...p, year: said } : { ...p, weekday }, today);
      if (t == null) continue;
      const found = new Date(t).getUTCFullYear();
      const year = said && said !== found ? 0 : found; // 올해와 다음 해가 섞여 모르는 날짜는 그대로 둔다
      years.set(key, years.has(key) && years.get(key) !== year ? 0 : year);
    }
  }
  return years;
};

/**
 * 요일까지 적어 해가 하나로 정해지는 날짜(「1월 11일(월)」 → 2027). 읽은 자료를 옮기는 답과 턴 앞 줄은 이것만 쓴다:
 * 「1월 15일에 올린 글」은 지난 1월일 수 있어 가까운 해로 정하면 맞던 해를 틀리게 바꾼다.
 */
const provenYears = (request, today) => {
  const text = String(request || "");
  const years = new Map([...recordedDays(text)].map((key) => [key, lastYearOf({ month: Number(key.split("-")[0]), day: Number(key.split("-")[1]) }, today)]));
  const recorded = new Set(years.keys());
  const base = new Date(today).getUTCFullYear();
  const unsure = unsureDays(text, today);
  for (const { re, parts } of WITH_DAY) {
    for (const m of text.matchAll(re)) {
      const p = parts(m);
      if (p.year || yearBefore(text, m.index)) continue;
      const year = [base, base + 1, base - 1].find((y) => {
        const t = resolveDate({ ...p, year: y }, today);
        return t != null && koWeekday(t) === m[6];
      });
      const key = `${p.month}-${p.day}`;
      if (unsure.has(key)) continue;
      if (year) years.set(key, years.has(key) && !recorded.has(key) && years.get(key) !== year ? 0 : year);
    }
  }
  // 「1월 11일(월)~13일(수)」: 달 없이 적은 끝날과 사이 날도 같은 해다(2026-12-26 of-consult-schedule: 12·13일이 2026년으로 남음).
  for (const [, month, from, to] of text.matchAll(SPAN_RE)) {
    const year = years.get(`${Number(month)}-${Number(from)}`);
    for (let day = Number(from) + 1; year && day <= Math.min(Number(to), 31); day += 1) {
      if (!years.has(`${Number(month)}-${day}`)) years.set(`${Number(month)}-${day}`, year);
    }
  }
  return years;
};

const dayLabel = (t) => {
  const day = new Date(t);
  return `${day.getUTCFullYear()}년 ${day.getUTCMonth() + 1}월 ${day.getUTCDate()}일(${koWeekday(t)})`;
};

/**
 * 턴 앞 한 줄: 사용자가 해 없이 요일과 함께 준 날짜가 올해가 아니면 그 해를 알려 준다. 12월 말에 「1월 11일(월)」을 모델이 올해로 적어
 * 학부모께 보낼 안내의 날짜가 틀렸다(2026-12-26 office 측정). 없으면 "".
 */
export const givenYearsNote = (request, now = new Date(), zone = undefined) => {
  const today = kstToday(now, zone);
  const thisYear = new Date(today).getUTCFullYear();
  const recorded = recordedDays(request);
  const found = [...provenYears(request, today)].filter(([key, year]) => year && (year !== thisYear || recorded.has(key))).slice(0, 6);
  const label = ([key, year]) => {
    const [month, day] = key.split("-").map(Number);
    return dayLabel(Date.UTC(year, month - 1, day));
  };
  const lines = [...unsureDays(request, today).values()].slice(0, 3).map(({ past, coming }) => `요청의 날짜와 요일이 맞는 해는 지난해입니다(지난 그날: ${dayLabel(past)}, 다가올 그날: ${dayLabel(coming)}). 안내·계획처럼 앞으로 할 일이면 다가올 그날을 적고, 답에서 날짜와 요일 가운데 어느 쪽이 맞는지 확인해 달라고 합니다. 이미 있었던 일을 적는 글이면 지난 그날을 적습니다. 글과 답에 같은 날을 적습니다.`);
  if (found.length) lines.unshift(`요청에 해 없이 적힌 날짜의 해는 ${found.map(label).join(", ")}입니다. 해를 적을 때 이대로 쓰세요.`);
  return lines.join("\n");
};

/**
 * 턴 앞 한 줄: 사용자가 적은 날짜와 요일이 서로 맞지 않으면 실제 요일을 알려 준다. 문서의 요일은 저장 전에 코드가 고치지만(koDates.js
 * fixWrongWeekdays) 고쳤다는 말이 없어, 날짜를 잘못 적은 것인지 요일을 잘못 적은 것인지 사용자가 몰랐다
 * (2026-12-26 teacher 측정 tc-draft-mismatch, #2847 시험). 해가 없으면 앞뒤 한 해까지 보아 맞는 해가 없을 때만 어긋난 것이다. 없으면 "".
 */
const wrongWeekdays = (request, now, zone) => {
  const today = kstToday(now, zone);
  const base = new Date(today).getUTCFullYear();
  const text = String(request || "");
  const found = new Map();
  for (const { re, parts } of WITH_DAY) {
    for (const m of text.matchAll(re)) {
      const p = parts(m);
      if (!p.year && yearBefore(text, m.index)) continue;
      const days = (p.year ? [p.year] : [base, base + 1, base - 1]).map((year) => resolveDate({ ...p, year }, today));
      const real = p.year ? days[0] : resolveDate(p, today);
      if (real == null || days.some((t) => t != null && koWeekday(t) === m[6])) continue;
      found.set(m[0].trim(), { real: koWeekday(real), wrote: m[6], line: `「${m[0].trim()}」의 ${p.month}월 ${p.day}일은 ${koWeekday(real)}요일` });
    }
  }
  return found;
};

export const wrongWeekdayNote = (request, now = new Date(), zone = undefined) => {
  const found = wrongWeekdays(request, now, zone);
  if (!found.size) return "";
  return `요청에 적힌 날짜와 요일이 맞지 않습니다: ${[...found.values()].slice(0, 4).map((one) => one.line).join(", ")}. 날짜를 기준으로 요일을 바로잡아 쓰고, 어느 날짜를 어떻게 고쳤는지와 날짜가 맞는지 확인해 달라는 말을 답에 꼭 적으세요.`;
};

/** 답에서 찾을 말이다(내보내는 글이 아니다). 「N일(목)」 뒤에는 늘 이 조사가 온다. */
const AFTER_DAY = "은";
const WRITTEN = "으로 적혀";
/**
 * 답이 사용자의 틀린 날짜를 따온 말. 요일 맞추기가 따옴표 안까지 고쳐 「2027년 4월 7일(수)」은 실제로는 수요일입니다」가 되어,
 * 무엇이 틀렸는지 알 수 없었다(2026-12-28 full1·full2 네 답). 이 말들은 고치지 않는다.
 */
export const quotedWrongDays = (request, now = new Date(), zone = undefined) =>
  [...wrongWeekdays(request, now, zone)].flatMap(([said, { real, wrote }]) => [`「${said}」`, `"${said}"`, `“${said}”`, `'${said}'`, `‘${said}’`, `${said}${WRITTEN}`, `${said}${AFTER_DAY} 실제로`, `${said}${AFTER_DAY} ${real}요일`, `${said}${AFTER_DAY} ${wrote}요일`]);

/**
 * 사용자가 해 없이 준 날짜를 초안이 다른 해로 적었으면 가까운 해로 고친다. 12월 회의 메모의 「졸업식 1/30」을
 * 모델이 「2026년 1월 30일(금)」로 적었다(2026-12-16 기준선 8회차, 같은 문서의 1/10·1/15는 2027년). 요일은 이 뒤에
 * 요일 맞추기(groundWeekdays)가 고친다. 사용자가 해를 적은 날짜는 건드리지 않는다.
 * proven이면 요일로 해가 확실한 날짜만 고친다(답 글).
 * @returns {{ text: string, changed: number }}
 */
export const restateGivenYears = (text, request, now = new Date(), zone = undefined, { proven = false, heard = "", told = heard } = {}) => {
  const today = kstToday(now, zone);
  const years = (proven ? provenYears : givenYears)(request, today);
  for (const key of unsureDays(request, today).keys()) years.delete(key); // 글이 고른 해를 둔다
  // 앞 턴에 준 장부·기록의 날짜도 지난 해다(「이걸로 학부모 안내도 써 줘」).
  for (const key of recordedDays(told)) if (!years.has(key)) years.set(key, lastYearOf({ month: Number(key.split("-")[0]), day: Number(key.split("-")[1]) }, today));
  let changed = 0;
  let out = String(text || "");
  if (!years.size) return { text: out, changed };
  for (const { re, parts } of [...WITH_DAY, ...NO_DAY]) {
    out = out.replace(re, (...m) => {
      const p = parts(m);
      const want = years.get(`${p.month}-${p.day}`);
      if (!p.year || !want || p.year === want) return m[0];
      // 앞 대화에서 그 해로 정한 날짜다. 「7월 14일은 오전 10시야」에 앞에서 정한 2027년이 2026년으로 바뀌었다(2026-12-28 #2847 37묶음).
      if (yearSaidFor([heard], p.month, p.day) === p.year) return m[0];
      // 요청이 말한 다음 해로 적은 날짜를 지난해로 되돌리지 않는다(2027학년도 계획의 「11월 5일」).
      if (p.year > want && `${request}\n${heard}`.includes(String(p.year))) return m[0];
      changed += 1;
      return m[0].replace(m[2], String(m[2]).length === 2 ? String(want % 100).padStart(2, "0") : String(want));
    });
  }
  return { text: out, changed };
};

const ISO_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})(?=$|[ T])/;

/**
 * 도구 인자의 날짜(YYYY-MM-DD…)가 사용자가 해 없이 말한 달·날인데 다른 해로 적혔으면 가까운 해로 고친다.
 * 「다음 주 12월 21일부터 25일까지」에 모델이 다른 해로 기간을 적어 일정 도구 둘이 모두 「일정 없음」을 돌려줬다
 * (2026-12-17 하루 정리 측정 db-week: 그 주에 기말고사·회의가 있음). 답 글은 restateGivenYears가 고치고,
 * 읽는 기간은 여기서 고친다. 맨 위 칸과 한 겹 아래 칸의 글자만 본다. 「25일까지」처럼 달 없이 말한 끝날은
 * 같은 잘못된 해로 적힌 다른 날짜 칸을 같은 해로 옮겨 맞춘다(기간의 두 끝은 같은 해 말에서 나온다).
 * @returns {{ args: object, pinned: string[] }} pinned: 「2025-12-21 → 2026-12-21」.
 */
export const pinArgYears = (args, request, now = new Date(), zone = undefined) => {
  const pinned = [];
  if (!args || typeof args !== "object" || Array.isArray(args)) return { args, pinned };
  const years = givenYears(request, kstToday(now, zone));
  if (!years.size) return { args, pinned };
  const moved = new Map(); // 잘못 적힌 해 → 고친 해
  const fix = (value, follow) => {
    if (typeof value !== "string") return value;
    const m = value.match(ISO_DAY_RE);
    const want = m && (follow ? moved.get(Number(m[1])) : years.get(`${Number(m[2])}-${Number(m[3])}`));
    if (!want || Number(m[1]) === want) return value;
    if (!follow) moved.set(Number(m[1]), moved.has(Number(m[1])) && moved.get(Number(m[1])) !== want ? 0 : want);
    const next = `${want}${value.slice(4)}`;
    pinned.push(`${value.slice(0, 10)} → ${next.slice(0, 10)}`);
    return next;
  };
  const walk = (obj, depth, follow) =>
    Object.fromEntries(
      Object.entries(obj).map(([key, value]) => [
        key,
        depth < 1 && value && typeof value === "object" && !Array.isArray(value) ? walk(value, depth + 1, follow) : fix(value, follow),
      ])
    );
  const first = walk(args, 0, false);
  const out = moved.size ? walk(first, 0, true) : first;
  return { args: pinned.length ? out : args, pinned };
};
