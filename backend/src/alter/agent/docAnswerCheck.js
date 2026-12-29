/**
 * 문서와 함께 나가는 답을 그 문서와 대조한다(#2896: 45분 시간표 문서를 두고 답은 「90분 기준」, 2026-12-26 teacher·#2847:
 * 문서에 없는 「검토·승인 칸을 비워 두었습니다」). 문서는 검토를 거치며 바뀌므로 다 만든 문서로 마지막에 한 번 본다.
 * 고친 턴은 앞 문서도 준다: 고친 뒤의 문서만 보고 「보기를 뺐습니다」를 「이미 3지선다라 바꾸지 않았습니다」로 뒤집었다(#2847 11묶음).
 * 판단은 검토 모델이 하고, 코드는 고친 답이 원래 답에서 멀어지거나 근거 없는 값을 늘리지 않았는지만 본다.
 */
import { hasSelfTalk } from "../core/selfTalk.js";
import { absentQuotes } from "../core/editTruth.js";

const SYSTEM = `너는 문서와 함께 보낼 답을 그 문서와 대조하는 검사기다. 답이 문서를 다르게 설명하는 문장만 찾는다:
- 문서에 적힌 값(수업 시간, 날짜, 시각, 금액, 인원, 점수, 개수)과 다른 값을 문서의 것이라고 말함
- 문서에 없는 항목·칸·내용을 넣었다거나 비워 두었다고 말함, 문서에 있는 것을 없다고 말함
- [요청]이 시키지 않은 일을 못 했다거나, 그 일을 하려면 무엇을 알려 달라고 말함(문서를 부탁했는데 「채점할 활동을 찾지 못했습니다」)
- [앞 문서]와 견주어 바뀌지 않은 것을 고쳤다고 말하거나, 문서에 없는 것을 그대로 두었다고 말함
- [코드가 찾은 것]에 적힌 말을 문서에 넣었다거나 그 말로 바꾸었다고 말함
[문서]는 이번 요청을 이미 반영한 결과다. 답이 뺐다고 한 것이 [문서]에 없고 바꿨다고 한 것이 바뀐 꼴로 있는 것은 맞는 말이다. 「이미 그렇게 되어 있어 바꾸지 않았다」로 고치지 않는다.
어긋남이 아닌 것: 사용자에게 확인을 부탁하는 말, 문서의 값으로 셈한 값(합계, 1인당), 글자 수, 다음 할 일, 이번에 바꾼 일을 말하는 문장, 학교 자료에서 찾은 일정, 사용자가 준 틀린 값을 짚는 말, 줄여 말한 것, 확인 카드·캘린더·활동처럼 문서 밖의 일을 말하는 문장.
어긋난 문장이 없으면 OK 두 글자만 쓴다. 있으면 그 문장만 문서에 맞게 고치거나 뺀 답 전체를 쓴다. 나머지 문장·줄바꿈·목록·말투·언어는 한 글자도 바꾸지 않는다. 설명이나 머리말은 쓰지 않는다.
그다음 한 가지를 더 본다. 여기서 [요청]은 [앞에서 한 말]까지다. [앞에서 한 말]이나 [앞 문서]에 있던 것은 말만 바뀌었어도 세지 않는다. [문서]가 다른 사람에게 나가거나 기록으로 남는 글(안내문·가정통신문·회의록·공문·신청서·보고서)이면, [요청]에 없는데 문서가 이미 정해진 일처럼 적은 규칙·결정·약속을 찾는다: 누구를 뽑거나 빼는 기준, 기한, 돈을 받거나 돌려주는 조건, 벌칙, 누가 무엇을 하기로 했다는 말. 틀리면 받는 사람이 손해를 보거나 학교가 지켜야 하는 것만 센다. 어떤 문서든 [요청]에 없는데 사용자가 준 것처럼 적은 사실도 센다: 사람 이름, 대상 학년, 인원과 조를 짜는 방식, 준비하거나 사는 개수, 받는 사람이 챙길 준비물, 누가 맡을 일, 회의에서 정하지 않은 결정과 다음 할 일, 날짜, 돈의 쓰임, 실제로 있었던 일로 적은 장면과 평가·소감·제언, 사용자는 제목만 준 「배운 것·들은 것」에 문서가 붙인 수치와 설명. 이런 사실은 틀리면 준비나 결과가 달라지는 것만 센다. 「제안」·「초안」·「예」라고 밝힌 것, 준 값으로 셈한 값, 비워 둔 칸, 발행일, 인사말·일반 안전 안내·교과 지식·수업 활동과 그 시간, 답이 이미 알린 것은 세지 않는다. 있으면 맨 끝에 한 줄을 더해 「[알릴 것] 」 뒤에 그 문장을 문서에서 글자 그대로 옮긴다(결과를 가장 크게 바꾸는 것부터 셋까지, 문장이 길면 그 사실이 든 부분만, 사이는 |). 없으면 이 줄을 쓰지 않는다. [후보]가 있으면 코드가 찾은 「받은 말에 없는 낱말이 많은 줄」이다. 하나씩 보고, 받는 사람이나 맡은 사람이 그대로 따라야 할 일·기한·역할·값이거나 있었던 일로 적은 것이면 그 번호를 [알릴 것] 줄에 적는다(번호 사이는 |). 인사말, 문의 안내, 표 머리, 비워 둔 칸(「추후 안내」·「정보 없음」)뿐인 줄은 고르지 않는다.`;
const MIN_ANSWER = 60;
const DOC_CHARS = 12000;
export const REQUEST_CHARS = 4000;
/** 물음에 쓴 이름표를 검사기가 답에 그대로 옮긴 것(2026-12-26 teacher 7차: 답이 「[답]」으로 시작). */
const ANSWER_MARK = "[답]";
const unmarked = (text) => (text.startsWith(ANSWER_MARK) ? text.slice(ANSWER_MARK.length).trim() : text);
const OK_RE = /^"?ok"?\.?$/i;

