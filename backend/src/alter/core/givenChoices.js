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

/**
 * 준 보기가 있는 턴의 안내. 「정답 번호는 고루 둡니다」와 함께 나가자 준 보기의 순서를 바꾸고 정답을 ④에서 ③으로 옮겼다(2026-12-29 #2847 74·78묶음).
 * 없으면 "". 준 보기가 있으면 고루 두라는 말 대신 이것을 싣는다.
 */
export const KEEP_CHOICES = "사용자가 보기를 적어 준 문항은 보기의 번호·순서·글을 한 글자도 바꾸지 말고 옮기고, 정답도 그 번호로 적으세요. 정답이 한 번호에 몰려도 그대로 둡니다.";
export const keepChoicesNote = (message) => (textChoices(message).length ? KEEP_CHOICES : "");

/** 「…흐른다 (정답 ④)」는 뒤의 ④에서 끊겨 「(정답」이 남는다. 닫히지 않은 괄호는 보기의 글이 아니다. */
const closed = (text) => (text.lastIndexOf("(") > text.lastIndexOf(")") ? text.slice(0, text.lastIndexOf("(")) : text);

/** 글에서 ①부터 차례로 이어지는 보기 묶음. 한 줄에 이어 적은 것과 줄마다 적은 것을 함께 읽는다. */
export const textChoices = (text) => {
  const runs = [];
  let open = null;
  for (const line of String(text || "").split("\n")) {
    const chars = [...line];
    const at = chars.flatMap((ch, i) => (MARKS.includes(ch) ? [i] : []));
    at.forEach((from, n) => {
      const order = MARKS.indexOf(chars[from]);
      if (order === 0) runs.push((open = []));
      if (!open || order !== open.length) open = null;
      else open.push(clean(closed(chars.slice(from + 1, at[n + 1] ?? chars.length).join("").replace(/[|*]/g, " "))));
    });
  }
  return runs.filter((run) => run.length >= 3 && run.every(Boolean));
};

const bare = (one) => plain(one).replace(/[.,;·]+$/, "");
/** 문서가 준 보기의 순서나 글을 바꾼 묶음. 반 넘게 겹치는 묶음만 그 보기를 옮긴 것으로 본다. */
export const movedChoices = (message, content) => {
  const written = textChoices(content).map((run) => run.map(bare));
  return textChoices(message).filter((given) => {
    const want = given.map(bare);
    if (written.some((run) => run.length === want.length && run.every((one, i) => one === want[i]))) return false;
    return written.some((run) => want.filter((one) => run.includes(one)).length * 2 > want.length);
  });
};

const SHUFFLE = "섞";
/** 문서가 준 보기를 바꿨으면 돌려줄 말, 아니면 "". 섞어 달라는 말이면 보지 않는다. */
export const movedChoicesNote = (message, content) => {
  const moved = String(message || "").includes(SHUFFLE) ? [] : movedChoices(message, content);
  const lines = moved.map((run) => run.map((one, i) => `${MARKS[i]} ${one}`).join(" "));
  return lines.length ? `사용자가 적어 준 보기의 번호나 글이 문서에서 바뀌었습니다: ${lines.join("; ")}. 이 번호와 글 그대로 되돌리고, 그 문항의 정답 번호와 해설도 이 번호에 맞춰 문서 전체로 다시 부르세요. 사용자가 이번에 바꾸라고 한 보기면 같은 인자로 다시 부르세요.` : "";
};
