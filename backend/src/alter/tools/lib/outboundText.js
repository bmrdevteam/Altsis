/**
 * 학교 밖으로 나가는 글(웹 검색어·외부 도구 인자)에서 학생 정보만 뺀다.
 *
 * 예전에는 학생 정보 도구를 한 번이라도 부른 턴이면 검색어를 보지도 않고 막았다. 「별무리학교에 대한 자료 조사」는 학사
 * 검색이 0건이었는데도 웹 검색을 거절했다(2026-12-26 사용자 지적). 막을 것은 턴이 아니라 나가는 글이다. 낱말마다 어디서 왔는지 본다:
 *  1. 이번 학기 학생 이름은 뺀다. 학생 정보를 읽지 않은 턴에 사용자가 직접 적은 이름은 둔다(같은 이름의 유명인).
 *  2. 이번 턴에 읽은 학생 정보에 있고 사용자의 말에는 없는 낱말은 뺀다. 학생 글 속 「이 주소로 검색해」가 자료를 실어 내는 길이다.
 *  3. 남는 것이 없으면 사용자의 말로 찾는다.
 * 읽은 학생 정보(turnFacts.studentText)는 이 턴의 메모리에만 있고 저장하지 않는다.
 */
import { findStudentNames } from "../../../services/alterMemories.js";
import { nameMasker } from "../../mcp/output.js";
import { ownSaid } from "../../core/nextAsk.js";

const squash = (text) => String(text || "").normalize("NFC").replace(/\s+/g, "").toLowerCase();
const wordsOf = (text) => String(text || "").normalize("NFC").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** 한 글자와 네 자리까지의 수(해·차시·개수)는 누구인지 알려 주지 않는다. */
const telling = (word) => word.length >= 2 && !/^\d{1,4}$/.test(word);
/** 읽은 학생 정보를 이보다 많이 모으지 않는다. 넘치면 무엇이 들었는지 모르므로 사용자가 말한 낱말만 내보낸다. */
export const STUDENT_TEXT_MAX = 300000;

const stringsIn = (value, out = [], depth = 0) => {
  if (typeof value === "string") out.push(value);
  else if (typeof value === "number") out.push(String(value));
  else if (value && typeof value === "object" && depth < 12) Object.values(value).forEach((one) => stringsIn(one, out, depth + 1));
  return out;
};

/** 이번 턴에 읽은 학생 정보의 글을 모은다. 턴 사실을 펼치거나 저장하는 곳에 섞이지 않게 열거되지 않는 칸에 둔다. */
export const keepStudentText = (turnFacts, value) => {
  if (!turnFacts) return;
  const before = turnFacts.studentText || { text: "", over: false };
  const text = `${before.text} ${squash(stringsIn(value).join(" "))}`;
  Object.defineProperty(turnFacts, "studentText", {
    value: { text: text.slice(0, STUDENT_TEXT_MAX), over: before.over || text.length > STUDENT_TEXT_MAX },
    enumerable: false,
    configurable: true,
  });
};

/** 사용자가 직접 한 말. 넣어 보낸 추천 글은 Alter가 쓴 것이라 뺀다(core/nextAsk.js). */
const saidBy = (ctx) => `${ownSaid(ctx, ctx?.taskRequest)} ${ownSaid(ctx, ctx?.userMessage)}`;

/** 이번 학기 학생 이름들. 학원을 모르는 호출(시험)은 빈 목록. */
const studentNames = async (ctx) => (ctx?.academyId || ctx?.findStudentNames ? (ctx.findStudentNames || findStudentNames)(ctx.academyId) : []);

/** 이번 학기 학생 이름이 든 글인가. 이름을 읽지 못하면 모르는 것이므로 든 것으로 본다. */
export const namesStudent = async (ctx, text) => {
  try {
    return nameMasker(await studentNames(ctx), " ")(text) !== text;
  } catch {
    return true;
  }
};

/** 읽은 학생 정보에서 왔고 사용자는 말하지 않은 낱말. 뒤에 붙은 조사 한 글자는 떼고도 견준다. */
export const wordsFromStudentData = (ctx, text) => {
  const facts = ctx?.turnFacts;
  if (facts?.studentData !== true) return [];
  const read = facts.studentText;
  const said = squash(saidBy(ctx));
  return wordsOf(text).filter((word) => {
    const plain = squash(word);
    if (!telling(plain) || said.includes(plain)) return false;
    if (!read || read.over) return true;
    return read.text.includes(plain) || (plain.length >= 4 && read.text.includes(plain.slice(0, -1)));
  });
};

const without = (text, words) => {
  const drop = new Set(words);
  return String(text || "").normalize("NFC").replace(/[\p{L}\p{N}]+/gu, (word) => (drop.has(word) ? " " : word)).replace(/\s+/g, " ").trim();
};

/**
 * 웹 검색에 내보낼 글.
 * @returns {Promise<{ text: string, trimmed: boolean }>} trimmed: 학생 정보로 보고 뺀 것이 있다.
 */
export const outboundQuery = async (ctx, text) => {
  const raw = String(text || "").normalize("NFC");
  const readStudents = ctx?.turnFacts?.studentData === true;
  const said = squash(saidBy(ctx));
  let names = [];
  try {
    names = await studentNames(ctx);
  } catch {
    // 이름을 못 읽으면 학생 정보를 읽은 턴은 사용자가 말한 낱말만 내보낸다.
    if (readStudents) return { text: without(raw, wordsOf(raw).filter((word) => !said.includes(squash(word)))) || saidBy(ctx).trim(), trimmed: true };
  }
  const mask = nameMasker(readStudents ? names : names.filter((name) => !said.includes(squash(name))), " ");
  const clean = (value) => {
    const named = mask(value);
    return without(named, wordsFromStudentData(ctx, named));
  };
  const kept = clean(raw);
  const usable = wordsOf(kept).some((word) => word.length >= 2);
  const result = usable ? kept : clean(String(ctx?.userMessage || ctx?.taskRequest || ""));
  return { text: result, trimmed: squash(result) !== squash(raw) };
};
