/**
 * 응답 초안(기안·신청서)의 재료 계약: 칸에 넣을 내용이 하나도 없으면 초안을 만들지 않고, 채울 칸을 코드가 세어 한 번 묻는다.
 *
 * 2026-12-18 alter-test: 결재 응답 화면에서 「이 양식에 맞게 기안 작성 가능한가요?」에 모델이 응답 초안을 불렀고,
 * 실행기는 요청 글이 비어 있지 않다는 것만 보고 초안 모델을 돌렸다. 제목만 있고 나머지는 「확인 필요」인 빈 기안이
 * 나오고, 초안 검토까지 돌아 6.32 Alt가 들었다. 질문이냐 요청이냐는 근본 원인이 아니다(「이 영수증으로 작성 가능할까요?」는
 * 정중한 요청이라 바로 써야 한다). 원인은 「쓸 재료가 있는가」를 아무도 보지 않은 것이다.
 *
 * 그래서 뜻(사용자가 준 내용이 무엇인지)은 모델이 use_skill의 material로 옮기고, 재료가 있는지·무엇을 물을지는 코드가 정한다.
 *  - 재료: material, 첨부(사진·파일), 화면의 자료 글, 이미 채운 응답 칸. 하나라도 있으면 그대로 초안을 만든다.
 *  - 없으면 실행하지 않고 되묻기 카드(ask)로 턴을 끝낸다(모델을 다시 부르지 않음). 채울 칸 이름은 양식 원본에서 센다.
 *  - 한 번만 묻는다: 바로 앞 답이 이 되묻기면 견본으로라도 쓴다(「견본으로 먼저 써 줘」를 고른 턴).
 * material을 받지 않은 길(규칙이 바로 넘긴 턴, 화면 칩)은 화면에 재료가 없으면 바로 만들지 않고 모델 고리로 보내
 * 같은 material 계약을 지나게 한다(filingNeedsJudge, 2026-12-18 사용자 「남은 두 길도 고쳐」).
 */
import { kindOf, kindsOf } from "../../core/sayLine.js";
import crypto from "crypto";
import { describeDocResponseSlotsForPrompt } from "../../../services/formResponseSlots.js";
import { isFormResponseWritableType } from "../../../services/formResponseDraft.js";
import { isPeopleField } from "../../../services/formResponsePeople.js";

/** 되묻기 끝말. 바로 앞 답에 있으면 이미 물은 것이다(한 번만 묻기). */
export const FILING_ASK_TAIL = "알려 주시면 바로 초안을 만들게요.";
export const FILING_SAMPLE_OPTION = "견본으로 먼저 써 줘";
const MAX_NAMES = 8;

const filled = (value) => {
  if (value == null) return false;
  if (typeof value === "string") return Boolean(value.trim());
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value).length > 0;
  return true;
};

const contentFields = (page) =>
  (Array.isArray(page?.fields) ? page.fields : []).filter((f) => f && isFormResponseWritableType(f.type) && !isPeopleField(f));

/** 표·태그·꾸밈을 뺀 글자와 숫자만. */
const letters = (value) =>
  String(value ?? "")
    .replace(/<[^<>]+>/g, "")
    .replace(/&[a-z]+;/gi, "")
    .replace(/[^\p{L}\p{N}]/gu, "");

/** 화면이 준 재료(첨부·자료 글·이미 채운 칸)가 있는가. */
const pageMaterial = (page = {}) => {
  if ((Array.isArray(page.attachments) ? page.attachments : []).some((a) => a?.key || a?.text || a?.url)) return true;
  if (String(page.sourceText || "").trim()) return true;
  const current = page.currentResponses || page.responses || {};
  // 기안문 칸은 빈 양식 원본이 그대로 들어 있을 수 있다(편집기가 표·HTML 꼴을 바꿔도 글자는 같다). 글자가 다를 때만 쓴 내용이다.
  const differs = (f) => letters(current[f.fieldId]) !== letters(f.template);
  return contentFields(page).some((f) => filled(current[f.fieldId]) && (f.type !== "docResponse" || differs(f)));
};

