/**
 * 문서에서 값을 받지 못해 「(선생님이 채움)」으로 둔 칸의 이름과, 그것을 교사에게 알리는 한 줄.
 *
 * 이름은 다 쓴 문서에서 읽는다. 전에는 글을 쓴 모델도 비운 칸을 말해서 같은 칸을 두 번 알렸고, 문서에 없는 칸(「부원 인원」)을
 * 비워 두었다고 했다(2026-12-31 피클 134묶음 관찰 3).
 */
const BLANK = "(선생님이 채움";
const MAX_BLANKS = 6;
const REMARK = "※";
const TOPICS = new Set("은는");

/** 「가장 먼저 할 일은 (선생님이 채움)입니다」처럼 문장 안을 비웠으면 이름에서 조사를 뗀다. */
const withoutTopic = (line, name) => (!line.includes("|") && !name.includes(":") && TOPICS.has(name.at(-1)) ? name.slice(0, -1) : name);

/** 「출발: 오전 10시 (장소: (선생님이 채움))」에서 비운 것은 괄호 안 이름이다. */
const INNER_NAME = /[(（]\s*([^()（）:]{1,20}):\s*$/;
const cellsOf = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
const RULE = /^\s*\|[\s:|-]+\|\s*$/;
const HEADING = /^\s*#{1,6}\s+(.+)$/;
/** 줄 전체를 비운 표(「지금 하고 있는 일」)는 표 위 제목이 이름이다. */
const headingOver = (lines, at) => lines.slice(0, at).reverse().find((line) => HEADING.test(line))?.match(HEADING)[1];
const isBlankRow = (line) => cellsOf(line).every((cell) => cell.startsWith(BLANK));
/**
 * 요일마다 「차시」 칸을 비운 표는 줄 이름(월·화·수…)이 아니라 열 이름이 빈칸의 이름이다(2026-12-30 fn1 of-week-plan-real).
 * 셋 넘는 칸의 표에서 두 줄 넘게 비웠으면 그 줄들을 「열 이름: (선생님이 채움)」으로 바꾼다.
 */
const columnBlanks = (lines) => {
  const out = [...lines];
  lines.forEach((line, at) => {
    if (!RULE.test(line) || at === 0) return;
    const head = cellsOf(lines[at - 1]);
    const rows = [];
    for (let i = at + 1; lines[i]?.trim().startsWith("|"); i += 1) if (lines[i].includes(BLANK)) rows.push(i);
    const title = rows.length && rows.every((row) => isBlankRow(lines[row])) ? headingOver(lines, at) : "";
    if (title) {
      rows.forEach((row) => (out[row] = `${title}: ${BLANK}`));
      return;
    }
    if (head.length < 3 || rows.length < 2) return;
    rows.forEach((row) => {
      out[row] = cellsOf(lines[row]).flatMap((cell, i) => (cell.includes(BLANK) && head[i] ? [`${head[i]}: ${BLANK}`] : [])).join("\n");
    });
  });
  return out.join("\n").split("\n");
};
/** 한 줄에 칸을 이어 적을 때 쓰는 구분. 「넘기는 사람: … / 받는 사람: …」의 뒤엣것을 빠뜨렸다(139묶음). */
const JOINS = [" · ", " / ", ", ", " 및 "];
/**
 * 「햇살중학교 · 일시 (선생님이 채움) · 장소 (선생님이 채움)」처럼 한 줄에 이어 적은 칸을 하나씩 나눈다.
 * 전에는 줄의 첫 빈칸만 세어 「햇살중학교 · 일시」를 비웠다고 하고 「장소」는 말하지 않았다. 「이름 · 반: 」은 한 칸이라 그대로 둔다.
 */
const splitBlanks = (line, join) => {
  if (line.includes("|") || !line.includes(join) || !line.includes(BLANK)) return [line];
  const out = [];
  let before = [];
  line.split(join).forEach((part) => {
    if (!part.includes(BLANK)) before.push(part);
    else {
      out.push(part.includes(":") ? [...before, part].join(join) : part);
      before = [];
    }
  });
  return out;
};
const joinedBlanks = (line) => JOINS.reduce((parts, join) => parts.flatMap((part) => splitBlanks(part, join)), [line]);
/** 말 가운데를 비운 줄(「이어서 감사패를 전하겠습니다. 감사패는 (선생님이 채움)가 …」)은 마지막 문장만 이름이다. 번호(「1. 」)는 문장의 끝이 아니다. */
const SENTENCE_END = /[^\d\s][.!?]\s+/;
/** 제목이 빈 안건(「1. (선생님이 채움)」)은 번호만 남아 이름이 되지 않는다. */
const NUMBER_ONLY = /^[\d.)\s]+$/;
/** 「이 규정은 (선생님이 채움)부터 시행합니다」의 「이 규정」은 글을 가리키는 말이지 칸 이름이 아니다(2026-12-31 mixC9). */
const pointsAtPaper = (name) => name.startsWith("이 ") && name.split(" ").length === 2;
/** 「(선생님이 채움)」으로 남은 칸의 이름. 표의 첫 칸이나 「이름:」의 앞말. */
export const blanksIn = (content) =>
  [
    ...new Set(
      columnBlanks(String(content || "").split("\n"))
        .flatMap(joinedBlanks)
        .filter((line) => line.includes(BLANK))
        .map(
          (line) =>
            line.split(BLANK)[0].match(INNER_NAME)?.[1] ||
            withoutTopic(
              line,
              line
                .split(BLANK)[0]
                .split("|")
                .map((part) => part.trim())
                .find(Boolean) || "",
            ),
        )
        .map((name) =>
          name
            .split(/:(?!\d\d)/)[0] // 「09:55 수업 진행 여부」의 쌍점은 시각이다
            .split("*")
            .join("")
            .split(SENTENCE_END)
            .at(-1)
            .replace(/^(?:[-#\s]|\[ \]|\d+\.\s)+/, "")
            .trim(),
        )
        .filter((name) => name && name.length <= 20 && !NUMBER_ONLY.test(name) && !name.startsWith(REMARK) && !pointsAtPaper(name)),
    ),
  ].slice(0, MAX_BLANKS);

/** 「- **일시**: 1월 5일」의 이름 */
const LABEL = /^[-*#\s]*([^:*|()]{2,20}?)\**\s*:/;
/**
 * 문서의 칸 이름을 대며 값을 알려 준 말인가. 비워 둔 칸은 하나만, 이미 채운 칸은 둘은 말해야 한다.
 * 빈칸을 알려 달라고 해 놓고 「일시는 1월 5일 화요일 오후 3시, 장소는 교무실이야.」에는 에이전트로 할지 물었다(2026-12-31 149묶음).
 */
export const tellsCells = (message, content) => {
  const text = String(message);
  const topical = (name) => text.split(name).slice(1).some((rest) => rest.startsWith(":") || TOPICS.has(rest[0])); // 「일시는」·「일시:」
  const said = (names) => [...new Set(names)].filter((name) => name.length > 1 && topical(name)).length;
  const labels = String(content || "").split("\n").map((line) => line.match(LABEL)?.[1].trim()).filter(Boolean);
  return said(blanksIn(content)) > 0 || said(labels) > 1;
};

const SAID = "알려 주신 내용에 없어 비워 둔 칸이 있습니다: ";
const PART = "\n\n";

/** 답 끝에 비워 둔 칸을 한 번 알린다. 이미 알린 답이면 이 문서의 것으로 바꾼다(문서를 살펴 고친 뒤에도 부른다). */
export const tellBlanks = (text, content) => {
  const blanks = blanksIn(content);
  const said = String(text || "").split(PART).filter((part) => !part.startsWith(SAID));
  return [...said, ...(blanks.length ? [`${SAID}${blanks.join(", ")}. 값을 알려 주시면 채워 드립니다.`] : [])].join(PART);
};
