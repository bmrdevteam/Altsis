/**
 * 「말씀에 없어 제가 정해 넣은 내용」을 골라 답 끝에 붙인다. 예: 정원을 넘으면 신청 순서로 뽑는다고 안내문에 넣고 네 번의 답 어디에서도
 * 알리지 않았다(2026-12-28 teacher 24차 tx-notice-chain).
 * 후보는 코드가 뽑고(받은 말에 없는 낱말이 많은 줄), 후보마다 모델이 판정한다. 답을 대조하는 물음에 함께 맡겼을 때는 문서 217개 가운데
 * 30개에서만 알렸고, 후보에 든 지어낸 목적과 돈의 쓰임도 고르지 않았다(2026-12-29 g20 채점의 가장 잦은 1점 까닭).
 */
const SYSTEM = `교사가 부탁한 문서를 AI가 썼다. 교사가 말하지 않았는데 AI가 정해 넣은 것을 교사에게 알리려고 한다. [후보]의 줄마다 [요청](교사가 한 말 전부)과 견주어 판정한다.
2 = 교사가 모르고 내보내면 곤란한 것. 교사가 말하지 않았는데 사실이나 결정처럼 적었다: 행사나 사업의 목적과 까닭, 돈을 어디서 내고 어디에 쓰는지, 누구를 뽑거나 빼는 기준, 기한, 벌칙, 맡은 사람·부서와 그가 할 일, 사람 이름, 대상, 인원과 조를 짜는 방식, 준비하거나 사는 개수, 받는 사람이 챙기거나 해야 할 일, 회의에서 정했다는 결정, 있었던 일로 적은 장면·반응·평가·소감·개선점, 배우거나 들었다는 내용
1 = 정해 넣었지만 틀려도 곤란하지 않은 것
0 = [답]이 교사에게 이미 알린 것, 교사가 한 말을 풀거나 셈한 것, 「제안」·「예」·「초안」이라고 밝힌 것, 비워 둔 칸(추후 안내·기입 필요·정보 없음), 인사말, 문의·협조를 부탁하는 말, AI가 교사에게 하는 안내(무엇을 할 수 있다·없다, 무엇을 확인해 달라), 제목과 표 머리, 발행일과 명의, 흔한 안전 안내, 교과 지식, 수업 활동과 그 시간, 문항과 정답
번호마다 빠짐없이 「번호=판정」만 한 줄에 하나씩 쓴다. 다른 말은 쓰지 않는다.`;

export const valuesIn = (text) => new Set([...String(text || "").matchAll(/\d[\d,]*(?:[.:]\d+)?/g)].map((m) => m[0].replace(/,/g, "")));
export const REQUEST_CHARS = 4000;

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
 * 받은 말에 없는 낱말이 많은 문장(번호를 붙여 모델에 준다). 문서 전체에서 스스로 찾으라고 하면 거의 못 찾아, 덧붙인 의무와 기한이
 * 있는 문서 65개 중 8개에서만 알렸다(2026-12-29 tell1~3).
 */
const CANDIDATES = 16;
const NEW_SHARE = 0.6;
const FILLED = /[\p{L}\p{N}]/u;
/** 표의 머리글이나, 이름 칸 말고는 빈 줄(「명단 확정 | - | -」). 정해 넣은 내용이 없다. */
const emptyRow = (line, next) => {
  if (!line.trim().startsWith("|")) return false;
  const [, ...rest] = line.split("|").map((cell) => cell.trim()).filter(Boolean);
  return !rest.some((cell) => FILLED.test(cell)) || /^\s*\|[\s|:-]+$/.test(next || "");
};
const candidatesIn = (content, earlier) => {
  const seen = squash(earlier);
  return String(content)
    .split("\n")
    .filter((line, at, lines) => !line.trimStart().startsWith("#") && !emptyRow(line, lines[at + 1]))
    .flatMap((line) => line.replace(/^[\s>\-*|]+|[\s|]+$/g, "").replace(/\*\*/g, "").split(/(?<=\p{L}\.)\s+/u))
    .filter((one) => {
      const words = one.match(/\p{L}{2,}/gu) || [];
      return words.length > 2 && one.length <= TELL_CHARS && words.filter((word) => seen.includes(word.slice(0, 2))).length < words.length * NEW_SHARE;
    })
    .slice(0, CANDIDATES);
};
const MONEY = 5; // 만 원 자리부터
const LABEL_WORDS = 3;
/** 앞에서 낸 금액에 이름만 붙인 줄. 비교표로 이미 알린 값을 「제가 정해 넣은 내용: 4. 계약 금액: 연 금1,140,000원(금일백일십사만원)」이라 했다(2026-12-29 ch-34a). */
const knownAmount = (one, values) => {
  const plain = one.replace(/^\d{1,2}[.)]\s*/, "");
  const amounts = [...valuesIn(plain)];
  return amounts.some((value) => value.length >= MONEY) && amounts.every((value) => values.has(value)) && (plain.match(/\p{L}{2,}/gu) || []).length <= LABEL_WORDS;
};
/**
 * 로그인한 사람 본인의 소개나 서명(「2학년 과학을 맡은 김하늘입니다」·「햇살중학교 과학 담당 김하늘 드림」)은 지어낸 이름이 아니다(2026-12-30 측정).
 * 「담당: 김하늘」처럼 일을 맡긴 줄과, 이름 뒤에 말이 더 이어지는 줄은 그대로 본다.
 */
