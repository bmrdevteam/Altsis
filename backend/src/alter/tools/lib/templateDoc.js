/**
 * 보드 문서 템플릿의 칸을 읽고 채운다(#2778). 모델은 칸 번호와 값만 주고, 원문에서 그 자리만 바꾸는 일은 여기서 한다.
 * 칸을 찾고 값을 자리 모양에 맞추는 규칙은 기안과 같은 곳(services/formResponseSlots.js)을 쓴다.
 */

import crypto from "crypto";
import { BOARD_POST } from "../../../constants/templates.js";
import { Post } from "../../../models/index.js";
import { docResponseReadingText } from "../../../services/docResponseText.js";
import { fillDocResponseSlotsInOrder, resolveDocResponseSlots } from "../../../services/formResponseSlots.js";
import { importFromTransfer } from "../../../services/templateConverter/index.js";
import { verifySavedPost } from "./savedRead.js";

/** 읽어 줄 본문 길이. 넘으면 앞만 보이고 뒤 칸은 이름표로 준다. */
const READ_MAX = 9000;

/** 새 문서에 넣을 값(제목·본문·분류). 저장된 파일 주소는 변환기가 뺀다. */
export const docOf = (template) => importFromTransfer(BOARD_POST, template.payload);

const endOfLine = (text, at) => {
  const next = text.indexOf("\n", at);
  return next < 0 ? text.length : next;
};

/**
 * 채울 칸. 칸 찾기가 준 자리를 두 가지만 바로잡는다.
 *  - 표 줄의 마지막 「|」 뒤는 칸이 아니다(채우면 표에 없는 열이 생긴다).
 *  - 「일시:」 칸은 그 줄의 쌍점 바로 뒤다(뒤따르는 빈 줄까지 자리로 잡히면 값이 다음 문단에 들어간다).
 */
export const slotsOf = (content) =>
  resolveDocResponseSlots(content)
    .filter((slot) => !(slot.cell === "md" && !slot.raw && content[slot.start - 1] === "|" && !content.slice(slot.start, endOfLine(content, slot.start)).trim()))
    .map((slot) => {
      if (slot.cell || slot.raw) return slot;
      const at = content.slice(0, slot.start).trimEnd().length;
      return { ...slot, start: at, end: at, afterLabel: /[:：]/.test(content[at - 1] || "") };
    })
    .map((slot, index) => ({ ...slot, index, label: String(slot.label || "").replace(/^[\s*#>-]+/, "") || "칸" }));

/** 칸 찾기는 한 문서에서 20칸까지만 찾는다(services/formResponseSlots.js). 그만큼 찾았으면 뒤에 빈 자리가 더 있을 수 있다. */
const FOUND_MAX = 20;
export const mayHaveMoreSlots = (content) => resolveDocResponseSlots(content).length === FOUND_MAX;

/** 표 칸의 「|」는 열을 나누는 글자라 글자로 보이게 바꾼다. 이름표 뒤 값은 한 줄이어야 목록이 깨지지 않는다. */
const fitted = (slot, value) => {
  const text = String(value ?? "").trim();
  if (slot.cell === "md") return text.replace(/\\?\|/g, "\\|");
  return slot.afterLabel ? text.split(/\s*\n\s*/).join("<br>") : text;
};

/**
 * 원문에서 값이 있는 칸만 바꾼다. 값이 빈 칸과 나머지 글자는 그대로다.
 * @param {string} content 템플릿 본문
 * @param {{ slot: number, value: string }[]} values slot은 1부터
 */
export const fillDoc = (content, values = []) => {
  const slots = slotsOf(content);
  if (!slots.length) return content;
  const byIndex = slots.map((slot) => fitted(slot, values.find((one) => one.slot === slot.index + 1)?.value));
  // 이름표 뒤 값은 한 칸 띄운다(「일시: 3월 2일」). 띄운 만큼 뒤 칸의 자리를 민다.
  let spaced = "";
  let from = 0;
  let shift = 0;
  const moved = slots.map((slot) => {
    if (slot.afterLabel && byIndex[slot.index]) {
      spaced += `${content.slice(from, slot.start)} `;
      from = slot.start;
      shift += 1;
    }
    return { ...slot, start: slot.start + shift, end: slot.end + shift };
  });
  return fillDocResponseSlotsInOrder(spaced + content.slice(from), byIndex, moved);
};

/** 읽기용 글: 채울 자리에 「[칸 n: 이름표]」를 적는다. 글이 길어 잘리면 칸 목록을 따로 준다. */
export const readDoc = (content) => {
  const slots = slotsOf(content);
  let marked = content;
  for (const slot of [...slots].reverse()) marked = `${marked.slice(0, slot.start)} [칸 ${slot.index + 1}: ${slot.label}] ${marked.slice(slot.end)}`;
  const text = docResponseReadingText(marked);
  const cut = text.length > READ_MAX;
  return {
    slotCount: slots.length,
    text: cut ? `${text.slice(0, READ_MAX)}…(뒤는 줄임)` : text,
    ...(cut ? { slots: slots.map((slot) => `${slot.index + 1}: ${slot.label}`) } : {}),
  };
};

/** 칸 번호가 없는 값, 되풀이된 번호를 찾는다. 문제가 없으면 "". */
export const slotProblem = (slots, values = []) => {
  const numbers = values.map((one) => one.slot);
  const outside = numbers.filter((number) => number > slots.length);
  if (outside.length) return `이 템플릿의 칸은 ${slots.length}개라 ${outside.join(", ")}번 칸이 없습니다.`;
  const twice = numbers.filter((number, index) => numbers.indexOf(number) !== index);
  return twice.length ? `${[...new Set(twice)].join(", ")}번 칸의 값이 두 번 들어 있습니다.` : "";
};

const numbersIn = (text) => String(text || "").replace(/(\d),(?=\d{3})/g, "$1").match(/\d+/g) || [];
/** 값에 든 숫자 가운데 대화에 나오지 않은 것. 금액·날짜를 지어냈는지 사람이 카드에서 보게 한다. */
export const unsaidNumbers = (values = [], said = "") => {
  const known = new Set(numbersIn(said).map(Number));
  return [...new Set(values.flatMap((one) => numbersIn(one.value)))].filter((number) => !known.has(Number(number)));
};

export const contentStamp = (content) => crypto.createHash("sha256").update(String(content)).digest("hex");

/** 저장 뒤 다시 읽기(#879): 글이 남아 있고 제목·비공개·보드가 맞는지에 더해, 본문이 카드의 것 그대로인지 본다. */
export const verifyFilledPost = async (academyId, done) => {
  const base = await verifySavedPost(academyId, done);
  if (!base?.ok) return base;
  const post = await Post(academyId).findById(done.saved.id).select("content").lean();
  return contentStamp(post?.content) === done.expect.content ? base : { ok: false, note: "저장된 글의 본문이 카드에서 채운 것과 다릅니다." };
};
