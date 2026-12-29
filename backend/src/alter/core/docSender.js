/**
 * 문서를 보내는 학교가 맞는지 본다. No domain imports.
 * 보낸 곳은 코드가 로그인한 학교로 넣는데(docContracts.withSender), 사용자가 다른 학교 문서를 부탁한 대화에서도 그 서명이 말없이 들어갔고
 * (2026-12-28 chain2 ch-06d·ch-11c), 밖으로 보내는 공문에는 보내는 학교가 빠진 채 알리지 않았다(ch-05a·ch-05c, tc-draft-letter 22번 가운데 17번).
 * 어느 학교의 문서인지 드러나면 그 학교로 쓰고, 드러나지 않으면 바꾸지 않고 답에서 한 줄로 알린다.
 */
import { contractFor } from "./docContracts.js";
import { KINDS, calledOurs, schoolsIn } from "./givenSchool.js";

const HEAD = "장";
const RECEIVER = "수신";
const SUBJECT = "제목";
const INSIDE = "내부";
const PRINCIPAL = "교장";
const HOME = "학부모";
const GUARDIAN = "보호자";
const PLACE = "장소";
const TOP_LINES = 8;

/** 한 학교 안에서만 도는 결재 문서의 이름. 다른 학교에 가는 일도 결재를 받으므로 VISITS가 바로 뒤에 오면 세지 않는다. */
const APPROVAL = "내부결재";
const PURCHASE = "품의";
const VISIT = "방문";
const TOUR = "견학";
const ENTRY = "입학";
const EXCHANGE = "교류";
const goesThere = (after) => [VISIT, TOUR, ENTRY, EXCHANGE].some((word) => after.startsWith(word));

const ownOf = (schoolName) => {
  const full = String(schoolName || "").trim();
  return { full, name: schoolsIn(full)[0]?.name || full };
};
const namesIn = (text, own) => [...new Set(String(text || "").split("\n").flatMap((line) => schoolsIn(line).map((one) => one.name)))].filter((name) => name !== own);

/** 사용자가 결재 문서를 그 학교 이름으로 부탁했고 이 문서도 제목에 그 이름을 내걸면 그 학교, 아니면 "". */
export const hostSchool = ({ said = "", title = "", content = "", schoolName = "" }) => {
  const text = String(said);
  const own = ownOf(schoolName).name;
  if (!own || text.includes(own) || calledOurs(text)) return "";
  const [name, ...more] = namesIn(title, own);
  if (!name || more.length || String(content).split("\n").some((line) => line.includes(PLACE) && line.includes(name))) return "";
  const asked = text.split(/\n|(?<=[.!?])\s/).flatMap((one) => (one.includes(name) ? [one.slice(one.indexOf(name) + name.length).trim()] : []));
  return asked.some((after) => (after.includes(APPROVAL) || after.includes(PURCHASE)) && !goesThere(after)) ? name : "";
};

const SIGN_MARKS = " *_#>-|";
const bareLine = (line) => [...line].filter((char) => !SIGN_MARKS.includes(char)).join("");
/**
 * 글 끝 줄이 사용자가 말한 다른 학교의 이름뿐이면 그 학교, 아니면 "". 「느티중학교」로 맺은 학생 안내문에 로그인한 학교
 * 이름이 한 줄 더 붙어 보낸 곳이 둘이 됐다(2026-12-29 ch-06d).
 */
export const signedSchool = ({ said = "", content = "", schoolName = "" }) => {
  const own = ownOf(schoolName).name;
  const last = bareLine(String(content).trimEnd().split("\n").pop() || "");
  const [one] = schoolsIn(last);
  return own && one && one.name !== own && last === one.name + (one.signed ? HEAD : "") && String(said).includes(one.name) ? one.name : "";
};

const STEMS = Object.freeze({ [KINDS.primary]: "초등", [KINDS.middle]: "중학", [KINDS.high]: "고등" });
const GRADE = /(?<!\p{L})(\p{L})\d/gu;
/** 사용자가 말한 학교급(「초5」·「고등학교」). */
const kindsSaid = (text) => {
  const short = new Set([...text.matchAll(GRADE)].map((m) => m[1]));
  return Object.values(KINDS).filter((kind) => text.includes(STEMS[kind]) || short.has(kind[0]));
};

/** 로그인한 학교의 문서가 아닐 수 있는가: 다른 학교 이름이나 다른 학교급만 말했다. */
export const doubtsSchool = ({ said = "", schoolName = "" }) => {
  const text = String(said);
  const own = ownOf(schoolName).name;
  if (!own || text.includes(own)) return false;
  if (namesIn(text, own).length) return true;
  const kind = Object.values(KINDS).find((one) => own.endsWith(one));
  const kinds = kindsSaid(text);
  return Boolean(kind) && kinds.length > 0 && !kinds.includes(kind);
};

