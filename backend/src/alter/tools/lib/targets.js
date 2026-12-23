/**
 * 대상 하나 고르기 공통 층(2026-12-12 업무 흐름 스킬).
 *
 * "이름 바꾸기·복사·삭제"는 대상만 정확히 집으면 되는 일인데, 도구마다 고르는 규칙이 달라 다르게 실패했다
 * (#828 양식 이름 바꾸기가 본문 고치기로, #825 양식 하나 복사가 보드 복제로, #823 댓글 대신 글).
 * 새 도구는 이 함수 하나로 고른다: id → 지금 연 화면(가리키는 말이 있거나 이름이 없을 때) → 정확히 같은 이름 →
 * 이름이 들어간 것(titlesMatch: 줄여 부른 이름도) 순서. 여럿이면 후보와 id를, 없으면 고를 수 있는 이름을 돌려준다.
 * 모델은 후보를 보고 사용자에게 물은 뒤 id로 다시 부른다.
 *
 * 고르지 못하면 글 말고 필드도 돌려준다(choice). 후보가 보기 버튼에 들어갈 만큼이면 도구가 targetAsk로
 * 묻는 카드를 바로 만든다. 모델이 후보 글을 옮겨 적어 ask_user를 부르는 한 턴이 빠지고, 보기마다 id(ref)가
 * 코드로 붙는다(2026-12-12 이음오피스 아이디어 1).
 */

import crypto from "crypto";
import { particle, quoteWith } from "../../core/particle.js";
import { titlesMatch } from "./submissionStatus.js";
import { quotedNames } from "../../core/quotedName.js";
import { newValueQuote } from "../../routing/rules/quotedValue.js";

