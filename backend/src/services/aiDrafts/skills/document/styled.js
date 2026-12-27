/**
 * 문서 초안에 스타일 입히기. AI는 칸의 내용과 스타일 이름만 정하고, 색과 표는 화면이 그린다(frontend/src/components/samples/render/doc.ts).
 * 문서 초안 실행기(services/aiSkills.js)가 지시문 끝에 styledRule을 붙이고 답을 readStyled로 먼저 읽는다.
 */
import { AI_ERRORS, repairAndParseJson } from "../../../aiPromptPolicy.js";
import { DOC_LOOKS, findLook, hideStrangeContacts, looksText, many, pair, readBlocks, shape, strangeNumbers, text } from "../../kernel/index.js";

const MAX_BLOCKS = 24;
const STARTS_JSON = /^\s*(?:```(?:json)?\s*)?\{/;
const line = text(300, { need: true });
const item = shape({ title: text(80, { need: true }), text: text(400, { lines: true }) });

const grid = (raw) => {
  const head = many(text(60), 6)(raw?.head);
  const rows = head && (Array.isArray(raw?.rows) ? raw.rows : []).filter(Array.isArray).slice(0, 40).map((row) => head.map((_, at) => text(300, { lines: true })(row[at])));
  return rows?.length ? { head, rows, widths: head.map(() => 0) } : null;
};

const KINDS = Object.freeze({
  text: shape({ text: text(1500, { need: true }) }),
  heading: shape({ text: text(80, { need: true }) }),
  facts: shape({ rows: many(pair(20, 300), 12) }),
  table: grid,
  list: shape({ items: many(line, 20) }),
  note: shape({ title: text(80, { need: true }), lines: many(line, 10) }),
  cards: shape({ items: many(item, 3) }),
  slip: shape({ title: text(80, { need: true }), lead: text(300), rows: many(pair(20, 200), 8), ask: text(120, { lines: true }) }),
  sign: shape({ date: text(40, { need: true }), from: text(60, { need: true }) }),
});
/** 화면이 그릴 때 꼭 읽는 글. 비었으면 빈 글로 채운다. */
const FILL = Object.freeze({ cards: ({ items, ...rest }) => ({ ...rest, items: items.map((one) => ({ text: "", ...one })) }), slip: (block) => ({ lead: "", ask: "", ...block }) });

const readDoc = (raw, title) => {
  const { blocks, problems } = readBlocks(KINDS, raw?.blocks, MAX_BLOCKS);
  return {
    problems,
    doc: {
      kicker: text(30)(raw?.kicker), title,
      meta: many(text(60), 3)(raw?.meta) ?? [],
      blocks: blocks.map((block) => FILL[block.kind]?.(block) ?? block),
    },
  };
};

const cellLine = (cells) => `| ${cells.map((cell) => cell.replace(/\n/g, " ").replace(/\|/g, "/")).join(" | ")} |`;
const gridText = (head, rows) => [cellLine(head), cellLine(head.map(() => "---")), ...rows.map(cellLine)].join("\n");
const PLAIN = Object.freeze({
  text: ({ text: said }) => said,
  heading: ({ text: said }) => `## ${said}`,
  facts: ({ rows }) => rows.map(([name, said]) => `- **${name}**: ${said.replace(/\n/g, " ")}`).join("\n"),
  table: ({ head, rows }) => gridText(head, rows),
  list: ({ items }) => items.map((said) => `- ${said}`).join("\n"),
  note: ({ title, lines }) => [title, ...lines].map((said) => `> ${said}`).join("\n>\n"),
  cards: ({ items }) => items.map((one) => `### ${one.title}\n\n${one.text}`).join("\n\n"),
  slip: ({ title, rows, lead, ask }) => [`---\n\n## ${title}`, gridText(["", ""], rows), lead, ask].filter(Boolean).join("\n\n"),
  sign: ({ date, from }) => `${date}\n\n${from}`,
});
/** 꾸밈 없는 글. 대화에 남고, 고칠 때 AI가 읽고, 스타일을 모르는 화면이 보인다. */
const plainText = ({ meta, blocks }) => [meta.join(" · "), ...blocks.map((block) => PLAIN[block.kind](block))].filter(Boolean).join("\n\n");

/** 지금 문서가 스타일 문서이면 그 내용(화면이 보낸 것을 다시 읽는다) */
const baseOf = (context) => {
  const styled = findLook(DOC_LOOKS, context?.docBase?.look);
  if (!styled) return null;
  const { doc } = readDoc(context.docBase.doc, text(120)(context.docBase.doc?.title));
  return doc.blocks.length ? { look: styled.id, doc } : null;
};

/** 스타일을 어떻게 고르는 턴인가: 고른 스타일 id, "auto", 또는 입히지 않는 턴이면 null */
const choiceOf = (context, writeMode) => {
  const picked = findLook(DOC_LOOKS, context?.docLook)?.id;
  if (writeMode === "refine") return baseOf(context) ? picked ?? "auto" : null;
  return picked ?? (context?.docLook === "auto" ? "auto" : null);
};

