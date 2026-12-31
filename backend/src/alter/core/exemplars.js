/**
 * 잘 쓴 견본(src/data/exemplars/*.json)을 문서를 새로 쓰는 모델에게 한 편 보여 준다. No domain imports.
 * 에이전트의 write_document(tools/lib/docTemplate.js)와 문서 스킬(services/aiSkills.js)이 같은 견본을 쓴다.
 * 학교에 저장된 같은 종류의 템플릿이 있으면 그것이 먼저다. 갈래와 견본의 기준: docs/plans/2026-12-30-school-document-dictionary.md
 */
import { readFileSync } from "node:fs";
import { paperKindOf, readerNoteOf } from "./docSkeletons.js";

const KINDS = ["report", "parent-letter", "lesson-plan", "minutes", "worksheet", "event-plan", "series-plan", "proposal", "approval", "assessment-plan", "exam", "task", "official-letter", "incident", "settlement", "agenda", "reading", "project-plan", "notice", "manual", "rules", "handover", "rubric"];
const read = (kind) =>
  JSON.parse(
    readFileSync(
      new URL(`../../data/exemplars/${kind}.json`, import.meta.url),
      "utf8",
    ),
  );
const EXEMPLARS = Object.freeze(
  Object.fromEntries(KINDS.map((kind) => [kind, read(kind)])),
);

