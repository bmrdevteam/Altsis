/** 엔진이 준 낱말을 글로 잇는 일. 편집기도 마이크도 모른다. */

export type TWord = { text: string; start: number; end: number; /** 앞 낱말에 붙여 쓴다 */ join?: boolean };

export type TVoiceEvent =
  /** 다 들은 말. 앞에 이어진다 */
  | { type: "commit"; words: TWord[] }
  /** 아직 바뀔 수 있는 말. 앞의 partial을 갈음한다 */
  | { type: "partial"; open: TWord[]; tail: TWord[] }
  | { type: "eou"; at: number; p: number };

/** 이만큼 쉬고 새 문장을 시작하면 문단을 나눈다 */
const PARAGRAPH_GAP_S = 2;

export const wordsToText = (words: TWord[]): string => words.reduce((text, word) => text + (text && !word.join ? " " : "") + word.text, "");

/** 다 들은 말 한 묶음. 앞에 어떻게 이어 붙일지를 함께 준다. */
export type TPiece = { text: string; /** 앞 낱말에 바로 붙는다 */ join: boolean; /** 새 문단으로 시작한다 */ paragraph: boolean };

/** 앞 묶음이 끝난 때와 글 */
export type TBefore = { end: number; text: string } | null;

const ENDS = /[.?!…]["'”’)]?$/;

export const toPieces = (words: TWord[], before: TBefore): TPiece[] => {
  const pieces: TPiece[] = [];
  let last = before;
  let run: TWord[] = [];
  let paragraph = false;
  const close = () => {
    if (run.length) pieces.push({ text: wordsToText(run), join: !paragraph && !!run[0].join, paragraph });
    run = [];
  };
  words.forEach((word) => {
    if (last && !word.join && ENDS.test(last.text) && word.start - last.end >= PARAGRAPH_GAP_S) {
      close();
      paragraph = true;
    }
    run.push(word);
    last = { end: word.end, text: word.text };
  });
  close();
  return pieces;
};

/** 쓰던 글 뒤에 말을 잇는다. 채팅처럼 한 덩어리로 쓰는 칸은 문단을 나누지 않는다. */
export const appendSpoken = (text: string, spoken: string): string => {
  if (!spoken) return text;
  return text && !/\s$/.test(text) ? `${text} ${spoken}` : text + spoken;
};

/** 62 → 1:02, 3700 → 1:01:40 */
export const clock = (seconds: number): string => {
  const s = Math.floor(seconds);
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
};
