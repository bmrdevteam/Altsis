/**
 * 사용자가 준 초안이 다른 학교의 문서면 그 학교 이름으로 보낸다. No domain imports.
 * 「푸른솔고등학교 도서관 이용 안내문」 초안을 고쳐 달라는데 발신이 「시험용 햇살중학교장」으로 나갔다(2026-12-28 #2847 28·31묶음).
 * 한 줄로 부탁한 말의 학교는 방문할 곳일 수 있어, 초안을 붙여 준 글의 제목 줄이나 「…학교장」 서명만 본다.
 */
import { docKindOf } from "./docSkeletons.js";

const KINDS = Object.freeze({ primary: "초등학교", middle: "중학교", high: "고등학교" });
const HEAD = "장";
const DRAFT_CHARS = 200;
const TITLE_CHARS = 90;

const schoolsIn = (line) =>
  line.split(/[^\p{L}]+/u).flatMap((word) => {
    const signed = Object.values(KINDS).some((kind) => word.endsWith(`${kind}${HEAD}`));
    const name = signed ? word.slice(0, -HEAD.length) : word;
    return Object.values(KINDS).some((kind) => name.endsWith(kind) && name.length > kind.length + 1) ? [{ name, signed }] : [];
  });

/** 준 글이 다른 학교의 문서면 그 학교 이름, 아니면 "". 이 학교 이름도 나오거나 후보가 둘이면 정하지 않는다. */
export const givenSchool = (given, schoolName = "") => {
  const text = String(given || "");
  const own = schoolsIn(String(schoolName))[0]?.name;
  if (text.length < DRAFT_CHARS || !own || text.includes(own)) return "";
  const names = text.split("\n").flatMap((line) => schoolsIn(line).filter((one) => one.signed || (line.length <= TITLE_CHARS && docKindOf(line))).map((one) => one.name));
  const [name, ...more] = new Set(names);
  return name && !more.length ? name : "";
};

/** 문서에 적힌 이 학교 이름을 준 글의 학교 이름으로. */
export const underGivenSchool = (content, schoolName, name) => {
  const own = schoolsIn(String(schoolName))[0]?.name;
  if (!own || !name) return String(content || "");
  return String(content || "").split(String(schoolName).trim()).join(name).split(own).join(name);
};
