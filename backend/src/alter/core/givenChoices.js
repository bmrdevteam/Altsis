/**
 * 사용자가 「①1 ②2 ③3 ④6」처럼 적어 준 보기를 활동 문항이 그대로 옮겼는가(2026-12-26 측정: ④ 6이 4로 바뀌어 저장 카드에 실림).
 * No domain imports. 줄마다 보기 한 벌로 본다.
 */
const MARKS = "①②③④⑤⑥⑦⑧⑨⑩";
const plain = (text) => String(text ?? "").replace(/\s+/g, "").toLowerCase();
/** 마지막 보기 뒤의 「(정답 ②)」는 보기가 아니다. 보기 속 괄호 「(0,-6)」은 앞에 빈칸이 없거나 맨 앞이라 남는다. */
const clean = (text) => {
  const value = text.trim();
  const at = value.lastIndexOf(" (");
  return at > 0 && value.endsWith(")") ? value.slice(0, at).trim() : value;
};

/** @returns {string[][]} */
export const givenChoices = (message) =>
  String(message || "")
    .split("\n")
    .map((line) => {
      const at = [...line].flatMap((ch, i) => (MARKS.includes(ch) ? [i] : []));
      const chars = [...line];
      const inOrder = [];
      for (const i of at) {
        if (chars[i] !== MARKS[inOrder.length]) break;
        inOrder.push(i);
      }
      return inOrder.map((from, n) => clean(chars.slice(from + 1, inOrder[n + 1] ?? chars.length).join("")));
    })
    .filter((list) => list.length >= 2 && list.every(Boolean));

/** 준 보기와 다르게 옮긴 문항. 반 넘게 겹치는 문항만 그 보기를 옮긴 것으로 본다. */
export const changedChoices = (message, questions) => {
  const lists = (questions || []).map((q) => (q.options || []).map(plain)).filter((list) => list.length);
  return givenChoices(message).filter((given) => {
    const want = given.map(plain);
    if (lists.some((list) => list.length === want.length && want.every((one) => list.includes(one)))) return false;
    return lists.some((list) => want.filter((one) => list.includes(one)).length * 2 > want.length);
  });
};

/** 다르면 모델에게 돌려줄 말, 아니면 "". 한 턴에 한 번만: 사용자가 보기를 바꿔 달라고 한 것일 수도 있다. */
export const choicesNote = (message, questions, facts) => {
  if (!facts || facts.choicesAsked) return "";
  const changed = changedChoices(message, questions);
  if (!changed.length) return "";
  facts.choicesAsked = true;
  return `사용자가 적어 준 보기와 다릅니다: ${changed.map((one) => one.join(" / ")).join("; ")}. 적어 준 보기를 글자 그대로 넣어 다시 부르세요.`;
};
