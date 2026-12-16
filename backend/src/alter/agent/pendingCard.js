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

// 저장을 끝낸 말 → 카드를 누르면 할 말. 「보관했습니다」만 고치고 「완료 처리했습니다」를 놓친 것처럼(#1238 13라운드)
// 쓰기 동사 목록은 늘 모자라므로, 「(한글 낱말)했습니다·되었습니다」는 모두 바꾸고 읽기·부정 낱말만 그대로 둔다.
const NOUN_ENDINGS = [
  ["했습니다", "합니다"],
  ["되었습니다", "됩니다"],
  ["됐습니다", "됩니다"],
  ["했어요", "해요"],
  ["되었어요", "돼요"],
  ["됐어요", "돼요"],
];
// 카드와 상관없이 이번 턴에 이미 한 읽기·말하기, 그리고 「못했습니다」 같은 부정은 사실이라 바꾸지 않는다.
const KEEP_STEMS = new Set([
  "확인", "조회", "검색", "정리", "요약", "파악", "분석", "비교", "계산", "집계", "검토", "점검", "안내", "참고", "발견",
  "질문", "판단", "생각", "말", "못", "안", "필요", "가능", "실패", "성공",
]);
const IRREGULAR = [
  ["바꿨습니다", "바꿉니다"], ["바꾸었습니다", "바꿉니다"], ["바꿨어요", "바꿔요"],
  ["만들었습니다", "만듭니다"], ["만들었어요", "만들어요"],
  ["고쳤습니다", "고칩니다"], ["고쳤어요", "고쳐요"],
  ["켰습니다", "켭니다"], ["껐습니다", "끕니다"],
  ["지웠습니다", "지웁니다"], ["올렸습니다", "올립니다"], ["옮겼습니다", "옮깁니다"],
  ["넣었습니다", "넣습니다"], ["붙였습니다", "붙입니다"], ["남겼습니다", "남깁니다"],
  ["보냈습니다", "보냅니다"], ["보냈어요", "보내요"], ["맞췄습니다", "맞춥니다"], ["담았습니다", "담습니다"],
  ["끝냈습니다", "끝냅니다"], ["없앴습니다", "없앱니다"], ["되돌렸습니다", "되돌립니다"],
];
const isHangul = (ch) => ch >= "\uac00" && ch <= "\ud7a3";
// 낱말 끝의 따옴표·괄호·문장 부호를 떼어 낸 몸통과 꼬리.
const TRAIL = ".,!?)」』\"'";
const splitTrail = (word) => {
  let cut = word.length;
  while (cut > 0 && TRAIL.includes(word[cut - 1])) cut -= 1;
  return [word.slice(0, cut), word.slice(cut)];
};
// 낱말 하나: 「처리했습니다」→「처리합니다」, 「보관」+띄운 「했습니다」는 앞 낱말을 줄기로 본다.
const pendingWord = (word, prev) => {
  const [body, tail] = splitTrail(word);
  for (const [done, will] of IRREGULAR) if (body.endsWith(done)) return `${body.slice(0, -done.length)}${will}${tail}`;
  for (const [done, will] of NOUN_ENDINGS) {
    if (!body.endsWith(done)) continue;
    const own = body.slice(0, -done.length);
    const stem = own || splitTrail(prev || "")[0];
    const last = [...stem].filter(isHangul).join("");
    if (!last || [...KEEP_STEMS].some((keep) => (keep.length === 1 ? last === keep : last.endsWith(keep)))) return word;
    return `${own}${will}${tail}`;
  }
  return word;
};
const pendingWords = (sentence) => {
  const words = sentence.split(" ");
  return words.map((word, i) => pendingWord(word, words[i - 1])).join(" ");
};
// 앞 카드가 이미 한 일을 말하는 문장(이어 하는 턴)은 사실이라 바꾸지 않는다.
const EARLIER = ["앞 단계", "앞 카드", "앞에서", "이미", "방금", "지난번", "아까"];
const PENDING_LINE = "아래 확인 카드를 누르면 반영됩니다.";
const MENTIONS_CARD = ["확인 카드", "카드를 누르", "카드를 눌러"];

