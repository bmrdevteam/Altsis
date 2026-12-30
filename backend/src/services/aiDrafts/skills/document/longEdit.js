/**
 * 긴 문서 다듬기: 문서 전체를 다시 받지 않고 바뀌는 조각만 받는다.
 *
 * 왜: 다듬기는 모델이 문서 전체를 다시 쓰고 화면이 그 글로 문서를 통째로 바꿨다. 그래서 읽는 글(1만 자)과 받는 글(1만 4천 자)의
 * 한도가 곧 문서의 한도였고, 더 긴 문서는 뒷부분이 말없이 사라졌다. 바뀌는 조각만 받으면 적지 않은 조각은 코드가 원문 그대로 두므로
 * 한도가 문서를 자르지 못한다. 말투 바꾸기처럼 거의 다 바뀌는 요청은 모델이 [[ALL]]로 답하고, 그때는 문서를 나눠 차례로 고친다.
 */
import { AI_ERRORS, PROMPT_LIMITS } from "../../../aiPromptPolicy.js";
import { mergeTokenUsage } from "../../kernel/generation.js";
import { hideStrangeContacts } from "../../kernel/blocks.js";
import { collectEdits, groupPieces, joinPieces, outlineOf, readEdits, showPieces, splitPieces, takePieces } from "./pieces.js";

/** 나눠 고칠 때 한 번에 보이는 글. 답으로 모두 다시 써도 출력 한도(FEATURE_PROFILES.documentDraft) 안에 든다 */
const PART_CHARS = 6000;
const AT_ONCE = 3;
/** 끝 표시 없이 이보다 길면 출력 한도에 걸려 끊긴 답이다 */
const CUT_CHARS = 8000;
const ALL = /\[\[\s*ALL\s*\]\]/i;
const PLAIN = /^\s*\[\[0\]\]\s*$/;

export const isLong = (text) => text.length > PROMPT_LIMITS.DOCUMENT_DRAFT_REWRITE_CHARS;

const HOW = `- 고치기: [[12]] 다음 줄에 그 번호의 새 글 전체
- 바로 뒤에 더하기: [[12+]] 다음 줄에 더할 글. 문서 맨 앞에 더할 때는 [[0+]]
- 빼기: [[12-]]
- 긴 표와 목록은 이어지는 번호 여럿으로 나뉘어 있습니다. 줄을 더하거나 뺄 때도 그 번호의 줄만 적으세요.
- 적지 않은 번호는 프로그램이 글자 그대로 둡니다. 바뀌지 않는 번호는 적지 마세요.`;

const DESIGNED = `
- 이 문서에는 디자인이 있고 프로그램이 다시 입힙니다. 색이나 HTML은 쓰지 말고, 표는 같은 꼴의 | 줄로 쓰세요. 칸 안의 줄바꿈은 <br>입니다. 제목 앞의 번호는 프로그램이 매깁니다.`;

const FORMAT = `<<<TITLE>>>
문서 제목 (한 줄. 바꾸라는 말이 없으면 지금 제목 그대로)
<<<EDITS>>>
바뀌는 번호와 그 글만
<<<END>>>
- 설명·머리말·JSON 없이 위 형식만 출력하세요.`;

const wholeRule = (design) => `

## 고치는 방법
현재 문서가 길어 조각마다 앞에 [[번호]]를 붙였습니다. 문서 전체를 다시 쓰지 말고 바뀌는 번호만 EDITS에 적으세요.
${HOW}
- 문서를 끝까지 읽고, 같은 까닭으로 함께 바뀌어야 하는 곳(날짜, 시각, 이름, 합계)을 모두 적으세요.
- 말투 바꾸기, 번역, 전체 줄이기, 새 주제로 쓰기처럼 거의 모든 번호가 바뀌는 요청이면 EDITS에 [[ALL]]만 적으세요. 나눠서 다시 묻습니다.${design ? `${DESIGNED}\n- 선생님이 디자인을 빼 달라고 했으면 EDITS에 [[0]]만 적으세요.` : ""}`;

const AGAIN = `방금 답에는 바뀌는 번호가 하나도 없습니다. 교사 요청을 다시 읽고, 문서에서 고칠 곳을 찾아 [[번호]]와 새 글을 적으세요. 고칠 것이 정말 없을 때만 EDITS를 비워 두세요. 출력 형식은 앞과 같습니다.`;

const partPrompt = ({ rules, guidelines, request, sourceText }, { design, outline, part, at, of }) => `당신은 학교 보드 문서 작성 보조입니다. 긴 문서를 ${of}부분으로 나누어 차례로 고치고 있고, 이번은 ${at}번째 부분입니다.

${rules}

## 작성 지침
${guidelines || "(없음)"}

## 교사 요청
${request || "(없음)"}

## 첨부·참고 자료
${sourceText || "(없음)"}

## 문서 전체의 차례
${outline || "(제목 줄 없음)"}

## 이번에 고칠 부분
${showPieces(part)}

## 고치는 방법
이번에 고칠 부분의 번호만 적으세요. 다른 부분은 따로 고칩니다.
${HOW}
- 말투와 부르는 말은 부분마다 달라지지 않게 요청 그대로 맞추세요.
- 문서에 한 번만 들어갈 글(머리말, 요약, 맺음말)은 그 자리가 이번 부분에 있을 때만 더하세요.
- 요청이 이번 부분과 상관없으면 EDITS를 비워 두세요.${design ? DESIGNED : ""}

## 출력 형식 (필수)
${FORMAT}`;

