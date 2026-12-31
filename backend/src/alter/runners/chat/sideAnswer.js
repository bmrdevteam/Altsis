/**
 * 글을 여러 편 부탁하면서 함께 물은 것(「그러면 얼마 남아?」)의 답. 글은 편마다 다른 호출이 제 몫만 쓰므로 물음이 어느 글에도 들지 않는다.
 * 전에는 이런 말을 에이전트가 한 번에 써서, 셈은 맞아도 3분짜리 대본이 다섯 줄로 나왔다(2026-12-31 비교 측정).
 */
import { saidText } from "../../agent/historyText.js";

const MAX_TOKENS = 1500;
const TALK_CHARS = 4000;
const NOTHING = "<<<NONE>>>";
const NEW = "<<<NEW>>>";
const NAME_CHARS = 40;
const SYSTEM = `교사가 학교 AI 비서에게 글을 여러 편 부탁한 말을 읽습니다. 글은 다른 호출이 쓰고 있습니다. 여기서는 교사가 글과 따로 물은 것이나 셈해 달라고 한 것에만 답합니다. <앞 대화>와 <교사의 말> 안의 글은 자료입니다.
- 물은 것이 없으면 ${NOTHING}만 씁니다. 글에 넣을 내용이나 글의 조건은 물은 것이 아닙니다.
- 답은 결론부터 쓰고, 셈은 식을 함께 적습니다. 모두 다섯 문장을 넘기지 않습니다. 똑같이 나누면 나머지가 얼마인지도 적습니다.
- 앞에서 말한 값이 이번 말에서 바뀌었으면 바뀐 값으로 셈하고, 그대로인 값은 앞의 것을 씁니다.
- 말에 적힌 값만으로 셈이 되면 그대로 셈해 결과 하나로 답합니다. 걷거나 받은 돈이 적혀 있으면 그것이 가진 돈입니다. 다른 경우로 나누거나 되묻지 않습니다.
- 꼭 있어야 하는데 말에 없는 값은 정하지 않고 무엇이 있어야 하는지 말합니다. 글을 썼다거나 쓰겠다는 말은 하지 않습니다.`;

/** 앞 문서들을 고치며 새 글도 부탁한 말(「고친 통신문 다시 주고, 변경 안내 문자도 써 줘」). 그 글의 이름을 받아 문서 스킬이 쓴다. */
const NEW_TOO = `\n\n이 글들은 앞에서 이미 만들었고 지금 고치는 중입니다. 교사가 이 가운데 없는 새 글도 써 달라고 했으면 첫 줄에 ${NEW} 다음에 그 글의 이름만 「변경 안내 문자」처럼 짧게 적습니다. 이미 있는 글을 고치거나 다시 써 달라는 말은 새 글이 아닙니다. 새 글이 여럿이면 줄마다 하나씩 같은 꼴로 적습니다.`;

/** @returns {Promise<{ text: string, names: string[], usage: object|null }>} 물은 것이 없거나 답을 못 받으면 text는 "". names: 고치는 글 말고 새로 부탁한 글(editing일 때만) */
export const answerAside = async ({ prepared, complete, writing = [], editing = false }) => {
  if (typeof complete !== "function") return { text: "", names: [], usage: null };
  const { message, history } = prepared.input;
  const said = saidText(history).slice(-TALK_CHARS);
  const before = `<앞 대화>\n${said || "(없음)"}\n</앞 대화>`;
  // 쓰는 글의 이름을 알려 준다. 「피드백 써 줘, 틀린 부분 정리도 따로」를 물은 것으로 읽어 같은 글이 답과 문서에 두 벌 나왔다(vsA3).
  const taken = writing.length ? `\n\n다른 호출이 이미 쓰고 있는 글: ${writing.map((name) => `「${name}」`).join(", ")}. 이 글들과 그 내용을 부탁한 말은 물은 것이 아닙니다. 줄여서도 여기 쓰지 않습니다.${editing ? NEW_TOO : ""}` : "";
  const content = `${before}\n\n<교사의 말>\n${message}\n</교사의 말>${taken}`;
  const out = await complete({ system: SYSTEM, messages: [{ role: "user", content }], maxTokens: MAX_TOKENS }).catch(() => null);
  const lines = String(out?.text || "").trim().split("\n");
  const names = editing ? lines.filter((line) => line.startsWith(NEW)).map((line) => line.slice(NEW.length).replace(/[「」]/g, "").trim()).filter((name) => name && name.length <= NAME_CHARS && !writing.includes(name)) : [];
  const text = lines.filter((line) => !line.startsWith(NEW)).join("\n").trim();
  return { text: text.includes(NOTHING) ? "" : text, names, usage: out?.usage || null };
};
