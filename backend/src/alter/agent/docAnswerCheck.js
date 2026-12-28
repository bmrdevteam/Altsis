/**
 * 문서와 함께 나가는 답을 그 문서와 대조한다(#2896: 45분 시간표 문서를 두고 답은 「90분 기준」, 2026-12-26 teacher·#2847:
 * 문서에 없는 「검토·승인 칸을 비워 두었습니다」). 문서는 검토를 거치며 바뀌므로 다 만든 문서로 마지막에 한 번 본다.
 * 고친 턴은 앞 문서도 준다: 고친 뒤의 문서만 보고 「보기를 뺐습니다」를 「이미 3지선다라 바꾸지 않았습니다」로 뒤집었다(#2847 11묶음).
 * 판단은 검토 모델이 하고, 코드는 고친 답이 원래 답에서 멀어지거나 근거 없는 값을 늘리지 않았는지만 본다.
 */
import { hasSelfTalk } from "../core/selfTalk.js";
import { absentQuotes } from "../core/editTruth.js";
import { TELL_MARK, tellNew, valuesIn } from "./docTellCheck.js";

const SYSTEM = `너는 문서와 함께 보낼 답을 그 문서와 대조하는 검사기다. 답이 문서를 다르게 설명하는 문장만 찾는다:
- 문서에 적힌 값(수업 시간, 날짜, 시각, 금액, 인원, 점수, 개수)과 다른 값을 문서의 것이라고 말함
- 문서에 없는 항목·칸·내용을 넣었다거나 비워 두었다고 말함, 문서에 있는 것을 없다고 말함
- [요청]이 시키지 않은 일을 못 했다거나, 그 일을 하려면 무엇을 알려 달라고 말함(문서를 부탁했는데 「채점할 활동을 찾지 못했습니다」)
- [앞 문서]와 견주어 바뀌지 않은 것을 고쳤다고 말하거나, 문서에 없는 것을 그대로 두었다고 말함
- [코드가 찾은 것]에 적힌 말을 문서에 넣었다거나 그 말로 바꾸었다고 말함
[문서]는 이번 요청을 이미 반영한 결과다. 답이 뺐다고 한 것이 [문서]에 없고 바꿨다고 한 것이 바뀐 꼴로 있는 것은 맞는 말이다. 「이미 그렇게 되어 있어 바꾸지 않았다」로 고치지 않는다.
어긋남이 아닌 것: 사용자에게 확인을 부탁하는 말, 문서의 값으로 셈한 값(합계, 1인당), 글자 수, 다음 할 일, 이번에 바꾼 일을 말하는 문장, 학교 자료에서 찾은 일정, 사용자가 준 틀린 값을 짚는 말, 줄여 말한 것, 확인 카드·캘린더·활동처럼 문서 밖의 일을 말하는 문장.
어긋난 문장이 없으면 OK 두 글자만 쓴다. 있으면 그 문장만 문서에 맞게 고치거나 뺀 답 전체를 쓴다. 나머지 문장·줄바꿈·목록·말투·언어는 한 글자도 바꾸지 않는다. 설명이나 머리말은 쓰지 않는다.`;
const MIN_ANSWER = 60;
const DOC_CHARS = 12000;
export const REQUEST_CHARS = 4000;
/** 물음에 쓴 이름표를 검사기가 답에 그대로 옮긴 것(2026-12-26 teacher 7차: 답이 「[답]」으로 시작). */
const ANSWER_MARK = "[답]";
const unmarked = (text) => (text.startsWith(ANSWER_MARK) ? text.slice(ANSWER_MARK.length).trim() : text);
const OK_RE = /^"?ok"?\.?$/i;


/** 고친 답을 받아도 되는가: 길이가 비슷하고, 처음 답·문서·요청에 없던 수가 새로 생기지 않았다. */
const acceptable = ({ before, after, content, request }) => {
  if (!after || after === before || after.length < before.length * 0.6 || after.length > before.length * 1.3 + 40 || hasSelfTalk(before, after)) return false;
  const known = valuesIn([before, content, request].join("\n"));
  return [...valuesIn(after)].every((value) => known.has(value));
};

const matched = async ({ text, before, content, title, request, said, prior, known, generate }) => {
  const absent = absentQuotes({ text: before, content, known: [request, prior, known, title].join("\n") });
  const parts = [
    said ? `[앞에서 한 말] 사용자가 앞 턴에 준 것\n${String(said).slice(-REQUEST_CHARS)}` : "",
    `[요청]\n${String(request).slice(0, REQUEST_CHARS)}`,
    prior && prior !== content ? `[앞 문서] 이번에 고치기 전\n${String(prior).slice(0, DOC_CHARS)}` : "",
    `[문서] ${title || ""}\n${content}`,
    absent.length ? `[코드가 찾은 것] 답이 따옴표로 적었지만 문서와 사용자의 말에 없는 말: ${absent.map((one) => `「${one}」`).join(", ")}` : "",
    `${ANSWER_MARK}\n${before}`,
  ];
  try {
    const turn = await generate({ systemInstruction: SYSTEM, messages: [{ role: "user", content: parts.filter(Boolean).join("\n\n") }] });
    const after = unmarked(String(turn?.text || "").split(TELL_MARK)[0].trim());
    return !OK_RE.test(after) && acceptable({ before, after, content, request }) ? after : text;
  } catch {
    return text;
  }
};

/**
 * 답을 문서에 맞추는 일과 지어낸 것을 찾는 일을 따로, 동시에 묻는다. 한 물음에 둘을 맡기면 뒤의 것이 빠졌다
 * (2026-12-29 연습 두 판: 문서를 낸 턴 211번 가운데 33번만 알림, 채점은 「일부만 알림」을 가장 잦은 잘못으로 꼽음).
 * @returns {Promise<string>} 내보낼 답
 */
export const matchDocAnswer = async ({ text, draft, request = "", said = "", prior = "", known = "", tells = true, generate }) => {
  const before = String(text || "").trim();
  const content = draft?.kind === "document" ? String(draft.content || "") : "";
  if (before.length < MIN_ANSWER || !content || content.length > DOC_CHARS || typeof generate !== "function") return text;
  const about = { before, content, title: draft.title, request, said, prior, known, generate };
  const [kept, tell] = await Promise.all([matched({ text, ...about }), tells ? tellNew(about) : null]);
  return tell ? tell(kept) : kept;
};
