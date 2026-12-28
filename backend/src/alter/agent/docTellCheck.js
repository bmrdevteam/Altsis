/**
 * 문서가 스스로 정한 것과, 고치면서 말없이 빠뜨린 것을 찾아 답 끝에 알린다. 답을 문서에 맞추는 일(docAnswerCheck.js)과 따로 묻는다.
 * 코드가 후보를 뽑고 검토 모델이 고른다. 고른 것도 코드가 다시 거른다.
 */
import { asksShorter } from "../routing/rules/intoDoc.js";

const SYSTEM = `너는 학교 문서에서 사용자에게 꼭 알려야 할 것을 고르는 검사기다. 두 가지를 본다.
1. 받은 말에 없는데 문서가 정한 것. 받은 말은 [요청]과 [앞에서 한 말]이다. [앞에서 한 말]이나 [앞 문서]에 있던 것은 말만 바뀌었어도 세지 않는다. [문서]가 다른 사람에게 나가거나 기록으로 남는 글(안내문·가정통신문·회의록·공문·신청서·보고서)이면, [요청]에 없는데 문서가 이미 정해진 일처럼 적은 규칙·결정·약속을 찾는다: 누구를 뽑거나 빼는 기준, 기한, 돈을 받거나 돌려주는 조건, 벌칙, 누가 무엇을 하기로 했다는 말. 틀리면 받는 사람이 손해를 보거나 학교가 지켜야 하는 것만 센다. 어떤 문서든 [요청]에 없는데 사용자가 준 것처럼 적은 사실도 센다: 사람 이름, 대상 학년, 인원과 조를 짜는 방식, 준비하거나 사는 개수, 받는 사람이 챙길 준비물, 누가 맡을 일, 회의에서 정하지 않은 결정과 다음 할 일, 날짜, 돈의 쓰임, 실제로 있었던 일로 적은 장면과 평가·소감·제언. 이런 사실은 틀리면 준비나 결과가 달라지는 것만 센다. 「제안」·「초안」·「예」라고 밝힌 것, 준 값으로 셈한 값, 비워 둔 칸, 발행일, 인사말·일반 안전 안내·교과 지식·수업 활동과 그 시간, 답이 이미 알린 것은 세지 않는다. 있으면 「[알릴 것] 」 뒤에 그 문장을 문서에서 글자 그대로 옮긴다(결과를 가장 크게 바꾸는 것부터 셋까지, 문장이 길면 그 사실이 든 부분만, 사이는 |). [후보]가 있으면 코드가 찾은 「받은 말에 없는 낱말이 많은 줄」이다. 하나씩 보고, 받는 사람이나 맡은 사람이 그대로 따라야 할 일·기한·역할·값이거나 있었던 일로 적은 것이면 그 번호를 [알릴 것] 줄에 적는다(번호 사이는 |). 인사말, 문의 안내, 표 머리, 비워 둔 칸(「추후 안내」·「정보 없음」)뿐인 줄은 고르지 않는다.
2. [빠진 줄]은 [앞 문서]에는 있었는데 고친 문서에서 사라졌거나 크게 달라진 줄이다. [요청]이 빼거나 바꾸라고 한 것, 요청대로 고치면 따라서 바뀌는 것, 말만 다듬었거나 문서의 다른 자리에 같은 내용이 있는 것, [답]이 이미 말한 것은 고르지 않는다. 사용자가 모르면 곤란한 것(항목·값·합계·할 일이 없어짐)만 「[빠진 것] 」 뒤에 그 번호를 적는다(둘까지, 사이는 |).
고를 것이 하나도 없으면 OK 두 글자만 쓴다. 설명은 쓰지 않는다.`;

export const valuesIn = (text) => new Set([...String(text || "").matchAll(/\d[\d,]*(?:[.:]\d+)?/g)].map((m) => m[0].replace(/,/g, "")));

