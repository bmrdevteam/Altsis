/**
 * 글자가 마크다운 문법으로 읽히지 않게 지키는 도우미.
 *
 * 기본 직렬화가 놓치는 경우만 맡는다. 역슬래시 이스케이프는 기본 직렬화가 다시
 * 이스케이프하므로 쓸 수 없어, 마크다운이 글자로 되돌려 주는 숫자 엔티티를 쓴다.
 * HTML로 쓰는 자리(정렬 문단, 스타일 표)는 DOM 직렬화가 맡으므로 여기를 거치지 않는다.
 */

/** markdown-it이 글자로 풀어 버리는 엔티티 모양 */
const ENTITY_LIKE = /&(?=(?:#\d{1,7}|#x[0-9a-f]{1,6}|[a-z][a-z0-9]{1,31});)/gi;

const LINE_START_NUMBER = /^(\s*\d+)([.)])(?=\s|$)/;
const LINE_START_SYMBOL = /^(\s*)([-+#])/;

const ENTITY: Record<string, string> = {
  ".": "&#46;",
  ")": "&#41;",
  "-": "&#45;",
  "+": "&#43;",
  "#": "&#35;",
  "|": "&#124;",
  $: "&#36;",
};

export type TextEscapeContext = {
  /** 블록의 첫 글자인가. 기본 직렬화가 `1.` `-` `#`은 이미 지킨다. */
  blockStart: boolean;
  /** 강제 줄바꿈 바로 뒤인가. 기본 직렬화는 이 자리를 지키지 않는다. */
  afterHardBreak: boolean;
  /** 파이프 표 칸 안인가. */
  inPipeTable: boolean;
};

export const escapeMarkdownText = (
  text: string,
  { blockStart, afterHardBreak, inPipeTable }: TextEscapeContext
): string => {
  // `&amp;`라고 쓴 글이 `&`로 바뀌지 않게 한다. 다른 엔티티를 넣기 전에 먼저 한다.
  let out = text.replace(ENTITY_LIKE, "&amp;");

  if (blockStart) {
    // `1) 글`은 번호 목록으로 읽힌다. `1.`은 기본 직렬화가 지킨다.
    out = out.replace(LINE_START_NUMBER, (m, lead: string, mark: string) =>
      mark === ")" ? `${lead}${ENTITY[mark]}` : m
    );
  } else if (afterHardBreak) {
    out = out
      .replace(
        LINE_START_NUMBER,
        (_m, lead: string, mark: string) => `${lead}${ENTITY[mark]}`
      )
      .replace(
        LINE_START_SYMBOL,
        (_m, lead: string, mark: string) => `${lead}${ENTITY[mark]}`
      );
  }

  // 글자로 쓴 달러가 수식(`$...$`)으로 읽히지 않게 한다. 수식은 수식 노드가 따로 쓴다.
  out = out.replace(/\$/g, ENTITY.$);

  if (inPipeTable) out = out.replace(/\|/g, ENTITY["|"]);
  return out;
};

/** 코드 안의 백틱보다 긴 울타리를 고른다(가장 긴 연속 백틱 + 1, 적어도 3). */
export const codeFence = (code: string): string => {
  const runs: string[] = code.match(/`+/g) || [];
  const longest = runs.reduce((max, run) => Math.max(max, run.length), 0);
  return "`".repeat(Math.max(3, longest + 1));
};