const cell = (text) => String(text).split("\n").join("<br>");
const row = (cells) => `| ${cells.map(cell).join(" | ")} |`;
const grid = (head, rows) =>
  [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");
const pairs = (title, rows) =>
  [title, "| --- | --- |", ...rows.map(row)].join("\n");
const DRAW = {
  text: ({ text }) => text,
  heading: ({ text }) => `## ${text}`,
  facts: ({ rows }) => pairs("| 항목 | 내용 |", rows),
  table: ({ head, rows }) => grid(head, rows),
  list: ({ items }) => items.map((item) => `- ${item}`).join("\n"),
  note: ({ title, lines }) =>
    [`**${title}**`, ...lines.map((line) => `- ${line}`)].join("\n"),
  cards: ({ items }) =>
    items.map(({ title, text }) => `- **${title}**: ${text}`).join("\n"),
  slip: ({ title, lead, rows, ask }) =>
    [`---\n## ${title}`, pairs("| 항목 | 적는 곳 |", rows), lead, ask].join(
      "\n\n",
    ),
  sign: ({ date, from }) => `${date}\n\n**${from}**`,
  raw: ({ markdown }) => markdown,
};

/** 견본을 모델이 쓰는 것과 같은 마크다운으로. */
export const exemplarText = (kind) => {
  const { title, meta, blocks } = EXEMPLARS[kind].content;
  return [
    `제목: ${title}`,
    meta.join(" · "),
    ...blocks.map((block) => DRAW[block.kind](block)),
  ].join("\n\n");
};

/** 이 부탁에 보여 줄 견본의 종류. 없으면 "". 한 보호자에게 보내는 글은 가정통신문과 꼴이 달라 뺀다. */
export const exemplarKind = (request) => {
  const kind = paperKindOf(request);
  return EXEMPLARS[kind] && !readerNoteOf(request) ? kind : "";
};

/**
 * 설정 카드에서 고른 형태(core/draftShapes.js)의 견본. 앞의 것이 기본이고, 요청이 그 안의 다른 종류를 가리키면(「행사 계획」·「프로젝트 계획」) 그것을 쓴다.
 * 예전에는 형태를 골라도 견본은 요청 글에서만 정해, 「협의회 내용 정리해 줘」에 회의록을 골라도 회의록 견본이 붙지 않았다(2026-12-31).
 */
const SHAPE_KINDS = Object.freeze({
  "parent-letter": ["parent-letter"],
  notice: ["notice"],
  minutes: ["minutes"],
  plan: ["event-plan", "series-plan", "project-plan", "assessment-plan"],
  report: ["report", "incident", "settlement"],
  "lesson-plan": ["lesson-plan", "project-plan"],
  worksheet: ["worksheet", "reading", "exam"],
  manual: ["manual", "rules", "handover"],
});
const shapeExemplar = (shape, request) => {
  const kinds = SHAPE_KINDS[shape];
  const said = paperKindOf(request);
  return kinds.includes(said) ? said : kinds[0];
};

const RULE = `본받을 것은 짜임, 자세한 정도, 말투입니다. 견본의 학교·사람·장소·날짜·수·활동은 이번 일과 상관없으니 한 가지도 옮기지 않습니다.
사용자가 꼴이나 항목, 분량을 정했으면 그것이 먼저입니다. 견본에 있는 항목이라도 이번에 받은 사실이 없으면(설문, 예산, 원인, 담당, 기한, 회신서 등) 지어내지 말고 그 항목을 두지 않습니다. 「(선생님이 채움)」 같은 빈 줄로도 남기지 않습니다. 다만 사용자가 비워 두라거나 자기가 채우겠다고 한 칸은 견본에 없어도 알맞은 자리에 이름을 적고 값만 「(선생님이 채움)」으로 둡니다. 받은 사실은 말한 사람의 담당·역할까지 빠짐없이 쓰되, 맨 앞 요약 말고는 같은 내용을 두 번 적지 않습니다.`;

/**
 * 견본 한 편과 본받는 법. 맞는 견본이 없으면 "".
 * @param {string} shape 설정 카드에서 고른 형태. 고르지 않았으면 요청 글에서 정한다
 */
export const exemplarNote = (request, shape = "") => {
  const kind = Object.hasOwn(SHAPE_KINDS, shape) ? shapeExemplar(shape, request) : exemplarKind(request);
  if (!kind) return "";
  const { name, why, plan } = EXEMPLARS[kind]; // plan: 계획서처럼 받지 않은 것도 짜 줘야 하는 종류의 말
  return `이번 문서와 같은 종류의 잘 쓴 견본(${name})입니다. ${RULE}${plan ? `\n다만 ${plan}` : ""}\n이 견본이 좋은 까닭:\n${why.map((one) => `- ${one}`).join("\n")}\n\n<견본>\n${exemplarText(kind)}\n</견본>`;
};

const BUYING = "구입";

/** 결재 양식의 본문에 쓰는 글의 종류. 품의·행사 결재·밖으로 보내는 공문. */
const FILED_KINDS = ["proposal", "approval", "official-letter"];
const LETTER = "공문";
const filedKind = (request) => {
  const said = paperKindOf(request);
  // 「공문 기안해 줘」는 기안이라는 말이 먼저 걸리지만 쓰는 글은 밖으로 보내는 공문이다
  const kind = said === "approval" && String(request).includes(LETTER) ? "official-letter" : said;
  if (FILED_KINDS.includes(kind)) return kind;
  return String(request || "").includes(BUYING) ? "proposal" : "";
};

/**
 * 결재 양식의 본문 자리에 쓸 글의 견본. 문서가 아니라 본문만 보인다: 제목·수신·결재란은 양식에 있다. 결재 글이 아니면 "".
 * 응답 스킬(services/aiSkills.js)과 양식 채우기(tools/lib/formalSheet.js)가 같이 쓴다.
 */
export const proposalBodyNote = (request) => {
  const kind = filedKind(request);
  if (!kind) return "";
  const { name, why, content } = EXEMPLARS[kind];
  const body = content.blocks.map((block) => DRAW[block.kind](block)).join("\n\n");
  return `## 본문 자리의 잘 쓴 견본(${name})\n${RULE} 학교 작성 규칙과 양식이 정한 꼴이 견본보다 먼저입니다. 받지 않은 규격·단가·수량 근거는 그 열을 두지 않습니다. 양식에 이미 있는 것(수신, 기관장 이름)은 본문에 되풀이하지 않습니다.\n이 견본이 좋은 까닭:\n${why.map((one) => `- ${one}`).join("\n")}\n\n<견본>\n${body}\n</견본>`;
};

const MADE_UP = [
  ...new Set(Object.values(EXEMPLARS).flatMap(({ madeUp }) => madeUp)),
];

/** 견본의 지어낸 이름이 결과에 새어 나왔는가. 사용자가 말한 이름이면 새어 나온 것이 아니다. */
export const exemplarLeaks = (text, given = "") =>
  MADE_UP.filter(
    (name) =>
      String(text || "").includes(name) && !String(given || "").includes(name),
  ).map(
    (name) =>
      `「${name}」 견본에 있던 이름이고 받은 적이 없음. 빼거나 받은 값으로 바꿈`,
  );
