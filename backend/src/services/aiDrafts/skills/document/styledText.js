/** 스타일 문서의 칸(styled.js)을 꾸밈 없는 글로 적는다. 글을 손질한 뒤에도 다시 적는다(services/alterDraftFields.js). */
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
export const styledText = ({ meta, blocks }) => [meta.join(" · "), ...blocks.map((block) => PLAIN[block.kind](block))].filter(Boolean).join("\n\n");
