/**
 * 줄 첫머리의 날짜(「2027. 6. 18.」)가 번호 목록으로 읽히지 않게 한다(#2935).
 *
 * 마크다운은 「2027. 」을 2027번 항목으로, 이어지는 「6. 」을 그 안의 6번 항목으로 읽어 날짜가 갈라진다.
 * 저장한 글은 그대로 두고, 화면이 글을 읽기 직전에만 첫 마침표를 글자 엔티티로 바꾼다.
 * 울타리 코드 안은 글자 그대로 보여야 하므로 건드리지 않는다.
 */
const FENCE = /^\s*(?:>\s*)*(`{3,}|~{3,})/;
/** 앞에 올 수 있는 것: 들여쓰기, 인용(>), 목록 기호(「-」·「2.」), 체크 칸 */
const LEAD = "^((?:\\s*(?:>|[-*+]|\\d{1,3}[.)]|\\[[ xX]\\])(?=\\s))*?\\s*)";
/** 「2027. 6. …」 */
const YEAR_LINE = new RegExp(`${LEAD}(\\d{4})\\.(?=\\s+\\d{1,2}\\.(?:\\s|$))`);
/** 해 없이 쓴 「6. 18.(금)」. 괄호 안에 요일 한 글자가 붙은 것만 날짜로 본다. */
const DAY_LINE = new RegExp(`${LEAD}(\\d{1,2})\\.(?=\\s+\\d{1,2}\\.\\s?\\([^ -~]\\))`);

export const protectDateLines = (markdown: string): string => {
  let fence = "";
  return markdown
    .split("\n")
    .map((line) => {
      const mark = line.match(FENCE)?.[1];
      if (mark) {
        if (!fence) fence = mark;
        else if (mark[0] === fence[0] && mark.length >= fence.length) fence = "";
        return line;
      }
      return fence ? line : line.replace(YEAR_LINE.test(line) ? YEAR_LINE : DAY_LINE, "$1$2&#46;");
    })
    .join("\n");
};

const MARK = "__dateLines";

/** tiptap-markdown은 parse마다 setup을 부르므로 한 번만 붙인다. */
export const setupDateLines = (md: any): void => {
  if (!md || md[MARK]) return;
  md[MARK] = true;
  md.core.ruler.after("normalize", "date_lines", (state: any) => {
    state.src = protectDateLines(state.src);
  });
};
