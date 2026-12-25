/** 사용자 말에서 요청이 적힌 자리만 남긴다. 무엇을 할지 고르는 규칙(intent.js)이 자료·불러 준 값의 낱말에 걸리지 않게 한다. */
import { ownWords } from "../../core/stepPlan.js";

/**
 * 요청에서 사용자가 불러 준 글(제목·본문 값, 따옴표 안)을 뺀 부분. 무엇을 해 달라는지는 이 부분으로만 고른다.
 * 「문서 초안 만들어줘. 제목은 내일 점검 일정 안내, 본문은 …점검 예정입니다」가 값 속 「점검」 때문에
 * 문서 점검으로 넘어가 초안을 만들지 못했다(#858).
 * 제목 값은 쉼표·마침표·줄바꿈·「(이)라고」·「(으)로」 앞까지, 본문·내용 값은 줄바꿈·「(이)라고」·「(으)로 (해|써|…)」 앞이나 끝까지 뺀다.
 */
const QUOTED_RE = /'[^'\n]{1,200}'|"[^"\n]{1,200}"|‘[^’\n]{1,200}’|“[^”\n]{1,200}”|「[^」\n]{1,200}」|『[^』\n]{1,200}』/g;
const TITLE_VALUE_RE = /(제목|이름)\s*(?:은|는|을|를|:|：)\s*.*?(?=\s*(?:[,，.。\n]|(?:이)?라고|(?:으)?로\s|$))/g;
const BODY_VALUE_RE = /(본문|내용|문구)\s*(?:은|는|을|를|:|：)\s*[\s\S]*?(?=\s*(?:\n|(?:이)?라고|(?:으)?로\s*(?:해|써|작성|만들|넣|바꿔|바꾸|고쳐|고치|수정|변경|교체)|$))/g;
export const requestPart = (message) =>
  String(message || "")
    .replace(QUOTED_RE, " ")
    .replace(BODY_VALUE_RE, "$1")
    .replace(TITLE_VALUE_RE, "$1")
    .replace(/[ \t]+/g, " ")
    .trim();

/** 요청이 적히는 자리: 첫 줄(붙여 넣은 부분을 뺀 말)과, 자료를 먼저 적고 끝에 시킨 마지막 줄. 목록 줄은 자료다. */
export const askLines = (message) => {
  const last = String(message || "").trim().split("\n").pop().trim();
  return [ownWords({ userMessage: String(message || "").trim() }), ...(/^([-*•·]|\d+[.)])\s/.test(last) ? [] : [last])].map((one) => requestPart(one)).filter(Boolean);
};
