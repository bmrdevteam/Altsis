/**
 * 문서 점검의 대상: 교사가 이번 말에 글을 통째로 붙여 넣었으면 그 글이고, 아니면 화면에 열린 문서다. No DB.
 * 붙여 넣은 가정통신문을 점검하면서 화면에 열려 있던 다른 양식의 제목을 그 글의 제목으로 보고 「제목 불일치」를 지적했다(#2959).
 */
import { givesInline } from "../alter/routing/rules/givenNotes.js";

const ASIDE_CHARS = 6000;

/** @returns {{ title: string, text: string, aside: string }} aside: 프롬프트에 따로 싣는 화면 문서(점검 대상 아님) */
export const reviewTarget = ({ title = "", text = "", message = "" } = {}) => {
  if (!givesInline(message)) return { title, text, aside: "" };
  const aside = title || text
    ? `

## 화면에 열려 있던 문서 (점검 대상 아님)
교사가 붙여 넣은 글과 상관없는 문서입니다. 제목이나 내용을 견주지 마세요. 교사 요청이 화면의 문서를 점검하라고 분명히 말할 때만 이 문서를 점검합니다.
제목: ${title || "(없음)"}
${text.slice(0, ASIDE_CHARS)}`
    : "";
  return { title: "", text: String(message), aside };
};
