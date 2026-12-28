/** 칸 이름의 앞, 뒤, 그 사이의 글로 만드는 답. 앞뒤는 비워 둘 수 있다 */
export type TPattern = readonly [head: string, tail: string, make: (part: string) => string | undefined];

export type TExamples = {
  /** 낸 사람과 결재하는 사람 */
  people: readonly string[];
  /** 칸 이름 → 사람마다의 답 */
  fields: Record<string, readonly string[]>;
  /** 이름이 여럿인 칸. 앞의 것부터 견주고, 답이 없으면 다음 것을 본다 */
  patterns: readonly TPattern[];
  /** 문서의 표: 칸 이름 → 줄마다의 글 */
  columns: Record<string, readonly string[]>;
  facts: Record<string, string>;
  /** 문서: 제목 → 그 아래의 글 */
  texts: Record<string, string>;
};
