/**
 * 확인 카드를 누르기 전의 답(#1238). 쓰기는 카드를 눌러야 저장되는데, 카드가 뜬 턴의 답이 "바꿨습니다·만들었습니다"라고
 * 끝난 일처럼 말했다. 또 대화 기록에서 앞 답 뒤에 붙는 카드 결과 줄(화면 historyWindow.ts의 "[확인 카드: 사용자가 눌러 반영함]")을
 * 모델이 따라 써서, 누르지 않은 카드를 사용자가 눌렀다고 답했다. 둘 다 프롬프트로 막지 않고 코드가 고친다.
 * - 카드 결과 줄은 화면이 기록에 붙이는 표시라 답에 나오면 늘 뺀다.
 * - 이번 턴에 카드가 떴으면, 저장을 끝낸 것처럼 말한 문장을 "합니다"꼴로 바꾸고 카드를 누르면 반영된다는 줄을 붙인다.
 *   앞 카드가 이미 한 일("앞 단계에서 고쳤습니다", "이미 …")을 말하는 문장은 그대로 둔다.
 */

// "[확인 카드: 사용자가 눌러 반영함]"과 머리만 흉내 낸 "[확인 카드]" 둘 다.
const TAG_HEAD = "[확인 카드";

/** 답 속 카드 결과 줄을 뺀다. 줄 하나가 그 표시뿐이면 줄째 지운다. */
export const dropCardTags = (text) => {
  let out = String(text || "");
  for (let at = out.indexOf(TAG_HEAD); at >= 0; at = out.indexOf(TAG_HEAD, at)) {
    const end = out.indexOf("]", at);
    if (end < 0) break;
    out = `${out.slice(0, at)}${out.slice(end + 1).replace(/^[ \t]+/, "")}`;
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
};

// 저장을 끝낸 말 → 카드를 누르면 할 말. 쓰기 도구들이 쓰는 동사만 둔다(읽기 "확인했습니다"는 건드리지 않는다).
const NOUN_VERBS = [
  "수정", "변경", "추가", "삭제", "저장", "등록", "보관", "복원", "생성", "작성", "공개", "반영", "설정", "게시",
  "이동", "복사", "승인", "전환", "해제", "적용", "예약", "초대", "발송", "전송", "기록", "입력", "배정", "개설",
];
const NOUN_ENDINGS = [
  ["했습니다", "합니다"],
  ["되었습니다", "됩니다"],
  ["됐습니다", "됩니다"],
  ["했어요", "해요"],
  ["되었어요", "돼요"],
  ["됐어요", "돼요"],
];
const IRREGULAR = [
  ["바꿨습니다", "바꿉니다"], ["바꾸었습니다", "바꿉니다"], ["바꿨어요", "바꿔요"],
  ["만들었습니다", "만듭니다"], ["만들었어요", "만들어요"],
  ["고쳤습니다", "고칩니다"], ["고쳤어요", "고쳐요"],
  ["켰습니다", "켭니다"], ["껐습니다", "끕니다"],
  ["지웠습니다", "지웁니다"], ["올렸습니다", "올립니다"], ["옮겼습니다", "옮깁니다"],
  ["넣었습니다", "넣습니다"], ["붙였습니다", "붙입니다"], ["남겼습니다", "남깁니다"],
  ["보냈습니다", "보냅니다"], ["보냈어요", "보내요"], ["맞췄습니다", "맞춥니다"], ["담았습니다", "담습니다"],
];
const PAIRS = [
  ...NOUN_VERBS.flatMap((noun) => NOUN_ENDINGS.flatMap(([done, will]) => [[`${noun}${done}`, `${noun}${will}`], [`${noun} ${done}`, `${noun} ${will}`]])),
  ...IRREGULAR,
];
// 앞 카드가 이미 한 일을 말하는 문장(이어 하는 턴)은 사실이라 바꾸지 않는다.
const EARLIER = ["앞 단계", "앞 카드", "앞에서", "이미", "방금", "지난번", "아까"];
const PENDING_LINE = "아래 확인 카드를 누르면 반영됩니다.";
const MENTIONS_CARD = ["확인 카드", "카드를 누르", "카드를 눌러"];

const pendingSentence = (sentence) => {
  if (EARLIER.some((word) => sentence.includes(word))) return sentence;
  let out = sentence;
  for (const [done, will] of PAIRS) if (out.includes(done)) out = out.split(done).join(will);
  return out;
};

/**
 * 카드가 뜬 턴의 답에서 끝난 일처럼 말한 문장을 고친다.
 * @returns {{ text: string, changed: boolean }}
 */
export const pendingTense = (text) => {
  const raw = String(text || "");
  let changed = false;
  const fixLine = (line) => {
    const sentences = line.split(/(?<=[.!?])\s+/);
    const fixed = sentences.map(pendingSentence);
    if (fixed.every((one, i) => one === sentences[i])) return line;
    changed = true;
    return fixed.join(" ");
  };
  return { text: raw.split("\n").map(fixLine).join("\n"), changed };
};

/** 후처리 단계: 카드 결과 줄은 늘 빼고, 카드가 뜬 턴이면 시제를 고친다. */
export const PENDING_CARD_STEP = {
  name: "pending-card",
  needsModel: false,
  run: (state) => {
    const { result } = state;
    if (!result.text) return state;
    let text = dropCardTags(result.text);
    if (result.confirmation) {
      const fixed = pendingTense(text);
      text = fixed.text;
      if (fixed.changed && !MENTIONS_CARD.some((word) => text.includes(word))) text = `${text}\n\n${PENDING_LINE}`.trim();
    }
    result.text = text;
    return state;
  },
};