const valuesIn = (text) => new Set([...String(text || "").matchAll(/\d[\d,]*(?:[.:]\d+)?/g)].map((m) => m[0].replace(/,/g, "")));

/** 검사기가 찾은 「말씀에 없는데 문서가 정한 것」. 예: 정원을 넘으면 신청 순서로 뽑는다고 안내문에 넣고 네 번의 답 어디에서도 알리지 않았다(2026-12-28 teacher 24차 tx-notice-chain). */
const TELL_MARK = "[알릴 것]";
/** 2026-12-28 chain2 ch-19c: 규칙 하나만 알리고, 받지 않은 「개인 실험 기준」과 그에 맞춘 개수는 규칙이 아니라서 빠졌다. */
const TELL_MAX = 3;
const TELL_CHARS = 120;
const TELL_MIN = 6;
const squash = (text) => String(text || "").replace(/[\s*_|#]/g, "");
const UNTIL = "까지";
/** 사용자가 준 기한을 말만 바꿔 적은 줄인가(「7일까지 비우기」 → 「2027년 1월 7일(목)까지 … 비워 주세요」). 해만 다르고 수가 모두 이미 나온 것이면 그렇다(fix3351a tc-doc-merge). */
const saidDeadline = (one, known) => {
  const values = [...valuesIn(one)].filter((value) => value.length < 4);
  return one.includes(UNTIL) && values.length > 0 && values.every((value) => known.has(value));
};
/** 준 말을 순서만 바꿔 적은 줄인가: 낱말(앞 두 글자)과 수가 모두 이미 나왔다. 사실까지 알리게 하면서 받은 값이 함께 걸리지 않게 한다. */
const onlyRestates = (one, seen, known) =>
  (one.match(/\p{L}{2,}/gu) || []).every((word) => seen.includes(word.slice(0, 2))) && [...valuesIn(one)].every((value) => known.has(value));
/** 앞에서 받았거나 앞 문서에 있던 줄을 말만 바꿔 적은 것. 「맞벌이 가정 먼저」라고 준 조건을 다음 턴에 「말씀에 없어 제가 정해 넣은 내용」이라 했다(2026-12-28 chain ch-10b, 두 회차 모두). */
const REWORDED = 0.85;
const rewords = (one, earlier) => {
  const words = one.match(/\p{L}{2,}/gu) || [];
  const seen = squash(earlier);
  const values = valuesIn(earlier);
  return words.length > 2 && words.filter((word) => seen.includes(word.slice(0, 2))).length >= words.length * REWORDED && [...valuesIn(one)].every((value) => values.has(value));
};
/**
 * 받은 말에 없는 낱말이 많은 문장(번호를 붙여 검사기에 준다). 문서 전체에서 스스로 찾으라고 하면 거의 못 찾아, 덧붙인 의무와 기한이
 * 있는 문서 65개 중 8개에서만 알렸다(2026-12-29 tell1~3). 종류를 더 적어 주어도 늘지 않았다.
 */
const CANDIDATES = 12;
const NEW_SHARE = 0.5;
const candidatesIn = (content, earlier) => {
  const seen = squash(earlier);
  return String(content)
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .flatMap((line) => line.replace(/^[\s>\-*|]+|[\s|]+$/g, "").replace(/\*\*/g, "").split(/(?<=\p{L}\.)\s+/u))
    .filter((one) => {
      const words = one.match(/\p{L}{2,}/gu) || [];
      return words.length > 2 && one.length <= TELL_CHARS && words.filter((word) => seen.includes(word.slice(0, 2))).length < words.length * NEW_SHARE;
    })
    .slice(0, CANDIDATES);
};
/** 문서에 글자 그대로 있고, 사용자의 말·조회한 자료·앞 문서·답에는 없는 것만 남긴다. */
const toTell = ({ line, content, known, earlier, candidates = [] }) => {
  const doc = squash(content);
  const seen = squash(known);
  const values = valuesIn(known);
  return line
    .split("|")
    .map((one) => (candidates[(one.trim().length < 4 ? Number.parseInt(one, 10) : 0) - 1] || one).trim().replace(/^[「"\-\s]+|[」"\s]+$/g, "").replace(/\*/g, ""))
    .filter((one) => squash(one).length >= TELL_MIN && one.length <= TELL_CHARS && doc.includes(squash(one)) && !seen.includes(squash(one)) && !saidDeadline(one, values) && !onlyRestates(one, seen, values) && !rewords(one, earlier))
    .slice(0, TELL_MAX);
};
const withTold = (text, told) => (told.length ? `${text}\n\n확인해 주세요. 말씀에 없어 제가 정해 넣은 내용입니다: ${told.map((one) => `「${one}」`).join(", ")}` : text);

/** 고친 답을 받아도 되는가: 길이가 비슷하고, 처음 답·문서·요청에 없던 수가 새로 생기지 않았다. */
const acceptable = ({ before, after, content, request }) => {
  if (!after || after === before || after.length < before.length * 0.6 || after.length > before.length * 1.3 + 40 || hasSelfTalk(before, after)) return false;
  const known = valuesIn([before, content, request].join("\n"));
  return [...valuesIn(after)].every((value) => known.has(value));
};

/** @returns {Promise<string>} 내보낼 답 */
export const matchDocAnswer = async ({ text, draft, request = "", said = "", prior = "", known = "", tells = true, generate }) => {
  const before = String(text || "").trim();
  const content = draft?.kind === "document" ? String(draft.content || "") : "";
  if (before.length < MIN_ANSWER || !content || content.length > DOC_CHARS || typeof generate !== "function") return text;
  const absent = absentQuotes({ text: before, content, known: [request, prior, known, draft.title].join("\n") });
  const candidates = tells ? candidatesIn(content, [said, request, prior].join("\n")) : [];
  try {
    const turn = await generate({
      systemInstruction: SYSTEM,
      messages: [
        {
          role: "user",
          content: [...(said ? [`[앞에서 한 말] 사용자가 앞 턴에 준 것\n${String(said).slice(-REQUEST_CHARS)}`] : []), `[요청]\n${String(request).slice(0, REQUEST_CHARS)}`, ...(prior && prior !== content ? [`[앞 문서] 이번에 고치기 전\n${String(prior).slice(0, DOC_CHARS)}`] : []), `[문서] ${draft.title || ""}\n${content}`, ...(absent.length ? [`[코드가 찾은 것] 답이 따옴표로 적었지만 문서와 사용자의 말에 없는 말: ${absent.map((one) => `「${one}」`).join(", ")}`] : []), ...(candidates.length ? [`[후보]\n${candidates.map((one, at) => `${at + 1}. ${one}`).join("\n")}`] : []), `${ANSWER_MARK}\n${before}`].join("\n\n"),
        },
      ],
    });
    const [checked, line = ""] = String(turn?.text || "").split(TELL_MARK);
    const after = unmarked(checked.trim());
    const kept = !OK_RE.test(after) && acceptable({ before, after, content, request }) ? after : text;
    return withTold(kept, tells ? toTell({ line: line.trim().split("\n")[0], content, known: [request, prior, known, kept].join("\n"), earlier: [said, request, prior].join("\n"), candidates }) : []);
  } catch {
    return text;
  }
};
