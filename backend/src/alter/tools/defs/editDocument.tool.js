/**
 * 이 대화의 글 문서 고치기. 바꿀 곳(찾을 글 → 바꿀 글)과 끝에 붙일 글만 받아 코드가 앞 문서에 적용한다.
 *
 * 전에는 세 줄을 더해 달라는 말에도 모델이 write_document로 문서 전체를 다시 썼다(2026-12-26 teacher tc-doc-append:
 * 한 턴 22~27초, 8~11 Alt). 다시 쓰는 동안 부탁하지 않은 곳이 바뀌는 일도 여기서 났다. 바꿀 곳만 받으면 나머지는
 * 글자 그대로 남는다. 완성된 본문의 확인(셈·요일·분량·앞 문서와 견주기)과 카드는 write_document와 같은 길이다.
 */
import { z } from "zod";
import { defineTool } from "../defineTool.js";
import { chatOnly } from "../lib/chatOnly.js";
import { charCountNote } from "../../core/answerCare.js";
import { addedCountLine } from "../../core/charCount.js";
import { editMissText, editPass } from "../../core/editPass.js";
import writeDocument, { openDocOf, sameName } from "./writeDocument.tool.js";

/** 바꿀 글에서 새로 넣은 줄만. 자리를 잡으려고 옮긴 앞 문서의 줄은 뺀다. */
const newLines = ({ find, replace }) => {
  const had = new Set(find.split("\n").map((line) => line.trim()));
  return replace.split("\n").filter((line) => !had.has(line.trim())).join("\n");
};

/**
 * 바꿀 글이 하나도 없는 문서 대신, 바꿀 글이 모두 든 이 대화의 다른 문서. 없으면 null.
 * 한 턴에 1학기·2학기 문서를 둘 만든 뒤 1학기 것을 고치라는 말에, 도구는 마지막 문서(2학기)에서만 찾아 세 번 모두 실패했다
 * (2026-12-29 ch-38a, #2847 66묶음 「바꿀 글을 문서에서 찾지 못함」).
 */
const missesAll = (doc, edits, done) => editPass(doc.content, edits, done).problems.length === edits.length;
const holdsAll = (doc, edits) => editPass(doc.content, edits).problems.length === 0;
const meantDoc = ({ priorDoc: prior, turnFacts: facts = {} }, open, edits) => {
  // 방금 넣은 고침을 한 번 더 보낸 것이면 같은 글이 든 다른 문서로 옮겨 가지 않는다.
  if (!edits.length || edits.every((one) => one.replace && open.content.includes(one.replace)) || !missesAll(open, edits, facts.editsDone)) return null;
  return [prior, ...(prior?.others || [])]
    .filter((one) => one && one.title !== open.title)
    .map((one) => ({ title: one.title, content: facts.docsNow?.[one.title] ?? one.content })) // 이 턴에 이미 고친 문서는 고친 판에서 잇는다
    .find((one) => holdsAll(one, edits)) || null;
};

/** title로 부른 이 대화의 문서. 이 턴에 이미 고친 것이면 고친 판. 없으면 null. */
const calledDoc = ({ priorDoc: prior, turnFacts: facts = {} }, title) => {
  const one = [prior, ...(prior?.others || [])].find((doc) => doc && sameName(doc.title, title));
  return one ? { title: one.title, content: facts.docsNow?.[one.title] ?? one.content } : null;
};
const titlesOf = (prior) => [prior, ...(prior?.others || [])].filter(Boolean).map((one) => `「${one.title}」`).join(", ");
const noSuch = (prior) => `그 제목의 문서가 이 대화에 없습니다. 있는 문서: ${titlesOf(prior)}. title에 그대로 적어 다시 부르세요.`;

/** 같은 고침이 들어갈, 이 턴에 아직 고치지 않은 다른 문서. 모두 고치라는 말이면 이어서 부르게 이름을 준다. */
const alsoLine = ({ priorDoc: prior, turnFacts: facts = {} }, edits) => {
  const left = [prior, ...(prior?.others || [])].filter((one) => one && edits.length && !(one.title in (facts.docsNow || {})) && holdsAll(one, edits));
  return left.length ? `같은 글이 든 다른 문서가 있습니다: ${left.map((one) => `「${one.title}」`).join(", ")}. 사용자가 그 문서도 고치라고 했으면 title을 적어 문서마다 이어서 부르고, 아니면 두세요.` : "";
};

const NO_DOC = "이 대화에는 고칠 문서가 없습니다. 새 문서면 write_document로 쓰세요.";
/** write_document의 되돌림은 전체를 다시 쓰라고 한다. 여기서는 고친 본문을 들고 있으니 틀린 줄만 받는다(두 말이 함께 나가면 서로 어긋난다). */
const WHOLE_AGAIN = "문서 전체로 다시 부르세요";
const LINES_AGAIN = "그 줄들만 다시 넘기세요";
const NOTHING = "바꿀 곳(edits)이나 끝에 붙일 글(append)이 필요합니다.";

