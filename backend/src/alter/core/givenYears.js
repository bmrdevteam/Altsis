/**
 * 사용자가 해 없이 준 날짜의 해를 초안이 지키게 한다. koDates.js의 날짜 꼴(WITH_DAY·NO_DAY)을 그대로 쓰고,
 * 요청 글을 읽어 「달-날 → 해」를 정하는 일과 초안의 해를 고치는 일만 여기에 둔다.
 */
import { NO_DAY, SHORT_NO_DAY, WITH_DAY, kstToday, resolveDate, yearBefore } from "./koDates.js";

/**
 * 요청 글에 해 없이 적힌 날짜(「1/30」, 「1월 30일」)의 해. 가장 가까운 해로 정한다. 「달-날」 → 해(같은 달·날이
 * 다른 해로 두 번 나오면 0). 분수처럼 보이는 M/D는 날짜 말(까지·시각)이 뒤따를 때만 날짜로 본다.
 */
const givenYears = (request, today) => {
  const years = new Map();
  const text = String(request || "");
  for (const form of [...WITH_DAY, ...NO_DAY, SHORT_NO_DAY]) {
    for (const m of text.matchAll(form.re)) {
      const p = form.parts(m);
      if (p.year || yearBefore(text, m.index) || (form.skip?.(m) && !form.dated?.([...m, m.index, text], text))) continue;
      const t = resolveDate(p, today);
      if (t == null) continue;
      const key = `${p.month}-${p.day}`;
      const year = new Date(t).getUTCFullYear();
      years.set(key, years.has(key) && years.get(key) !== year ? 0 : year);
    }
  }
  return years;
};

/**
 * 사용자가 해 없이 준 날짜를 초안이 다른 해로 적었으면 가까운 해로 고친다. 12월 회의 메모의 「졸업식 1/30」을
 * 모델이 「2026년 1월 30일(금)」로 적었다(2026-12-16 기준선 8회차, 같은 문서의 1/10·1/15는 2027년). 요일은 이 뒤에
 * 요일 맞추기(groundWeekdays)가 고친다. 사용자가 해를 적은 날짜는 건드리지 않는다.
 * @returns {{ text: string, changed: number }}
 */
export const restateGivenYears = (text, request, now = new Date(), zone = undefined) => {
  const years = givenYears(request, kstToday(now, zone));
  let changed = 0;
  let out = String(text || "");
  if (!years.size) return { text: out, changed };
  for (const { re, parts } of [...WITH_DAY, ...NO_DAY]) {
    out = out.replace(re, (...m) => {
      const p = parts(m);
      const want = years.get(`${p.month}-${p.day}`);
      if (!p.year || !want || p.year === want) return m[0];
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