const SIGN_OFF = 4;
const signsAsSelf = (one, self) => {
  const name = String(self || "").trim();
  if (name.length < 2 || one.includes(":")) return false;
  const at = one.lastIndexOf(name);
  return at >= 0 && one.slice(at + name.length).replace(/[^\p{L}\p{N}]/gu, "").length <= SIGN_OFF;
};
const VERDICT = /(\d{1,2})\s*[=:.]\s*([012])/g;
/** 판정 2를 받은 후보 가운데 사용자가 이미 말한 것을 뺀 것. */
const chosen = ({ reply, candidates, known, earlier }) => {
  const seen = squash(known);
  const values = valuesIn(known);
  const wanted = new Set([...String(reply || "").matchAll(VERDICT)].filter((m) => m[2] === "2").map((m) => Number(m[1])));
  return candidates
    .filter((one, at) => wanted.has(at + 1) && squash(one).length >= TELL_MIN && !seen.includes(squash(one)) && !saidDeadline(one, values) && !knownAmount(one, values) && !onlyRestates(one, seen, values) && !rewords(one, earlier));
};

/** @returns {Promise<string[]>} 답에서 알릴 줄. 후보가 없으면 모델을 부르지 않고, 오류면 알리지 않는다. */
export const tellMade = async ({ content, title = "", request = "", said = "", prior = "", known = "", answer = "", self = "", generate }) => {
  const earlier = [said, request, prior].join("\n");
  const candidates = candidatesIn(content, earlier).filter((one) => !signsAsSelf(one, self));
  if (!candidates.length) return [];
  try {
    const turn = await generate({
      systemInstruction: SYSTEM,
      messages: [{ role: "user", content: [`[요청]\n${[said, request].filter(Boolean).join("\n").slice(-REQUEST_CHARS)}`, `[문서 이름] ${title}`, `[답] ${answer}`, `[후보]\n${candidates.map((one, at) => `${at + 1}. ${one}`).join("\n")}`].join("\n\n") }],
    });
    return chosen({ reply: turn?.text, candidates, known, earlier });
  } catch {
    return [];
  }
};

/** 「발신: 햇살중학교 김교사」의 값. 답이 「발신은 햇살중학교 김교사로 했습니다」라고 했으면 이미 알린 것이다(2026-12-30 #3223 84묶음). */
const LABELED = /^[^:]{1,12}:\s*(.{4,})$/;
const alreadySaid = (one, said) => said.includes(squash(one)) || said.includes(squash(one.match(LABELED)?.[1] || one));

/** 답에 이미 있는 줄은 빼고 셋까지(넷이면 넷 다) 붙인다. 더 있으면 몇 곳인지 밝힌다: 셋만 적고 끝내 그것이 전부로 읽혔다(2026-12-29 g22 ch-12d·ch-13a). */
const bare = (one) => one.line || one;
/** 표의 줄은 칸 사이 막대와 줄바꿈 표시를 풀어 한 줄로 옮긴다: 답 안에서 줄이 끊기고 막대가 그대로 보였다(vsA3). */
const plainRow = (line) => line.replace(/<br\s*\/?>|\s*\n\s*/gi, " ").replace(/\s*\|\s*/g, " / ");
export const withTold = (text, told, { where = "문서" } = {}) => {
  const said = where === "문서" ? squash(text) : ""; // 답이 곧 그 글이면 줄이 답에 있는 것이 당연하다
  const left = told.filter((one) => !alreadySaid(bare(one), said));
  if (!left.length) return text;
  // 하나만 남으면 「1곳 더 있으니」라고 숨기지 않고 마저 적는다(2026-12-30 86묶음)
  const shown = left.length === TELL_MAX + 1 ? left : left.slice(0, TELL_MAX);
  const more = left.length > shown.length ? `. 이런 곳이 ${where}에 ${left.length - shown.length}곳 더 있으니 보내기 전에 훑어봐 주세요.` : "";
  // 기록 글의 줄에는 받은 일과 미루어 쓴 평가가 섞여 있어 「말씀에 없는 내용」이라 하면 틀린 말이 된다(rectt2).
  const what = where === "문서" ? "말씀에 없어 제가 정해 넣은 내용입니다" : "적어 주신 일에서 제가 미루어 쓴 평가가 들어 있습니다";
  return `${text}\n\n확인해 주세요. ${what}: ${shown.map((one) => (one.doc ? `《${one.doc}》 「${plainRow(one.line)}」` : `「${plainRow(one)}」`)).join(", ")}${more}`;
};