export default defineTool({
  name: "edit_document", mcp: "off",
  label: "문서 고치기",
  description:
    "이 대화에서 만든 글 문서를 고칩니다. 바꿀 곳과 끝에 붙일 글만 넘기면 나머지는 그대로 두고 고친 문서 카드를 냅니다. 저장하지 않습니다.",
  makes: "이 대화의 글 문서 고친 판",
  input: z
    .object({
      title: z.string().max(200).optional().describe("고칠 문서의 제목. 문서가 여럿이면 꼭 적고, 모두 고치라면 문서마다 한 번씩 부름"),
      edits: z
        .array(z.object({ find: z.string().min(1), replace: z.string() }).strict())
        .max(40)
        .optional()
        .describe("find는 앞 문서에서 글자 그대로, 한 곳만 가리키게"),
      append: z.string().max(12000).optional().describe("문서 맨 끝에 붙일 글"),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  promptHints: [
    "앞서 만든 문서의 일부를 바꾸거나 더하거나 빼라면 edit_document에 바꿀 곳만 넘기고 문서 전체를 다시 쓰지 마세요. 바꾼 값(날짜·시각·인원)이 다른 줄에도 있으면 그 줄도 모두 넘깁니다. 전체를 줄이거나 말투·꼴을 바꾸거나 다른 문서를 만들라면 write_document입니다.",
  ],
  // 이 대화에 글 문서가 있을 때만 싣는다(runAlterAgent deps.docOpen).
  include: (deps = {}) => chatOnly(deps) && deps.docOpen === true,
  async handler(given = {}, rawArgs = {}) {
    const open = openDocOf(given);
    if (!open) return { summary: NO_DOC, error: NO_DOC, redo: true, redoWith: "write_document" };
    const edits = Array.isArray(rawArgs.edits) ? rawArgs.edits : [];
    // 세 글을 모두 고치라는 말에 가장 나중 글만 고쳤다: 어느 문서인지 말할 칸이 없었다(#3223 89·90묶음, 6번 가운데 4번).
    const name = String(rawArgs.title || "").trim();
    const called = name && !sameName(name, open.title) ? calledDoc(given, name) : null;
    if (name && !called && !sameName(name, open.title) && given.priorDoc?.others?.length) return { summary: noSuch(given.priorDoc), error: noSuch(given.priorDoc), redo: true };
    const meant = called || (name ? null : meantDoc(given, open, edits));
    if (meant && given.turnFacts) Object.assign(given.turnFacts, { docNow: null, editsDone: [], editTail: "", editRetried: false });
    const doc = meant || open;
    const ctx = meant ? { ...given, priorDoc: meant } : given;
    const tail = String(rawArgs.append || "").trim();
    if (!edits.length && !tail) return { summary: NOTHING, error: NOTHING, redo: true, display: "바꿀 곳을 다시 찾는 중" };
    const facts = ctx.turnFacts || {};
    const passed = editPass(doc.content, edits, facts.editsDone);
    // 끝에 붙일 글은 바꿀 곳이 모두 맞은 뒤에 붙인다. 다시 부를 때 빠뜨려도 들고 있던 것을 쓴다.
    const end = tail || facts.editTail || "";
    if (passed.problems.length) {
      Object.assign(facts, { docNow: { title: doc.title, content: passed.text }, editsDone: passed.done, editTail: end });
      const why = editMissText(passed.problems, edits.length, "문서");
      return { summary: why, error: why, redo: true, display: "바꿀 곳을 다시 찾는 중" };
    }
    // 돌려보낸 뒤 같은 인자로 다시 부르면 끝에 붙일 글은 이미 들어가 있다.
    const content = end && !passed.text.trimEnd().endsWith(end) ? `${passed.text.trimEnd()}\n\n${end}` : passed.text;
    const out = await writeDocument.handler(ctx, { title: doc.title, content });
    if (!out?.redo) {
      Object.assign(facts, { editsDone: [], editTail: "", docsNow: { ...facts.docsNow, [doc.title]: facts.docNow?.content ?? content } });
      const counted = charCountNote(ctx.userMessage ?? ctx.message) ? addedCountLine([...edits.map(newLines), end]) : "";
      const also = alsoLine(given, edits);
      const told = also ? { ...out, guide: [also, out.guide].filter(Boolean).join(" ") } : out;
      return counted ? { ...told, summary: `${out.summary} ${counted}` } : told;
    }
    if (out.redoWith || !ctx.turnFacts) return out;
    // 셈·분량이 틀려 돌려보낼 때도 바꾼 본문을 들고 있어, 모델이 틀린 곳만 이어서 고친다.
    // 넣은 묶음도 기억한다: 잊으면 「같은 인자로 다시 부르세요」를 따른 모델에게 「찾는 글이 없음」이라 답하고 문서 없이 끝났다(2026-12-28 fix3358a tc-doc-keep-values).
    Object.assign(ctx.turnFacts, { docNow: { title: doc.title, content }, editsDone: passed.done, editTail: "" });
    const note = `${out.summary.split(WHOLE_AGAIN).join(LINES_AGAIN)}\n(방금 넘긴 바꿀 곳은 본문에 들어가 있습니다. 문서 전체를 쓰지 말고, 바뀐 본문에서 틀린 곳만 edit_document로 다시 넘기세요.)`;
    return { ...out, summary: note, error: note };
  },
});