// 앞 말이 이름을 꾸미기만 하면(「방금 만든 보드에 …을 만들었습니다」) 앞 일을 말하는 문장이 아니다(#1485: 카드 대기 중에
// 「방금 만든 보드에 「39R 객관식」을 비공개로 만들었습니다」가 그대로 나갔다). 다음 낱말이 꾸미는 꼴(받침 ㄴ: 만든·올린·있는)이면 뺀다.
const modifies = (word) => {
  const last = [...splitTrail(word || "")[0]].filter(isHangul).pop();
  return Boolean(last) && (last.charCodeAt(0) - 0xac00) % 28 === 4;
};
const saysEarlier = (sentence) =>
  EARLIER.some((word) => {
    for (let at = sentence.indexOf(word); at >= 0; at = sentence.indexOf(word, at + 1)) {
      const next = sentence.slice(at + word.length).replace(/^\S*\s*/, "").split(/\s+/)[0];
      if (!modifies(next)) return true;
    }
    return false;
  });

const pendingSentence = (sentence) => (saysEarlier(sentence) ? sentence : pendingWords(sentence));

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

/**
 * 카드가 없는 턴에 카드를 누르라고 한 문장(#1376). 확인 카드를 만들지 못했는데 답이 "아래 확인 카드를 누르면 올라갑니다"라고
 * 해 사용자가 없는 카드를 찾았다. 그런 문장은 지우고 저장하지 않았다는 사실 한 줄로 바꾼다. 앞·위 카드(아직 누르지 않은
 * 앞 턴 카드, #877)를 말하는 문장은 그대로 둔다.
 */
const NO_CARD_LINE = "확인 카드를 만들지 못해 아직 저장하지 않았습니다.";
const EARLIER_CARD = [...EARLIER, "위 ", "위의", "위에", "남아", "앞 "];
export const withoutPhantomCard = (text, { triedWrite = false } = {}) => {
  let dropped = false;
  // 저장을 끝낸 것처럼 말한 답("작성했습니다. 확인 카드를 누르면 …")도 쓰기를 한 턴으로 본다.
  const claimsDone = triedWrite || pendingTense(text).changed;
  const lines = String(text || "").split("\n").map((line) => {
    const sentences = line.split(/(?<=[.!?])\s+/);
    const kept = sentences.filter((one) => {
      // 쓰기를 한 턴이거나 「아래」 카드를 가리킬 때만. 쓰는 법을 묻는 답("카드를 누르면 저장돼요")은 그대로 둔다.
      const points = claimsDone || one.includes("아래");
      const phantom = points && MENTIONS_CARD.some((word) => one.includes(word)) && !EARLIER_CARD.some((word) => one.includes(word));
      if (phantom) dropped = true;
      return !phantom;
    });
    return kept.join(" ");
  });
  if (!dropped) return { text: String(text || ""), changed: false };
  const body = pendingTense(lines.join("\n").replace(/\n{3,}/g, "\n\n").trim()).text;
  return { text: `${body}\n\n${NO_CARD_LINE}`.trim(), changed: true };
};

/** 후처리 단계: 카드 결과 줄은 늘 빼고, 카드가 뜬 턴이면 시제를 고치고, 카드가 없는 턴이면 없는 카드 말을 뺀다. */
export const PENDING_CARD_STEP = {
  name: "pending-card",
  needsModel: false,
  run: (state, env = {}) => {
    const { result } = state;
    if (!result.text) return state;
    let text = dropCardTags(result.text);
    if (!result.confirmation && !result.ask && !result.draft && !env.writeTurn?.issued) {
      const triedWrite = (result.steps || []).some((step) => env.writeTools?.has?.(step?.name));
      text = withoutPhantomCard(text, { triedWrite }).text;
    }
    if (result.confirmation) {
      const fixed = pendingTense(text);
      text = fixed.text;
      if (fixed.changed && !MENTIONS_CARD.some((word) => text.includes(word))) text = `${text}\n\n${PENDING_LINE}`.trim();
    }
    result.text = text;
    return state;
  },
};
