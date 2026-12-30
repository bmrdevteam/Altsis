/**
 * 「문서」 스킬이 열린 문서의 디자인을 지키게 한다(services/docDesign). AI에는 번호 붙은 글만 보내고, 답의 번호로 원래 디자인을 다시 입힌다.
 * Alter가 스타일을 입혀 준 문서를 그대로 다듬는 턴(docBase)과 선생님이 스타일을 고른 새 글은 styled.js가 맡는다.
 */
import { maskSensitiveText } from "../../../aiSafety.js";
import { PROMPT_LIMITS, truncateText } from "../../../aiPromptPolicy.js";
import { dress, dressMarked, readDesign, takeMarks, wantsPlain, withoutMarks } from "../../../docDesign/index.js";
import { isLong, longEdit } from "./longEdit.js";
import { canRestyle, RESTYLE_RULE, writeRestyled } from "./restyle.js";
import { writeChanged } from "./writeChanged.js";
import { writeFilled } from "./writeFilled.js";

/** 문서 전체를 받는 출력 형식 */
const WHOLE_FORMAT = `<<<TITLE>>>
문서 제목 (한 줄)
<<<CONTENT>>>
마크다운 본문 전체
<<<END>>>
- 설명·머리말·JSON 없이 위 형식만 출력하세요.
- CONTENT 안에는 <<<TITLE>>> / <<<CONTENT>>> / <<<END>>> 마커를 넣지 마세요.`;

const RULE = `

## 디자인
현재 문서에는 디자인이 있고, 덩어리마다 앞에 [[번호]]가 있습니다. CONTENT에도 덩어리마다 같은 [[번호]]를 적고 글만 쓰세요. 표 모양과 색, 제목의 꾸밈은 프로그램이 번호를 보고 그대로 입힙니다.
- 표는 같은 꼴의 | 줄로 쓰고, 줄은 늘리거나 줄여도 됩니다. 칸 안의 줄바꿈은 <br>입니다.
- 덩어리를 더할 때는 닮은 덩어리의 번호를 다시 쓰고, 필요 없는 덩어리는 뺍니다.
- 요청이 새 주제의 문서면 짜임만 따르고, 덩어리마다 글을 새 주제로 새로 쓰세요. 이때는 「나머지 문장은 글자 그대로」를 따르지 않고, 앞 주제의 내용은 남기지 않습니다.
- 다 고쳤는지는 제목이 아니라 본문으로 보세요. 제목이 이미 새 주제여도 본문이 앞 주제의 글이면 본문을 새로 씁니다.
- 선생님이 디자인을 빼 달라고 했으면 CONTENT 첫 줄에 [[0]]만 적고 다른 번호는 적지 마세요.
- 색이나 HTML은 쓰지 마세요. 제목 앞의 번호는 프로그램이 매깁니다.`;

/**
 * @param {object} context 화면이 보낸 문맥. currentContent는 편집기의 원문이다
 * @param {"create"|"refine"} writeMode
 * 긴 문서를 다듬는 턴은 longEdit.js가 바뀌는 조각만 받는다. 그때 write의 답에는 다 이은 문서(document)가 들어 있다.
 * @returns {{ current: string, styling: object, rule: string, format: string, write: (run: Function, args: object) => Promise<object>, wear: (content: string) => { content: string, dressed?: string } }}
 *   write: 모델을 부른다. 답이 지금 문서 그대로면 한 번 다시 쓰게 하고(writeChanged.js), 스타일만 바꾸는 요청이면 새 스타일을 입힌다(restyle.js)
 *   current: AI에 보일 지금 문서, styling: styled.js에 넘길 문맥(디자인을 지키는 턴이면 스타일을 새로 고르지 않는다)
 */
export const keepDesign = (context, writeMode) => {
  const source = String(context.currentContent || "");
  const own = writeMode === "refine" ? context.docBase : (context.docLook ?? "auto") !== "auto";
  const design = own ? null : readDesign(source, { mask: (text) => maskSensitiveText(text).text });
  const shown = design?.outline ?? source;
  const styling = design ? { ...context, docLook: "none", docBase: null } : context;
  if (writeMode === "refine" && !own && isLong(shown)) return { styling, ...longEdit(source, design), wear: wearLong(design) };

  const before = design || (writeMode === "refine" && !own) ? shown : "";
  const restyles = writeMode === "refine" && !own && canRestyle(shown);
  const write = (run, args) => writeFilled(() => writeChanged(restyles ? (sent) => writeRestyled(run, sent) : run, args, before));
  const restyleRule = restyles ? RESTYLE_RULE : "";
  const current = truncateText(shown, PROMPT_LIMITS.DOCUMENT_READ_CHARS);
  if (!design) return { current, styling, format: WHOLE_FORMAT, rule: restyleRule, write, wear: (content) => ({ content }) };
  return {
    current,
    write,
    styling,
    format: WHOLE_FORMAT,
    rule: `${RULE}${restyleRule}`,
    wear: (written) => {
      const { content, marks } = takeMarks(written);
      const worn = wantsPlain(marks) ? null : dress(design, content, marks);
      return { content, ...(worn?.dressed ? { dressed: worn.content } : {}) };
    },
  };
};

/** 이은 글에 든 덩어리 번호로 디자인을 다시 입힌다 */
const wearLong = (design) => (written, { plain } = {}) => {
  if (!design) return { content: written };
  const worn = plain ? null : dressMarked(design, written);
  return { content: withoutMarks(written), ...(worn?.dressed ? { dressed: worn.content } : {}) };
};
