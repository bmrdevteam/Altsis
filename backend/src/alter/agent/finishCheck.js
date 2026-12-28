/**
 * 고친 문서를 대화 전체에 비춰 마지막으로 맞춘다.
 *
 * 초안 검토(reviewDraft.js)는 고친 턴에 새로 들어간 줄만 본다. 그래서 고친 곳에 딸린 자리를 아무도 보지 않았다:
 * 7회차 주제만 바뀌고 활동은 옛것(ch-18b), 인원을 정했는데 「확정 후 최종 수정한다」가 남음(ch-13c), 최종 보고서에 「확인 필요: 처음 주신
 * 71,000원과 다름」(ch-07c). 이어 고치는 업무 100번 가운데 손볼 것이 남은 54번의 잦은 까닭이었다(2026-12-29 full8·full9).
 * 지어내지 못하게, 대화와 문서에 없던 수가 든 바꿀 곳은 코드가 버린다.
 */
import { droppedGivenValues } from "../core/draftChecks.js";
import { reviewedText } from "../core/reviewEdits.js";
import { proseField } from "../core/webPage.js";

const MAX_CHARS = 12000;
const MIN_CHARS = 80;
const MAX_EDITS = 6;
const SAID_CHARS = 8000;
const NOTE_CHARS = 60;
/** 이보다 많이 줄거나 늘면 맞춘 것이 아니라 다시 쓴 것이다. */
const LEAST = 0.8;
const MOST = 1.2;

const SYSTEM = [
  "당신은 이 문서를 오늘 그대로 내보낼 교사입니다. <said>는 사용자가 차례로 한 말, <before>는 이번에 고치기 전 문서, <doc>은 고친 문서입니다. 아래 네 가지만 찾아 고칩니다.",
  "1) 이번에 바뀐 이름·값·주제에 딸려 함께 바뀌어야 하는데 옛것으로 남은 곳: 같은 표 줄의 다른 칸(주제가 바뀌었는데 활동·산출물은 옛 주제), 제목·개요·뒤 단계에서 같은 것을 가리키는 말, 앞에서 정한 규칙과 부딪치는 줄.",
  "2) 사용자가 이미 정해 준 일을 아직 정하지 않은 것처럼 적은 곳(「확인 필요」, 「확정 후 수정」, 「처음 주신 값과 다름」), 그리고 읽을 사람이 아니라 부탁한 사용자에게 하는 말이나 작업 메모. 그 줄이나 그 말만 뺍니다.",
  "3) <said>에서 사용자가 하라고 한 것 가운데 <doc>에 빠졌거나 다르게 된 곳(개수, 넣을 줄, 뺄 말, 자리, 모양).",
  "4) 읽는 사람이 다른 뜻으로 알게 되는 곳: 줄이다가 가리키는 말이 바뀐 문장, 학생이 할 일에 답이 미리 적힌 곳.",
  "아직 아무도 정해 주지 않은 값의 「(추후 안내)」는 그대로 둡니다. 말투를 다듬거나 내용을 늘리지 않고, 새 사실·수·이름을 만들지 않습니다. 사용자가 그대로 두라고 한 곳은 1)이나 2)일 때만 고칩니다. 확실하지 않으면 고치지 않습니다. 대부분의 문서는 고칠 곳이 없습니다.",
  `답은 JSON 하나만 씁니다. 고칠 곳이 없으면 {"edits":[]}. 있으면 {"edits":[{"find":"<doc>에서 글자 그대로 옮긴 부분","replace":"바꿀 글","note":"무엇을 어떻게 맞췄는지 한국어 한 구절"}]}. 많아야 ${MAX_EDITS}개이고, find는 <doc>에 한 번만 나오게 앞뒤 글자를 넣어 잡습니다.`,
].join("\n");

const NUMBER = /\d[\d,]*/g;
const numbersIn = (text) => (String(text || "").match(NUMBER) || []).map((one) => one.replace(/,/g, ""));

const editsFrom = (raw) => {
  const text = String(raw || "");
  try {
    const data = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    return Array.isArray(data?.edits) ? data.edits : [];
  } catch {
    return [];
  }
};

/** @returns {Promise<{ draft: object, notes: string[] }>} 맞춘 초안과 맞춘 곳. 고칠 것이 없거나 받을 수 없으면 원래 초안. */
export const finishDoc = async ({ draft, prior = "", said = [], generate }) => {
  const same = { draft, notes: [] };
  const field = draft?.kind === "document" ? proseField(draft) : null;
  const doc = field ? String(draft[field] || "") : "";
  if (!prior || doc === prior || doc.length < MIN_CHARS || doc.length > MAX_CHARS || typeof generate !== "function") return same;
  const told = said.map((one, at) => `${at + 1}. ${one}`).join("\n").slice(-SAID_CHARS);
  try {
    const turn = await generate({
      systemInstruction: SYSTEM,
      messages: [{ role: "user", content: `<said>\n${told}\n</said>\n<before>\n${String(prior).slice(0, MAX_CHARS)}\n</before>\n<doc>\n${doc}\n</doc>` }],
      tools: [],
      toolChoice: "none",
      forceFinal: true,
    });
    const known = new Set(numbersIn([told, prior, doc].join("\n")));
    const edits = editsFrom(turn?.text)
      .filter((one) => typeof one?.find === "string" && typeof one.replace === "string" && doc.includes(one.find) && one.find !== one.replace && numbersIn(one.replace).every((n) => known.has(n)))
      .slice(0, MAX_EDITS);
    if (!edits.length) return same;
    const after = reviewedText({ edits }, doc, { whole: true }).trim();
    if (!after || after.length < doc.length * LEAST || after.length > doc.length * MOST) return same;
    if (droppedGivenValues({ request: said.at(-1) || "", before: doc, after }).length) return same;
    const notes = edits.map((one) => String(one.note || "").replace(/\s+/g, " ").trim().slice(0, NOTE_CHARS)).filter(Boolean);
    return { draft: { ...draft, [field]: after }, notes };
  } catch {
    return same;
  }
};

/** 답 끝에 붙일 말. 사용자가 시키지 않은 자리를 말없이 고치지 않는다. */
export const finishLine = (notes) => (notes.length ? `함께 맞춘 곳: ${notes.join(" / ")}` : "");