/** 칸 앞의 이름: 같은 줄에서 칸 바로 앞 표 칸(또는 글)의 글자. 표·HTML 꾸밈은 뺀다. */
const nameBefore = (src, slot) => {
  const lineStart = src.lastIndexOf("\n", slot.start - 1) + 1;
  const before = src.slice(lineStart, slot.start).replace(/<[^<>]+>/g, " ").replace(/&nbsp;/gi, " ");
  const cells = before.split("|").map((cell) => cell.replace(/[*_:：#>\-]+/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
  const last = cells[cells.length - 1] || "";
  return last.length <= 20 ? last : "";
};

/** 양식에서 채울 칸 이름(겹치지 않게, 앞에서부터). 기안문은 작성 칸, 다른 칸은 칸 이름. */
export const filingSlotNames = (page = {}) => {
  const names = [];
  for (const field of contentFields(page)) {
    if (field.type === "docResponse" && String(field.template || "").trim()) {
      const src = String(field.template);
      for (const slot of describeDocResponseSlotsForPrompt(src).slots) names.push(nameBefore(src, slot) || String(slot.label || "").trim());
    } else names.push(String(field.label || "").trim());
  }
  return [...new Set(names.filter(Boolean))].slice(0, MAX_NAMES);
};

/**
 * 사용자 말을 모델이 읽어야 재료가 있는지 알 수 있는가: 응답 화면에 재료가 없고, 바로 앞 답이 이 되묻기도 아니다.
 * 규칙 길·화면 칩 길은 모델이 material을 옮기지 않으니, 이때는 바로 초안을 만들지 말고 모델 고리로 보낸다.
 * 앞 답이 이 되묻기면 이번 말이 그 답(내용이나 「견본으로」)이라 바로 만든다.
 */
export const filingNeedsJudge = ({ page = {}, priorAnswer = "" } = {}) =>
  page?.pageType === "form-response" &&
  Array.isArray(page.fields) &&
  page.fields.length > 0 &&
  !pageMaterial(page) &&
  !String(priorAnswer || "").includes(FILING_ASK_TAIL);

/** 규칙이 바로 넘긴 턴을 모델 고리로 돌릴 때 모델에 주는 사실(runners/chat/run.js dispatchNote). */
export const FILING_NEEDS_MATERIAL =
  "응답 초안을 아직 만들지 않았습니다. 화면에 첨부·자료·이미 쓴 칸이 없어 사용자 말에 칸에 넣을 내용이 있는지 봐야 합니다. " +
  "use_skill skillId form-response-draft를 부르고, material에는 사용자가 준 내용만 넣으세요. 할 수 있는지만 물었으면 material은 빈 문자열입니다. " +
  "이 글에 꼭 들어가야 하는데 사용자 말에 없는 사실(예: 병원비면 진료일·금액)은 missing에 적으세요. 그러면 초안 전에 묻습니다.";

/** 양식이 이미 말하는 글자(제목·칸 이름·양식 원본). */
const formLetters = (page = {}) =>
  letters(
    [page.formTitle, page.title, ...(Array.isArray(page.fields) ? page.fields : []).flatMap((f) => [f?.label, f?.template])].join(" "),
  );

/**
 * 써 달라는 말만 하는 낱말의 앞 두 글자. 양식 글자에 없어도 칸에 넣을 내용이 아니다(「휴가 신청서 응답 써 줘」의 「응답」,
 * 「이 양식에 맞게 작성 가능한가요」의 「맞게」·「가능」). 칩 길은 사용자 말 그대로를 재료 후보로 보므로 이 낱말을 빼야
 * 모델 없이 되묻는다(2026-12-21 측정 sk-resp-thin: 에이전트 고리로 가서 3.38 Alt).
 */
const ASKING_WORDS = new Set(
  "응답 답변 작성 초안 기안 신청 양식 서식 내용 문서 만들 부탁 가능 맞게 맞춰 맞도록 대로 여기 이거 이걸 이것 이번 바로 먼저 대신 해줘 써줘 주세 주실 있나 있을 있어 되나 될까 할까 할수 어떻게 좀더 그냥 알아".split(" "),
);

/**
 * 말에 이미 아는 낱말과 써 달라는 말 말고 다른 낱말이 있는가. 숫자는 보지 않는다(「10쪽 발표」의 「10쪽」).
 * @param {string} known 이미 아는 글자(양식 글자, 만들 것의 종류)
 */
export const saysMore = (text, known = "") =>
  String(text || "")
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length >= 2)
    .some((word) => !known.includes(word.slice(0, 2)) && !ASKING_WORDS.has(word.slice(0, 2)));

/**
 * material이 양식이 이미 말하는 것 말고 칸에 넣을 내용을 더하는가.
 * 「물품 구입 기안 써 줘」에서 모델이 「물품 구입」을 material로 옮기면 길이만으로는 재료처럼 보인다(2026-12-18 측정).
 * 숫자가 있으면 내용이다. 두 글자 이상 낱말 가운데 앞 두 글자가 양식 글자에 없는 것이 하나라도 있어야 내용이다
 * (조사·어미가 붙어도 앞 두 글자는 같다). 한 글자 낱말은 세지 않는다.
 */
export const materialAddsContent = (material, page = {}) => {
  const text = String(material || "");
  if (/\p{N}/u.test(text)) return true;
  const known = formLetters(page);
  return text
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 2)
    .some((word) => !known.includes(word.slice(0, 2)) && !ASKING_WORDS.has(word.slice(0, 2)));
};

/**
 * 재료가 없으면 되묻기(멈춤 말 + 카드), 있으면 null.
 * material이 양식 이름·칸 이름만 되풀이하면 재료가 없는 것으로 본다(materialAddsContent).
 * @param {{ page: object, material?: string, priorAnswer?: string }} args material이 undefined면(규칙 길) 보지 않는다.
 * @returns {null | { stop: string, ask: object }}
 */
export const filingMaterialGap = ({ page = {}, material, priorAnswer = "" } = {}) => {
  if (typeof material !== "string" || (material.trim().length >= 2 && materialAddsContent(material, page))) return null;
  if (!filingNeedsJudge({ page: { pageType: "form-response", fields: [{}], ...page }, priorAnswer })) return null;
  const title = String(page.formTitle || page.title || "").trim().slice(0, 40);
  const names = filingSlotNames(page);
  const question = `${title ? `「${title}」 ` : ""}양식에 맞춰 쓸 수 있어요. 칸에 넣을 내용(무엇을, 왜, 언제·얼마나)을 ${FILING_ASK_TAIL}`;
  const facts = names.length ? `채울 칸: ${names.join(", ")}` : "";
  return {
    stop: `응답 초안을 만들지 않았습니다. 사용자가 칸에 넣을 내용을 주지 않아 무엇을 쓸지 물었습니다. ${facts}`.trim(),
    ask: {
      id: crypto.randomBytes(8).toString("hex"),
      question,
      ...(facts ? { facts } : {}),
      ...kindsOf({ question: title ? kindOf("read.ask.filingOf", { title }) : kindOf("read.ask.filing"), facts: facts ? kindOf("read.ask.filingFields", { names: names.join(", ") }) : undefined }),
      options: [{ label: FILING_SAMPLE_OPTION, description: "빈칸은 표시해 둡니다", ...kindsOf({ label: kindOf("read.ask.sample"), description: kindOf("read.ask.sampleDesc") }) }],
      multiple: false,
      allowText: true,
      decideForMe: false,
    },
  };
};
