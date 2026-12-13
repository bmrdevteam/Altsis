/**
 * 「정답 위치는 서로 다르게」처럼 사용자가 정한 정답 배치를 답이 지켰는지 본다(#893).
 * 객관식 3문항에 정답 위치를 다르게 하라고 했는데 2·3번이 같은 ③이었다. 모델에게 맡긴 조건이라
 * 코드가 정답 줄의 보기 번호를 세어, 겹치면 한 번 돌려보내 다시 쓰게 한다(실행 고리 alterAgentProtocol).
 * 순수 함수다.
 */

const ASKS_SPREAD_RE =
  /정답\s*(?:의\s*)?(?:위치|번호|자리|보기)\s*(?:은|는|를|가|이)?\s*(?:모두\s*|서로\s*|각각\s*)*(?:다르|겹치지|겹치면\s*안|중복\s*(?:없|되지|안))/;

const CIRCLED = "①②③④⑤⑥⑦⑧⑨";
// 정답 줄: 「1번 정답: ②」「**1.** 정답 ③ (해설…)」「정답 1번: ②」「- 1번: ②」「| 1 | ② |」(정답 모음 아래).
const MARK = "[\\s*_|>•·-]*";
const KEY_LINE_RE = new RegExp(
  `정답${MARK}[:：]?${MARK}(?:\\d+\\s*번${MARK}[:：]?${MARK})?([①-⑨])` +
    `|^${MARK}(?:문항\\s*)?\\d+\\s*(?:번)?${MARK}[.):：]?${MARK}(?:정답${MARK}[:：]?${MARK})?([①-⑨])`,
);
const PAIR_RE = /\d+\s*번?\s*[.):：]?\s*([①-⑨])/g;

/** 사용자가 정답 위치를 서로 다르게 하라고 했는가. */
export const asksSpreadKeys = (message) => ASKS_SPREAD_RE.test(String(message || ""));

/** 답에서 정답으로 적힌 보기 번호(①…)를 문항 차례로. */
export const answerKeys = (answer) =>
  String(answer || "")
    .split("\n")
    .flatMap((line) => {
      // 「정답: 1번 ②, 2번 ③, 3번 ①」처럼 한 줄에 모은 정답.
      const pairs = line.includes("정답") ? [...line.matchAll(PAIR_RE)].map((hit) => hit[1]) : [];
      if (pairs.length > 1) return pairs;
      const hit = line.match(KEY_LINE_RE);
      return hit ? [hit[1] || hit[2]] : [];
    });

/**
 * 겹친 정답 위치. 정답이 둘 이상이고 보기 수(아홉)를 넘지 않을 때만 본다. 없으면 [].
 * @returns {{ keys: string[], repeated: string[] }|null}
 */
export const keyClash = (message, answer) => {
  if (!asksSpreadKeys(message)) return null;
  const keys = answerKeys(answer);
  if (keys.length < 2 || keys.length > CIRCLED.length) return null;
  const repeated = [...new Set(keys.filter((key, index) => keys.indexOf(key) !== index))];
  return repeated.length ? { keys, repeated } : null;
};

export const keyClashNote = ({ keys, repeated }) =>
  `사용자는 정답 위치를 서로 다르게 하라고 했는데, 답의 정답(${keys.map((key, index) => `${index + 1}번 ${key}`).join(", ")})에서 ${repeated.join("·")} 위치가 겹칩니다. ` +
  "보기 순서를 바꿔 정답 위치가 모두 다르게 문항과 정답·해설을 함께 다시 쓰세요. 다른 내용과 형식은 그대로 두고, 도구는 부르지 마세요.";
