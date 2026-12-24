/**
 * 「방금 만든 활동」「지금 열어 둔 이 활동」처럼 이름 없이 가리킨 활동을 활동 id로 바꾼다(#1317).
 *
 * 활동 설정(공개·마감 등)과 활동 고치기는 활동 이름으로 찾는데, 가리키는 말에는 이름이 없어 아무것도
 * 찾지 못했고 모델은 「지원하지 않는 기능」이라고 답했다. 이름 대신 가리키는 말이면
 * ① 지금 연 화면의 활동(pageContext.formId) ② 없으면 이 학교에서 내가 가장 최근에 만든 활동을 쓴다.
 * 어느 쪽으로 정했는지 note로 돌려주어 카드와 답이 그 활동을 밝히게 한다.
 */

import { AltForm } from "../../../models/index.js";
import { seoulLabel } from "./wallTime.js";
import { adminFormSettingMiss } from "./adminForms.js";
import { quoteWith } from "../../core/particle.js";
import { say, sayAs } from "../../core/say.js";
import { quotedNames } from "../../core/quotedName.js";

const ID_RE = /^[a-f0-9]{24}$/i;

/** 가리키는 말(이름이 아닌 말). 이 낱말과 활동 종류 낱말만으로 된 target은 이름이 없는 것이다. */
const POINT_WORDS = ["이", "그", "저", "지금", "방금", "아까", "최근", "마지막", "가장", "새로", "막", "이번", "열어", "열어둔", "열린", "연", "둔", "보고", "있는", "만든", "만들었던", "생성한", "올린", "이거", "이것", "그거", "그것"];
const KIND_WORDS = ["활동", "퀴즈", "설문", "과제", "신청서", "투표", "양식", "폼"];
/** 화면이 아니라 「최근에 만든 것」을 가리키는 말. */
const RECENT_WORDS = ["방금", "아까", "최근", "마지막", "새로", "막"];
const PARTICLES = ["에서", "으로", "을", "를", "은", "는", "이", "가", "의", "로", "도", "에"];

const bare = (token) => {
  for (const tail of PARTICLES) {
    if (token.length > tail.length && token.endsWith(tail)) {
      const stem = token.slice(0, -tail.length);
      if (POINT_WORDS.includes(stem) || KIND_WORDS.includes(stem)) return stem;
    }
  }
  return token;
};

