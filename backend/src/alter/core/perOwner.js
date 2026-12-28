/**
 * 「한 집에 5권」을 「한 사람이 5권」으로 옮긴 글(2026-12-28 chain2 ch-08d: 학부모 안내문을 아이들 글로 바꾸며 단위가 바뀜). No domain imports.
 * 같은 수·단위가 앞에서는 한 임자에게만 딸렸는데 새 글은 다른 임자에게만 붙였을 때만 본다.
 */
const OWNERS = { 집: "한 집", 가정: "한 집", 가구: "한 집", 사람: "한 사람", 명: "한 사람", 인: "한 사람", 모둠: "한 모둠" };
const ONE = "한";
const PER = "당";
const EACH = "마다";
const REACH = 16;
const AMOUNT = /(\d[\d,]*)\s*(\p{L})/gu;

/** 수 앞 가까이에 「한 집」·「1인당」·「모둠마다」가 있으면 그 임자. 가장 가까운 것을 쓴다. */
const ownerIn = (text) => {
  let best = { at: -1, owner: "" };
  for (const [word, owner] of Object.entries(OWNERS)) {
    for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) {
      const before = text.slice(0, at).trimEnd();
      const after = text.slice(at + word.length);
      const one = (before.endsWith(ONE) && !/\p{L}/u.test(before.slice(-2, -1))) || /(?:^|\D)1$/.test(before);
      if ((one || after.startsWith(PER) || after.startsWith(EACH)) && at > best.at) best = { at, owner };
    }
  }
  return best.owner;
};

/** 수와 단위 → 그 수가 딸린 임자들. */
const ownersOf = (text) => {
  const found = new Map();
  for (const line of String(text || "").replace(/\*/g, "").split("\n")) {
    for (const m of line.matchAll(AMOUNT)) {
      const owner = ownerIn(line.slice(Math.max(0, m.index - REACH), m.index).split(/[.!?,;|()]/).pop());
      const key = `${m[1]}${m[2]}`;
      if (owner) found.set(key, (found.get(key) || new Set()).add(owner));
    }
  }
  return found;
};

/** @returns {string[]} 「5권: 앞에서는 한 집, 쓴 글은 한 사람」 */
export const swappedOwners = ({ before, after }) => {
  const was = ownersOf(before);
  return [...ownersOf(after)].flatMap(([key, now]) => {
    const [owner, second] = [...(was.get(key) || [])];
    return owner && !second && !now.has(owner) ? [`${key}: 앞에서 정한 것은 「${owner}」에 ${key}인데 쓴 글은 「${[...now][0]}」에 ${key}`] : [];
  });
};

export const ownersNote = (wrong) =>
  `앞에서 정한 수가 누구에게 딸린 것인지 답에서 바뀌었습니다: ${wrong.join("; ")}. 읽는 사람에게 맞춘 쉬운 말로 쓰더라도 이 뜻은 그대로 두고, 고친 답 전체를 다시 쓰세요.`;