const ID_RE = /^[a-f0-9]{24}$/i;
/** 묻는 카드 보기 버튼 수(ask_user와 같음). 더 많으면 카드를 만들지 않고 글 후보만 돌려준다. */
export const TARGET_ASK_LIMIT = 6;
const CANDIDATE_LIMIT = 8;
const DID_YOU_MEAN_LIMIT = 3;
/** 따옴표 이름이 고른 대상 이름과 이만큼 겹치면 「비슷한 다른 이름」으로 본다. */
const NEAR_NAME = 0.6;
const fold = (value) => String(value || "").replace(/[\s「」『』'"]+/g, "").toLowerCase();

/**
 * @typedef {{ reason: "ambiguous"|"target_not_found", what: string, query: string,
 *   candidates: { id: string, label: string }[], didYouMean?: string[] }} TargetChoice
 */

const pairs = (value) => {
  const text = fold(value);
  const out = new Set();
  for (let i = 0; i < text.length - 1; i += 1) out.add(text.slice(i, i + 2));
  return out;
};

/** 말한 이름과 글자 두 개씩 겹치는 정도로 가까운 이름 몇 개. 하나도 안 겹치면 넣지 않는다. */
export const nearNames = (names, query, limit = DID_YOU_MEAN_LIMIT) => {
  const want = pairs(query);
  if (!want.size) return [];
  const scored = [...new Set(names.map((name) => String(name || "").trim()).filter(Boolean))]
    .map((name) => {
      const have = pairs(name);
      let shared = 0;
      for (const one of want) if (have.has(one)) shared += 1;
      return { name, score: shared / Math.max(want.size, have.size) };
    })
    .filter((one) => one.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((one) => one.name);
};

/**
 * 고르지 못한 결과로 묻는 카드(ask_user와 같은 모양)를 만든다. 사람이 보는 채팅이고 후보가 2~6개일 때만.
 * 보기 글자가 같으면(같은 이름 양식 둘) 구별되게 id 끝을 붙인다.
 * @param {{ mode?: string }} ctx
 * @param {{ choice?: TargetChoice }} picked pickTarget 결과
 * @returns {object|null}
 */
export const targetAsk = (ctx, picked) => {
  const choice = picked?.choice;
  if (!choice || choice.reason !== "ambiguous") return null;
  if (ctx?.mode && ctx.mode !== "chat") return null;
  // "알아서 정해 줘"로 답한 턴은 카드 대신 후보 글만 넘겨 모델이 고르게 한다(core/decideForMe.js).
  if (ctx?.decideForMe) return null;
  const list = choice.candidates || [];
  if (list.length < 2 || list.length > TARGET_ASK_LIMIT) return null;
  const counts = new Map();
  for (const one of list) counts.set(one.label, (counts.get(one.label) || 0) + 1);
  const options = list.map((one) => ({
    label: (counts.get(one.label) > 1 ? `${one.label.slice(0, 50)} · ${one.id.slice(-4)}` : one.label).slice(0, 60),
    ref: one.id,
  }));
  const said = choice.query ? `「${choice.query.slice(0, 30)}」에 맞는 ` : "";
  return {
    id: crypto.randomBytes(8).toString("hex"),
    question: `어느 ${choice.what}인지 골라 주세요.`,
    facts: `${said}${choice.what}${particle(choice.what, "이/가")} ${list.length}개입니다.`,
    // 시스템이 만든 질문·사실 줄의 종류(다른 언어 화면용, core/say.js). 글과 보기 이름은 그대로다.
    i18n: { question: { key: "say.ask.whichOne", params: {} }, facts: { key: "say.ask.matches", params: { n: list.length } } },
    options,
    multiple: false,
    allowText: true,
    decideForMe: true,
  };
};

/**
 * 쓰기 도구 propose가 돌려줄 실패: 오류 글과, 고를 수 있으면 묻는 카드.
 * @returns {{ error: string, ask?: object }}
 */
export const targetError = (ctx, picked) => {
  const ask = targetAsk(ctx, picked);
  return { error: picked.error, ...(ask ? { ask } : {}) };
};

/** 사용자 말의 낱말 가운데 대상 이름에 실제로 들어 있는 것(두 글자 이상). */
const nameWords = (said, names) =>
  [...new Set(String(said || "").split(/[\s/·,()[\]「」『』"'.!?]+/).map(fold))].filter(
    (word) => word.length >= 2 && names.some((name) => name.includes(word))
  );

/**
 * 모델이 고른 대상이 사용자 말에 근거가 있는가(#1312). 「그 신청 양식 복사해줘」에 모델이 「신청 양식 2」를 골라
 * 되묻지 않고 카드를 만들었다. 고른 이름이나 id가 사용자 말(said)·바로 앞 답(seen)에 있으면 근거가 있다.
 * 없으면 사용자 말의 낱말이 모두 든 대상을 다시 세어, 둘 이상이면 그 후보로 되묻는다. 하나뿐이면 둔다.
 * 사용자 말에 대상 이름의 낱말이 하나도 없으면(「그 글 공개해 줘」) 고를 수 있는 대상 전체가 후보다
 * (#1312 재검증: 비공개 글 셋 중 하나를, 보드 활동 셋 중 하나를 모델이 골라 카드를 만듦).
 */
export const ungroundedChoice = (list, row, { nameOf, idOf, said, seen }) => {
  if (!said) return null;
  const heard = fold(`${said} ${seen || ""}`);
  const id = String(idOf(row) || "").toLowerCase();
  if (heard.includes(fold(nameOf(row))) || (id && heard.includes(id))) return null;
  const names = list.map((one) => fold(nameOf(one)));
  const words = nameWords(said, names);
  const fits = words.length ? list.filter((one) => words.every((word) => fold(nameOf(one)).includes(word))) : list;
  return fits.length > 1 ? { fits, words } : null;
};

/** 글자 두 개씩 겹치는 정도(0~1). */
const closeness = (a, b) => {
  const one = pairs(a);
  const two = pairs(b);
  if (!one.size || !two.size) return 0;
  let shared = 0;
  for (const pair of one) if (two.has(pair)) shared += 1;
  return shared / Math.max(one.size, two.size);
};

/**
 * 사용자가 따옴표로 댄 이름이 고른 대상과 거의 같지만 다른 이름이면 그 이름(#1757 51R). 「'… 공개 글B' 글을 공개로 올려 줘」에
 * 글B가 없자 모델이 이름이 비슷한 글A의 id로 다시 불러 공개 카드를 만들었다. 사용자는 그 대상이 아닌 다른 대상을 짚었다.
 * 따옴표 이름이 고른 이름과 같거나 한쪽이 다른 쪽에 들면(줄여 부른 이름, 새 제목 「'새 공지'로」) 그 대상을 가리킨 것으로 본다.
 */
export const otherQuotedName = (name, said) => {
  const mine = fold(name);
  if (!mine) return "";
  const quoted = quotedNames(said).filter((one) => fold(one).length >= 2 && !newValueQuote(said, one));
  if (quoted.some((one) => mine.includes(fold(one)) || fold(one).includes(mine))) return "";
  return quoted.find((one) => closeness(one, name) >= NEAR_NAME) || "";
};

/**
 * 모델이 고른 대상(row)이 사용자 말에 근거가 없고 말에 맞는 대상이 여럿이면 묻는 결과를, 아니면 null을 돌려준다.
 * 사용자가 따옴표로 댄 다른 이름과 비슷할 뿐인 대상이면 못 찾았다는 결과를 돌려준다(otherQuotedName). missing은 그때 덧붙일 말.
 * pickTarget 밖에서 대상을 고르는 도구(활동 고치기·글 공개 등)도 이 하나로 확인한다.
 * @returns {null | { many: true, choice: TargetChoice, error: string }}
 */
export const groundedChoice = (list, row, { what, nameOf, idOf, lineOf, again = "", said = "", seen = "", missing = "" }) => {
  const named = otherQuotedName(nameOf(row), said);
  if (named) {
    return {
      missing: true,
      choice: { reason: "target_not_found", what, query: named, candidates: [] },
      error: `사용자가 말한 ${what}${particle(what, "은/는")} 「${named}」인데 고른 ${what}${particle(what, "은/는")} 이름이 다른 「${nameOf(row)}」입니다. 이름이 비슷한 다른 ${what}${particle(what, "을/를")} 대신 고르지 말고, 「${named}」${particle(named, "이/가")} 없다고 알리세요.${missing}`,
    };
  }
  const loose = ungroundedChoice(Array.isArray(list) ? list : [], row, { nameOf, idOf, said, seen });
  if (!loose) return null;
  const { fits, words } = loose;
  const line = (one) => (lineOf ? lineOf(one) : `「${nameOf(one)}」`) + (idOf(one) ? ` (id ${idOf(one)})` : "");
  return {
    many: true,
    choice: {
      reason: "ambiguous",
      what,
      // 카드에는 모델이 넣은 id가 아니라 사용자가 한 말을 보인다.
      query: words.join(" "),
      candidates: fits.slice(0, CANDIDATE_LIMIT).map((one) => ({ id: String(idOf(one) || nameOf(one)), label: String(lineOf ? lineOf(one) : nameOf(one)).replace(/[「」]/g, "") })),
    },
    error: `사용자는 어느 ${what}인지 이름을 말하지 않았고, 말에 맞는 ${what}${particle(what, "이/가")} ${fits.length}개입니다. 하나를 짐작해 고르지 말고 사용자에게 물은 뒤 ${again || "그 id로"} 다시 부르세요:\n${fits
      .slice(0, 8)
      .map((one) => `- ${line(one)}`)
      .join("\n")}`,
  };
};

/**
 * @template T
 * @param {T[]} rows 고를 수 있는(권한을 통과한) 대상
 * @param {string} query 사용자가 말한 이름, 또는 id
 * @param {{ what: string, nameOf: (row: T) => string, idOf: (row: T) => string, lineOf?: (row: T) => string,
 *   openId?: string, pointsAtOpen?: boolean, again?: string, said?: string, seen?: string }} options
 *   what: "양식"처럼 대상을 이르는 말, openId: 지금 연 화면의 대상 id, pointsAtOpen: 말이 "이 ○○"처럼 연 것을 가리킴,
 *   again: 여럿일 때 다시 부를 방법(예: "manage_form target에 그 양식 id"),
 *   said: 사용자가 한 말(비우면 근거 검사를 하지 않음), seen: 바로 앞 답에서 사용자가 본 글
 * @returns {{ row: T } | { error: string, many?: boolean, missing?: boolean, choice?: TargetChoice }}
 */
export const pickTarget = (rows, query, { what, nameOf, idOf, lineOf, openId = "", pointsAtOpen = false, again = "", said = "", seen = "" }) => {
  const picked = pickTargetRow(rows, query, { what, nameOf, idOf, lineOf, openId, pointsAtOpen, again });
  if (!picked.row || (openId && idOf(picked.row) === String(openId))) return picked;
  return groundedChoice(rows, picked.row, { what, nameOf, idOf, lineOf, again, said, seen }) || picked;
};

const pickTargetRow = (rows, query, { what, nameOf, idOf, lineOf, openId = "", pointsAtOpen = false, again = "" }) => {
  const list = Array.isArray(rows) ? rows : [];
  const text = String(query || "").trim();
  const line = (row) => (lineOf ? lineOf(row) : `「${nameOf(row)}」`) + ` (id ${idOf(row)})`;
  const choice = (reason, from, extra = {}) => ({
    reason,
    what,
    query: text,
    candidates: from.slice(0, CANDIDATE_LIMIT).map((row) => ({ id: String(idOf(row)), label: String(lineOf ? lineOf(row) : nameOf(row)).replace(/[「」]/g, "") })),
    ...extra,
  });
  if (ID_RE.test(text)) {
    const byId = list.find((row) => idOf(row) === text);
    return byId
      ? { row: byId }
      : { missing: true, choice: choice("target_not_found", []), error: `그 ${what}${particle(what, "을/를")} 찾지 못했거나 다룰 권한이 없습니다.` };
  }
  const open = openId ? list.find((row) => idOf(row) === String(openId)) : null;
  if (open && (pointsAtOpen || !text)) return { row: open };
  if (!text) {
    const near = list.slice(0, 8).map(line).join(", ");
    return { many: true, choice: choice("ambiguous", list), error: `어느 ${what}인지 사용자에게 물으세요${near ? `: ${near}` : ""}.` };
  }
  const exact = list.filter((row) => fold(nameOf(row)) === fold(text));
  const hits = exact.length ? exact : list.filter((row) => titlesMatch(nameOf(row), text));
  if (hits.length === 1) return { row: hits[0] };
  if (hits.length > 1 && open && hits.includes(open)) return { row: open };
  if (!hits.length) {
    const near = list.slice(0, 12).map((row) => `「${nameOf(row)}」`).join(", ");
    const didYouMean = nearNames(list.map(nameOf), text);
    return {
      missing: true,
      choice: choice("target_not_found", [], { didYouMean }),
      error: `${quoteWith(text.slice(0, 40), "이/가")} 들어간 ${what}${particle(what, "이/가")} 없습니다.${near ? ` 다룰 수 있는 ${what}: ${near}.` : ""} 비슷한 다른 대상으로 바꾸지 말고 사용자에게 알리세요.`,
    };
  }
  return {
    many: true,
    choice: choice("ambiguous", hits),
    error: `이름이 맞는 ${what}${particle(what, "이/가")} ${hits.length}개입니다. 사용자에게 어느 것인지 물은 뒤 ${again || "그 id로"} 다시 부르세요:\n${hits
      .slice(0, 8)
      .map((row) => `- ${line(row)}`)
      .join("\n")}`,
  };
};