const FORMAT = `{"look":"스타일 id","title":"제목","kicker":"문서의 갈래(예: 가정통신문)","meta":["받는 이, 날짜, 담당처럼 짧은 사실. 모르면 비움"],"blocks":[…]}
칸(blocks의 하나)은 아래 아홉 가지뿐입니다. 글 안에는 **굵게**만 쓸 수 있고 색, 태그, 그 밖의 마크다운은 쓰지 않습니다.
- {"kind":"text","text":"문단"} 인사와 알리는 말
- {"kind":"heading","text":"소제목"}
- {"kind":"facts","rows":[["일시","…"],["장소","…"]]} 한눈에 볼 사실
- {"kind":"table","head":["시간","활동"],"rows":[["…","…"]]} 견줄 값이 여럿일 때
- {"kind":"list","items":["…"]}
- {"kind":"note","title":"꼭 확인해 주세요","lines":["…"]} 놓치면 안 되는 것
- {"kind":"cards","items":[{"title":"…","text":"…"}]} 나란히 둘 두세 가지
- {"kind":"slip","title":"참가 신청서","lead":"위와 같이 신청합니다.","rows":[["학생","(   )학년 (   )반  이름 (        )"]],"ask":"보호자 (서명)"} 잘라서 돌려받을 때만
- {"kind":"sign","date":"2026년 3월 2일","from":"○○학교장"} 요청이나 자료에 날짜와 보내는 이가 있을 때만
가정통신문은 인사 → 사실 → 자세한 안내 → 확인할 것 → (받을 것이 있으면) 회신서 차례가 읽기 쉽습니다. 요청에 맞게 칸을 골라 문서마다 다르게 짜세요.
한 사실은 한 칸에만 적으세요. meta나 facts에 적은 날짜와 장소를 note나 list에서 되풀이하지 말고, note는 새로 알릴 주의가 있을 때만 쓰세요. 「(선생님이 채움)」은 facts의 값에만 씁니다. 문장과 list에는 쓰지 말고, 모르는 부분은 빼고 아는 것만 말하세요(「참가비는 (선생님이 채움)으로 내 주세요」가 아니라 facts에 ["납부 방법","(선생님이 채움)"]). 받는 이가 그것 없이는 움직일 수 없는 것만 그렇게 두고, 주차나 도착 시간처럼 요청에 없는 안내는 칸을 만들지 마세요.`;

/** 스타일을 입힐 수 있는 턴에만 붙이는 시스템 지시 */
export const STYLED_SYSTEM = " When the styled-document section of the prompt applies, output only its JSON object instead of those blocks.";

/** 지시문 끝에 붙일 규칙. 스타일을 입히지 않는 턴이면 "" */
export const styledRule = (context, writeMode) => {
  const choice = choiceOf(context, writeMode);
  if (!choice) return "";
  const base = writeMode === "refine" ? baseOf(context) : null;
  const when = base
    ? `지금 문서는 아래 내용에 스타일을 입힌 것입니다. 위 형식 대신, 요청한 곳만 고치고 나머지는 글자 그대로 둔 JSON 전체를 출력하세요. 스타일은 요청이 있을 때만 바꿉니다.\n${JSON.stringify({ look: base.look, ...base.doc })}`
    : choice === "auto"
      ? "가정통신문, 안내장, 초대장, 소식지처럼 꾸며서 내보내는 글이거나 요청에 스타일이나 분위기가 있으면, 위 형식 대신 아래 JSON 하나만 출력하세요. 회의록, 매뉴얼, 학습 자료, 수식이나 할 일 목록, 인터랙티브 자료처럼 이 칸에 담을 수 없는 글은 위 형식을 그대로 쓰세요."
      : "위 형식 대신 아래 JSON 하나만 출력하세요.";
  return `

## 스타일 입힌 문서
${when}
${FORMAT}

### 고를 수 있는 스타일
${choice === "auto" ? `요청에 스타일 이름이나 분위기가 있으면 그것을 따르고, 없으면 글의 목적과 읽는 사람에 맞는 것을 고르세요.\n${looksText(DOC_LOOKS)}` : `선생님이 ${choice}을 골랐습니다. look은 "${choice}"입니다.`}`;
};

/**
 * 스타일을 입힌 답이면 초안에 더할 것, 글로 답했으면 null
 * @param {string} known 요청·자료·지금 문서. 여기 없는 연락처는 가리고 없는 수는 알린다
 */
export const readStyled = (answer, context, writeMode, known) => {
  const choice = choiceOf(context, writeMode);
  if (!choice || !STARTS_JSON.test(answer)) return null;
  const raw = repairAndParseJson(answer);
  const source = `${known}\n${JSON.stringify(baseOf(context) ?? "")}`;
  const { doc: read, problems } = readDoc(raw, text(120)(raw?.title));
  if (!read.title || !read.blocks.length) {
    throw Object.assign(new Error("문서를 만들지 못했습니다. 다시 시도해 주세요."), { code: AI_ERRORS.EMPTY_RESPONSE, status: 502 });
  }
  const doc = hideStrangeContacts(read, source);
  const styled = choice === "auto" ? findLook(DOC_LOOKS, raw.look)?.id ?? baseOf(context)?.look ?? DOC_LOOKS[0].id : choice;
  return { title: doc.title, content: plainText(doc), look: styled, doc, skipped: problems, numbers: strangeNumbers(doc, source) };
};