const tokensOf = (text) =>
  String(text || "")
    .replace(/[「」『』"'.,!?]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map(bare);

/** target이 이름 없이 가리키기만 하는지(빈 값 포함). */
export const isPointingTarget = (text) => {
  const tokens = tokensOf(text);
  return tokens.every((token) => POINT_WORDS.includes(token) || KIND_WORDS.includes(token));
};

const saysRecent = (text) => tokensOf(text).some((token) => RECENT_WORDS.includes(token));

const newestMine = async (ctx) => {
  if (ctx.deps?.newestMyActivity) return ctx.deps.newestMyActivity(ctx);
  const schoolId = ctx.school?._id || ctx.schoolId;
  if (!schoolId || !ctx.user?._id || !ctx.academyId) return null;
  const boardId = String(ctx.pageContext?.boardId || "");
  return AltForm(ctx.academyId)
    .findOne({ school: schoolId, creator: ctx.user._id, isActive: { $ne: false }, ...(ID_RE.test(boardId) ? { board: boardId } : {}) })
    .sort({ createdAt: -1 })
    .select("_id title createdAt")
    .lean();
};

const squash = (value) => String(value ?? "").replace(/[「」'"\s]/g, "").toLowerCase();

/**
 * 이번 턴 확인 카드(저장 전)가 새로 지을 이름(복사본 이름·새 제목)을 가리키는가(#1222 45R).
 * 「복사해서 복사본만 마감을 …로」에서 복사본은 카드를 눌러야 생기는데, 이름으로 못 찾자 연 화면의 원본으로 정해
 * 원본 마감을 바꾸는 카드를 냈다. 그런 이름이면 다른 활동으로 대신 고르지 않고 까닭을 돌려준다(writeConfirm이 남은 단계로 붙이라는 말을 잇는다).
 */
const madeByPendingCard = (ctx, text) => {
  const asked = squash(text);
  if (asked.length < 2) return "";
  const item = (ctx?.writeTurn?.items || []).find((one) =>
    [one?.input?.name, one?.input?.title].some((name) => typeof name === "string" && squash(name).length >= 2 && asked.includes(squash(name)))
  );
  return item ? `${quoteWith(String(text).slice(0, 60), "은/는")} 이번 턴 확인 카드(「${item.title || item.toolName}」)를 눌러야 생기는 이름이라 아직 없습니다. 지금 연 화면의 활동이나 다른 활동으로 대신 고르지 마세요.` : "";
};

/**
 * 가리키는 target을 활동 id로. 이름이 있으면 그대로 둔다.
 * @returns {Promise<{ text: string, note?: string }>}
 */
export const pointedActivity = async (ctx, target) => {
  const text = String(target || "").trim();
  // 관리자 양식 화면의 그 양식이면 활동을 찾지 않는다(#1222). 부르는 쪽은 text가 비면 error를 알린다.
  const adminMiss = adminFormSettingMiss(ctx?.pageContext, isPointingTarget(text) ? "" : text);
  if (adminMiss) return { text: "", error: adminMiss };
  const pending = isPointingTarget(text) ? "" : madeByPendingCard(ctx, text);
  if (pending) return { text: "", error: pending };
  if (!isPointingTarget(text)) return { text };
  // 빈 target이면 사용자 말에서 「방금 만든」을 본다(모델이 가리키는 말을 target에 옮기지 않을 때).
  const recent = saysRecent(text) || (!text && saysRecent(ctx.userMessage || ctx.message));
  const screenId = String(ctx.pageContext?.formId || "").trim();
  // 「방금 만든」은 화면보다 최근 활동이 먼저다. 원본을 연 채 복사본을 만들고 「방금 만든 것 고쳐 줘」라고 하면
  // 열린 원본이 바뀌었다(#1353). 가장 최근 활동이 화면의 활동이면 화면으로 밝힌다.
  const form = recent ? await newestMine(ctx).catch(() => null) : null;
  const newest = form?._id ? String(form._id) : "";
  if (ID_RE.test(screenId) && (!newest || newest === screenId)) return { text: screenId, note: "지금 연 화면의 활동입니다." };
  // 가리키기만 하고 정할 곳이 없으면 이름으로 찾지 않는다(「이 활동」의 「활동」으로 아무 활동이나 맞지 않게).
  if (!newest) return { text: "" };
  const made = form.createdAt ? seoulLabel(form.createdAt, ctx) : "";
  const title = String(form.title || "").slice(0, 40);
  const note = sayAs(`내가 가장 최근에 만든 활동 「${title}」입니다${made ? `(${made} 만듦)` : ""}.`, made ? "say.note.targetNewestAt" : "say.note.targetNewest", made ? { title, at: new Date(form.createdAt).toISOString() } : { title });
  return { text: String(form._id), note: note.text };
};

/**
 * 이름으로 못 찾은 활동을 대신 정한다(#1447 화면 대체, #1222 46R).
 * ① 사용자가 따옴표로 부른 이름으로 다시 찾는다(모델이 target을 잘못 옮긴 경우).
 * ② 그래도 없으면 연 화면의 활동으로 정하되, 사용자가 따옴표로 부른 이름이 있는데 그 이름이 화면 활동 제목과 겹치지 않으면 대신 고르지 않는다
 *    (46R: 「퀴즈」의 설명·마감 한 요청에서 마감 카드가 연 화면의 「투표」를 겨냥했다).
 * @param {(ctx: object, text: string) => Promise<object[]>} find 활동 찾기(settingsCatalog findEditableActivities)
 * @returns {Promise<{ rows: object[], note?: string }>}
 */
export const activityInsteadOfMiss = async (ctx, text, find) => {
  const said = quotedNames(ctx?.userMessage || ctx?.message || "").filter((name) => squash(name).length >= 2 && squash(name) !== squash(text));
  for (const name of said) {
    const rows = await find(ctx, name);
    if (rows.length || rows.blocked) return { rows, note: sayAs(`사용자가 부른 ${quoteWith(name.slice(0, 40), "으로/로")} 찾았습니다.`, "say.note.targetByCalledName", { name: name.slice(0, 40) }).text };
  }
  const screenId = String(ctx?.pageContext?.formId || "").trim();
  if (!ID_RE.test(screenId) || screenId === String(text || "").trim()) return { rows: [] };
  const rows = await find(ctx, screenId);
  const title = squash(rows[0]?.form?.title);
  const fits = (name) => Boolean(title) && (title.includes(squash(name)) || squash(name).includes(title));
  if (said.length && !said.some(fits)) return { rows: [] };
  return { rows, note: say("say.note.targetScreenInstead", { name: String(text).slice(0, 40) }).text };
};
