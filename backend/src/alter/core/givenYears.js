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
export const restateGivenYears = (text, request, now = new Date()) => {
  const years = givenYears(request, kstToday(now));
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
