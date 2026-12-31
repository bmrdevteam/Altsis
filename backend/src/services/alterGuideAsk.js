/**
 * 「○○은 어떻게 ○○해요?」가 Altsis 쓰는 법을 묻는 말인가. 기능 이름을 따로 적어 두지 않고 안내 문서의 제목과 견준다:
 * 「어떻게」 뒤의 하는 말과 앞의 대상이 안내 제목 한 줄에 함께 있으면(「양식 만들기」) 사용법 질문이다.
 * 전에는 정해 둔 낱말에만 걸려, 「양식은 어떻게 만들어요?」가 안내 없이 일반 상식으로 답해졌다(2026-12-26 챗봇 측정).
 */
import { guideHeadings } from "./alterGuideRetrieve.js";

const HOW = "어떻게";
const STEM = 2;
const words = (text) => String(text || "").split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= STEM);

let headings = null;
const headingWords = () => (headings ||= guideHeadings({ auth: "owner" }).split("\n").map(words));

/** 말의 낱말이 제목 낱말로 시작하는가(「양식은」 ← 「양식」). 한 글자 제목 낱말은 words가 이미 뺀다. */
const names = (said, title) => said.some((word) => word.startsWith(title));

export const asksGuideTask = (message = "") => {
  const text = String(message || "");
  const at = text.indexOf(HOW);
  if (at < 0) return false;
  const action = words(text.slice(at + HOW.length))[0]?.slice(0, STEM);
  const topic = words(text.slice(0, at));
  if (!action || !topic.length) return false;
  return headingWords().some((title) => title.some((word) => word.startsWith(action)) && title.some((word) => !word.startsWith(action) && names(topic, word)));
};

/** 공식 안내 조각 — 제품 질문만. URL은 시스템이 붙임 */
export const ALTER_GUIDE_REF_POLICY = `「Altsis 공식 안내」가 있으면 제품 사용법·메뉴·절차 질문에 그 문서를 우선 근거로 답하세요. 「제품 경로」와 안내가 다르면 안내 본문을 따르세요.
현재 페이지 데이터(학생·평가·목록 등) 질문에는 공식 안내를 쓰지 마세요.
안내에 없는 학교 내부 규정은 추측하지 마세요.
본문에 URL·경로를 쓰지 마세요. 바로가기는 시스템이 붙입니다.`;
