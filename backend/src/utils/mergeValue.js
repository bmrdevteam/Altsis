/**
 * 메일 머지의 자리 하나: `{{결재.교장}}` `{{학생.학년·반}}` `{{물품.금액|sum|number:,}}`. 문서 탭(mergeEngine.js)과
 * 활동의 「출력」(frontend/src/utils/mergeValue.ts)이 같은 말을 쓴다. 둘이 같은지는 같은 견본(mergeValueCases.json)으로 본다.
 *
 *   이름         문항의 이름. 없는 이름이면 마지막 점들을 나눠 「문항.부분」으로 읽는다
 *   부분         답 안의 값. 결재: 단계 이름(승인한 사람), 단계 이름.날짜, 날짜(모두 끝난 날) · 사람: 이름, 학년, 반, 학년·반 · 표: 열 이름
 *   |가공        sum(더하기) · words(한글 금액). 날짜와 수의 모양(date, number)은 부르는 쪽이 정한다
 */
import { numberIn, readTable } from "./activityCalc.js";

const PERSON_PARTS = { 이름: "name", name: "name", 학년: "grade", grade: "grade", 반: "group", class: "group", "학년·반": "room", "grade and class": "roomEn" };
const DATE_WORDS = ["날짜", "date"];
const WORDS_PIPES = ["words", "한글"];

/** 이보다 긴 이름은 나눠 읽지 않는다. 점이 수만 개인 이름을 점마다 나눠 보면 오래 걸린다 */
const MAX_SPLIT_NAME = 500;

/** 「결재.교장」 → { label: "결재", part: "교장" }. 아는 문항이 아니면 null */
export const splitMergeName = (name, isLabel) => {
  if (isLabel(name)) return { label: name, part: "" };
  if (name.length > MAX_SPLIT_NAME) return null;
  for (let at = name.lastIndexOf("."); at > 0; at = name.lastIndexOf(".", at - 1)) {
    if (isLabel(name.slice(0, at).trim())) return { label: name.slice(0, at).trim(), part: name.slice(at + 1).trim() };
  }
  return null;
};

const isNumber = (text) => text !== "" && !Number.isNaN(Number(text));
const room = ({ grade = "", group = "" }, words) => [grade, group].map((text, at) => (isNumber(text) ? words[at](text) : text)).filter(Boolean).join(" ");
const personPart = (person, part) => {
  const key = PERSON_PARTS[part];
  if (!person || !key) return "";
  if (key === "name") return person.userName || "";
  if (key === "room") return room(person, [(n) => `${n}학년`, (n) => `${n}반`]);
  if (key === "roomEn") return room(person, [(n) => `Grade ${n}`, (n) => `Class ${n}`]);
  return person[key] || "";
};

/** 아직 승인하지 않은 사람의 이름은 내지 않는다: 문서에 찍힌 이름은 승인했다는 뜻이다 */
const approvalPart = ({ steps, overallStatus, status }, part) => {
  if (DATE_WORDS.includes(part)) return (overallStatus || status) === "approved" ? steps[steps.length - 1]?.actedAt || "" : "";
  const step = [...steps].sort((a, b) => (b.label || "").length - (a.label || "").length).find(({ label }) => label && (part === label || part.startsWith(`${label}.`)));
  if (step?.status !== "approved") return "";
  return DATE_WORDS.includes(part.slice(step.label.length + 1)) ? step.actedAt || "" : step.approver?.userName || "";
};

/** 답에서 부분을 꺼낸다. 부분이 없으면 답 그대로, 그런 부분이 없으면 "" */
export const partOf = (value, part) => {
  if (!part) return value;
  if (Array.isArray(value?.steps)) return approvalPart(value, part);
  if (typeof value === "string") {
    const table = readTable(value);
    const at = table ? table.heads.indexOf(part) : -1;
    return at < 0 ? "" : table.rows.map((row) => row[at]).filter(Boolean);
  }
  const people = [value].flat().map((person) => personPart(person, part));
  return people.filter(Boolean).join(", ");
};

/** 부분이 날짜인가(모양을 정하지 않으면 부르는 쪽이 날짜로 적는다) */
export const isDatePart = (part) => DATE_WORDS.includes(part.slice(part.lastIndexOf(".") + 1));

const DIGITS = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
const PLACES = ["", "십", "백", "천"];
const GROUPS = ["", "만", "억", "조"];
/** 223000 → 「이십이만삼천」. 공문서의 금액 적기에 맞춰 1을 줄이지 않는다(「일십만」) */
export const koreanNumber = (value) => {
  if (!Number.isInteger(value) || value <= 0 || value >= 1e16) return "";
  const groups = [];
  String(value).split("").reverse().forEach((digit, at) => {
    const group = Math.floor(at / 4);
    groups[group] = (digit === "0" ? "" : DIGITS[Number(digit)] + PLACES[at % 4]) + (groups[group] || "");
  });
  return groups.map((word, group) => (word ? word + GROUPS[group] : "")).reverse().join("");
};

/** 두 쪽이 함께 쓰는 가공. 모르는 이름이면 undefined */
export const sharedPipe = (value, name) => {
  if (name === "sum") {
    const numbers = [value].flat().map(numberIn).filter((number) => number !== null);
    return numbers.length ? Number(numbers.reduce((sum, number) => sum + number, 0).toFixed(6)) : "";
  }
  if (WORDS_PIPES.includes(name)) return koreanNumber(numberIn([value].flat()[0]));
  return undefined;
};

/** 낸 사람과 낸 날을 우리말로도 부른다. 활동의 「출력」 목록에 보이는 이름과 같다 */
const ROW_WORDS = new Map([
  ["낸 사람", "_respondentName"],
  ["Submitted by", "_respondentName"],
  ["낸 날", "_submittedAt"],
  ["Date submitted", "_submittedAt"],
]);
export const rowWord = (name, labelMap) => (labelMap.has(name) ? name : ROW_WORDS.get(name) ?? name);