const SAID_CHARS = 4000;
/** 검사기가 찾은 「말씀에 없는데 문서가 정한 것」. 예: 정원을 넘으면 신청 순서로 뽑는다고 안내문에 넣고 네 번의 답 어디에서도 알리지 않았다(2026-12-28 teacher 24차 tx-notice-chain). */
export const TELL_MARK = "[알릴 것]";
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

const LOST_MARK = "[빠진 것]";
const LOST = 8;
const LOST_MAX = 2;
const SAME_LINE = 0.5;
const plainLine = (line) => line.replace(/^[\s>\-*|]+|[\s|]+$/g, "").replace(/\*\*/g, "");
const stemsOf = (line) => (line.match(/\p{L}{2,}/gu) || []).map((word) => word.slice(0, 2)); // 수만 바뀐 줄은 빠진 줄이 아니다
/** 고친 문서에 비슷한 줄이 없는 앞 문서의 줄. 줄여 달라고 했거나 거의 새로 쓴 글이면 견줄 것이 아니다. */
export const lostLines = ({ prior, content, request }) => {
  if (!prior || prior === content || asksShorter(request)) return [];
  const linesOf = (text) => String(text).split("\n").filter((line) => !line.trimStart().startsWith("#")).map(plainLine).filter((line) => stemsOf(line).length > 2);
  const now = linesOf(content).map((line) => new Set(stemsOf(line)));
  const before = linesOf(prior);
  const lost = before.filter((line) => {
    const stems = stemsOf(line);
    return !now.some((set) => stems.filter((stem) => set.has(stem)).length >= stems.length * SAME_LINE);
  });
  return lost.length * 2 > before.length ? [] : lost.filter((line) => line.length <= TELL_CHARS).slice(0, LOST);
};

const lineAfter = (reply, mark) => (reply.split(mark)[1] || "").trim().split("\n")[0].split(LOST_MARK)[0];
const listed = (items) => items.map((one, at) => `${at + 1}. ${one}`).join("\n");
const quoted = (items) => items.map((one) => `「${one}」`).join(", ");

/** @returns {Promise<null | ((answer: string) => string)>} 답 끝에 알릴 말을 붙이는 함수. 알릴 것이 없으면 null */
export const tellNew = async ({ before, content, title, request, said, prior, known, generate }) => {
  const earlier = [said, request, prior].join("\n");
  const candidates = candidatesIn(content, earlier);
  const lost = lostLines({ prior, content, request });
  const parts = [
    said ? `[앞에서 한 말] 사용자가 앞 턴에 준 것\n${String(said).slice(-SAID_CHARS)}` : "",
    `[요청]\n${String(request).slice(0, SAID_CHARS)}`,
    prior && prior !== content ? `[앞 문서] 이번에 고치기 전\n${prior}` : "",
    `[문서] ${title || ""}\n${content}`,
    candidates.length ? `[후보]\n${listed(candidates)}` : "",
    lost.length ? `[빠진 줄]\n${listed(lost)}` : "",
    `[답]\n${before}`,
  ];
  let reply = "";
  try {
    reply = String((await generate({ systemInstruction: SYSTEM, messages: [{ role: "user", content: parts.filter(Boolean).join("\n\n") }] }))?.text || "");
  } catch {
    return null;
  }
  const gone = [...new Set(lineAfter(reply, LOST_MARK).split("|").map((one) => lost[Number.parseInt(one, 10) - 1]).filter(Boolean))].slice(0, LOST_MAX);
  return (answer) => {
    const told = toTell({ line: lineAfter(reply, TELL_MARK), content, known: [request, prior, known, answer].join("\n"), earlier, candidates });
    const left = gone.filter((one) => !squash(answer).includes(squash(one)));
    return [
      answer,
      told.length ? `확인해 주세요. 말씀에 없어 제가 정해 넣은 내용입니다: ${quoted(told)}` : "",
      left.length ? `고치면서 앞 문서의 이 내용이 빠지거나 바뀌었습니다: ${quoted(left)}. 그대로 두려면 되살려 달라고 해 주세요.` : "",
    ].filter(Boolean).join("\n\n");
  };
};