/** 다른 학교급에 가거나 그쪽과 하는 일. 우리 학교가 내는 글이다(「고등학교 진학 설명회 안내문」). */
const WITH_THEM = Object.freeze([VISIT, TOUR, ENTRY, EXCHANGE, "진학", "원서", "전형", "입시", "설명회"]);
const SCHOOL = "학교";
const FROM_US = "드림";
/**
 * 다른 학교급의 글인데 학교 이름은 듣지 못했는가. 「고등학교 기숙사 안내문이야」에 로그인한 중학교 이름으로 맺은 글이 여섯 판 가운데 다섯 판 나갔다(2026-12-29 ch-11c).
 * 이번 말(message)이 학교를 말하면(「우리 학교 이름 넣어 줘」) 사용자가 정하는 것이라 아니라고 본다.
 */
export const unnamedSchool = ({ said = "", message = "", schoolName = "" }) => {
  const text = String(said);
  const kinds = Object.values(KINDS);
  const names = kinds.reduce((rest, kind) => rest.split(kind).join(""), String(message));
  return doubtsSchool({ said: text, schoolName }) && !namesIn(text, ownOf(schoolName).name).length && !names.includes(SCHOOL) && !calledOurs(text) && !WITH_THEM.some((word) => text.includes(word));
};

/** 글 끝에 혼자 선 로그인한 학교 이름을 뺀다. 앞 문서에도 있던 서명은 사용자가 받아들인 것이라 둔다. */
export const withoutOwnSign = (content, { schoolName = "", prior = "" }) => {
  const { full, name } = ownOf(schoolName);
  const lines = String(content).trimEnd().split("\n");
  // 「발신: …학교장」·「…학교장 (직인 생략)」·「…학교 드림」도 서명이다.
  const last = bareLine(lines[lines.length - 1]).split(":").pop().split("(")[0];
  const own = [full, name].flatMap((one) => [bareLine(one), `${bareLine(one)}${HEAD}`]).flatMap((one) => [one, `${one}${FROM_US}`]);
  return name && !String(prior).includes(name) && own.includes(last) ? lines.slice(0, -1).join("\n").trimEnd() : String(content);
};

/** 다른 기관에 보내는 공문의 받는 곳. 공문이 아니거나 학교 안·학부모께 가는 글이면 "". */
const receiverOf = (content) => {
  const top = String(content || "").split("\n").slice(0, TOP_LINES).map((line) => line.replace(/[\s*#:|]/g, ""));
  const to = top.find((line) => line.startsWith(RECEIVER)) || "";
  return top.some((line) => line.startsWith(SUBJECT)) && ![INSIDE, PRINCIPAL, HOME, GUARDIAN].some((word) => to.includes(word)) ? to : "";
};

/** 다른 기관에 보내는 공문인데 보내는 학교가 어디에도 없는가. */
export const lacksSender = (content, schoolName) => {
  const { name } = ownOf(schoolName);
  return Boolean(name && receiverOf(content)) && !String(content).includes(name) && !namesIn(content, name).length;
};

/**
 * 보내는 학교가 빠진 공문 끝에 「…학교장」을 적는다. 어느 학교인지 의심스러우면 두고 답에서 알린다(senderLine).
 * 이미 낸 공문을 고치는 턴에는 넣지 않는다: 사용자가 빼 달라고 했거나 없는 채로 받아들인 것이다.
 */
export const withOfficialSender = (content, { schoolName = "", said = "", prior = "", known = false }) =>
  lacksSender(content, schoolName) && !receiverOf(prior) && (known || !doubtsSchool({ said, schoolName })) ? `${String(content).trimEnd()}\n\n${String(schoolName).trim()}${HEAD}` : content;

const SENDER = "보내는 학교";
/** 답 끝에 붙일 한 줄. 이번에 새로 들어간 것만, 답이 이미 말하지 않았을 때만. 없으면 "". */
export const senderLine = ({ content = "", prior = "", said = "", answer = "", schoolName = "", userName = "", title = "", message = "" }) => {
  if (!doubtsSchool({ said, schoolName })) return "";
  const { full, name } = ownOf(schoolName);
  const person = String(userName || "").trim();
  const fresh = (word) => word.length > 1 && content.includes(word) && !prior.includes(word) && !said.includes(word) && !answer.includes(word);
  const filled = [fresh(name) && `${SENDER} 「${full}」`, fresh(person) && `이름 「${person}」`].filter(Boolean);
  if (filled.length) return `로그인한 계정의 정보로 적은 것이 있습니다: ${filled.join(", ")}. 다른 학교나 다른 분의 문서면 알려 주세요.`;
  const unsigned = !content.includes(name) && unnamedSchool({ said, message, schoolName }) && contractFor({ title, request: message })?.signed;
  return !prior && !answer.includes(SENDER) && (unsigned || lacksSender(content, schoolName)) ? `${SENDER} 이름은 말씀이 없어 문서에 적지 않았습니다. 알려 주시면 넣어 드릴게요.` : "";
};
