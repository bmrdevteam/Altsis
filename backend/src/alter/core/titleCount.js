/**
 * 문서 이름에 든 수를 고친 본문에 맞춘다. No domain imports.
 * 「7차시로 줄여 줘」에 본문은 7차시인데 문서 이름은 앞 턴의 「… 수업안 (8차시)」로 남았다(2026-12-28 chain ch-15a, 이름에 차시가 든 세 번 모두).
 */
// 「1~2차시」의 2는 총수가 아니라 범위의 끝이다(「(1~2차시)」가 「(1~1차시)」로 나감, #2847 74묶음).
const COUNTED = /(?<!\d|\d\s*[~∼–-]\s*)(\d{1,3})\s*(\p{L}{2,4})/gu;

/** 글에서 그 단위 앞에 적힌 수들. */
const countsOf = (text, unit) => new Set([...String(text || "").matchAll(COUNTED)].filter(([, , word]) => word.startsWith(unit)).map(([, count]) => Number(count)));

/**
 * 앞 본문의 「문항 수: 21문항」과 말머리가 같은 새 본문의 줄에 적힌 수. 「지식 3문항을 빼고 적용 2문항을 늘려 줘」처럼 총수를 말하지 않은 말은
 * 이름에 옛 총수가 남았다(2026-12-29 ch-21a, 이름에 총수를 적은 판마다).
 */
const relabeled = (count, unit, { prior, content }) => {
  const now = String(content || "").split("\n");
  for (const line of String(prior || "").split("\n")) {
    const hit = [...line.matchAll(COUNTED)].find(([, n, word]) => Number(n) === count && word.startsWith(unit));
    const head = hit ? line.slice(0, hit.index) : "";
    if (!head.trim().endsWith(":")) continue;
    const same = now.find((one) => one.startsWith(head));
    const next = same ? [...same.slice(head.length).matchAll(COUNTED)][0] : null;
    if (next?.index === 0 && next[2].startsWith(unit)) return Number(next[1]);
  }
  return null;
};

/**
 * 이름의 「8차시」를, 사용자가 새 수(「7차시로」)를 하나만 말했고 본문에 그 수만 있으면 새 수로 바꾼 이름. 총수를 말하지 않았으면
 * 앞 본문(prior)에서 그 수를 적은 줄이 새 본문에서 어떤 수가 되었는지 본다. 아니면 받은 이름 그대로.
 */
export const recountedTitle = (title, { request, content, prior = "" }) =>
  String(title || "").replace(COUNTED, (whole, count, unit) => {
    // 말머리가 같은 줄의 수가 바뀌었으면 그것이 총수다. 「8차시에서 7차시로 줄이면서」라고 적은 본문에는 옛 수도 있다(2026-12-29 ch-15a).
    const moved = relabeled(Number(count), unit, { prior, content });
    if (moved && moved !== Number(count)) return whole.replace(count, moved);
    const written = countsOf(content, unit);
    if (written.has(Number(count))) return whole;
    const asked = [...countsOf(request, unit)].filter((one) => one !== Number(count));
    return asked.length === 1 && written.has(asked[0]) ? whole.replace(count, asked[0]) : whole;
  });