/** 모델이 버릇대로 CONTENT라고 적기도 한다 */
const ANSWER = /(?:<<<TITLE>>>([\s\S]*?))?<<<(?:EDITS|CONTENT)>>>([\s\S]*?)(?:<<<END>>>|$)/;
const editsIn = (text) => ANSWER.exec(String(text || ""))?.[2] ?? "";
const titleIn = (text) => (ANSWER.exec(String(text || ""))?.[1] ?? "").trim().split("\n")[0];
const isCut = ({ text, finish }) => finish === "length" || (!String(text).includes("<<<END>>>") && String(text).length > CUT_CHARS);
const idsOf = (pieces) => new Set(pieces.map(({ id }) => id));

/** 몇 개씩 함께 돌린다. 하나라도 실패하면 모두 실패다(반만 고친 문서를 내지 않는다) */
const inTurns = async (jobs, size) => {
  const out = [];
  for (let from = 0; from < jobs.length; from += size) out.push(...(await Promise.all(jobs.slice(from, from + size).map((job) => job()))));
  return out;
};

/**
 * 긴 문서의 다듬기. design.js의 keepDesign과 같은 꼴을 돌려준다.
 * @param {string} source 편집기의 원문
 * @param {null | object} design docDesign readDesign의 결과
 */
export const longEdit = (source, design) => {
  const whole = splitPieces(source, design);
  const seen = takePieces(whole.pieces, PROMPT_LIMITS.DOCUMENT_READ_CHARS);
  const outline = outlineOf(whole.pieces);

  const write = async (run, { brief, ...args }) => {
    const systemInstruction = args.systemInstruction.replace("<<<CONTENT>>>", "<<<EDITS>>>");
    let tokenUsage = null;
    const ask = async (messages) => {
      const answer = await run({ ...args, systemInstruction, messages });
      tokenUsage = mergeTokenUsage(tokenUsage, answer.tokenUsage);
      return answer;
    };
    const known = `${source}\n${brief.request}\n${brief.sourceText}`;
    const done = (edits, text, more = {}) => ({
      text, tokenUsage,
      document: {
        title: titleIn(text),
        content: joinPieces(whole, new Map([...edits].map(([id, { text: now, after }]) => [id, { ...(now !== undefined && { text: hideStrangeContacts(now, known) }), ...(after && { after: after.map((one) => hideStrangeContacts(one, known)) }) }]))),
        changed: edits.size, ...more,
      },
    });

    /** 한 부분. 답이 끊기면 반으로 나눠 다시 받는다. 더 나눌 수 없으면 끊긴 마지막 조각은 원문을 둔다 */
    const writePart = async (part, place) => {
      const answer = await ask([{ role: "user", content: partPrompt(brief, { design, outline, part, ...place }) }]);
      if (isCut(answer) && part.length > 1) {
        const half = Math.ceil(part.length / 2);
        return [...(await writePart(part.slice(0, half), place)), ...(await writePart(part.slice(half), place))];
      }
      const edits = readEdits(editsIn(answer.text), idsOf(part));
      return isCut(answer) ? edits.slice(0, -1) : edits;
    };

    let answer = await ask(args.messages);
    const read = () => collectEdits(readEdits(editsIn(answer.text), idsOf(seen)), whole.pieces);
    const isAll = () => ALL.test(editsIn(answer.text)) || isCut(answer);
    if (!isAll() && design && PLAIN.test(editsIn(answer.text))) return done(new Map(), answer.text, { plain: true, changed: 1 });
    let edits = read();
    if (!isAll() && !edits.size) {
      answer = await ask([...args.messages, { role: "assistant", content: answer.text }, { role: "user", content: AGAIN }]);
      edits = read();
    }
    if (!isAll()) return done(edits, answer.text, seen.length < whole.pieces.length ? { readChars: PROMPT_LIMITS.DOCUMENT_READ_CHARS } : {});
    const parts = groupPieces(whole.pieces, PART_CHARS);
    const written = await inTurns(parts.map((part, at) => () => writePart(part, { at: at + 1, of: parts.length })), AT_ONCE);
    return done(collectEdits(written.flat(), whole.pieces), answer.text);
  };

  return { current: showPieces(seen), rule: wholeRule(design), format: FORMAT, write };
};

/** 고칠 곳이 없을 때. 같은 문서를 「다듬었다」고 내지 않는다 */
export const nothingToEdit = () =>
  Object.assign(new Error("문서를 끝까지 읽었지만 바꿀 곳을 찾지 못했습니다. 어느 부분을 어떻게 고칠지 조금 더 적어 주세요."), { status: 400, code: AI_ERRORS.NEEDS_INPUT });

/** 한 번에 읽는 양보다 긴 글이면 어디까지 읽었는지 말한다 */
export const readUpTo = (chars) => `글이 길어 앞 ${chars.toLocaleString("ko-KR")}자까지 읽었습니다.`;
