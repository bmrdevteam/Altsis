/**
 * 내가 고칠 수 있는 활동 하나 고르기(활동 고치기·채점 방식 정하기가 같이 쓴다).
 * 이름이 여럿에 맞으면 고를 말을, 없으면 이유를 돌려준다. 카드를 누를 때 그사이 바뀌었는지는 formStamp로 견준다.
 */

import { quoteWith } from "../../core/particle.js";
import { quotedNames } from "../../core/quotedName.js";
import { pointedActivity } from "./activityTarget.js";
import { groundedChoice } from "./targets.js";
import { screenItems } from "../../core/screenContext.js";
import { findEditableActivities } from "./settingsCatalog.js";
import { countFormQuestions } from "../../../utils/formQuestions.js";

export const findActivities = (ctx, target) => (ctx.deps?.findEditableActivities || findEditableActivities)(ctx, target);

const ID_RE = /^[a-f0-9]{24}$/i;

const askedCount = countFormQuestions;

/** 마지막 저장 시각을 서울 시각 「12월 12일 22:21」 꼴로. 없으면 "". */
export const savedAt = (form) => {
  const time = form?.updatedAt || form?.createdAt;
  const date = time ? new Date(time) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(date)
      .map((part) => [part.type, part.value])
  );
  return `${parts.month}월 ${parts.day}일 ${parts.hour}:${parts.minute}`;
};

/** 활동 id와 마지막 저장 시각. 카드를 만든 뒤 활동이 바뀌었으면 저장하지 않는다. */
export const formStamp = (form) => {
  const time = form?.updatedAt ? new Date(form.updatedAt).getTime() : 0;
  return `${String(form?._id || "")}:${Number.isFinite(time) ? time : 0}`;
};

/**
 * @param {string} target 활동 이름, 「보드/활동」, 또는 활동 id
 * @param {{ tool?: string }} [options] 여럿일 때 다시 부를 도구 이름
 * @returns {Promise<{ row?: object, error?: string }>}
 */
export const pickEditableActivity = async (ctx, target, { tool = "" } = {}) => {
  // 「방금 만든 활동」「이 활동」은 화면의 활동이나 내가 최근에 만든 활동으로 정한다(#1317).
  const pointed = await pointedActivity(ctx, target);
  if (!pointed.text) return { error: "어느 활동인지 활동 이름이 필요합니다. 지금 연 활동 화면도, 최근에 만든 활동도 없습니다." };
  const text = pointed.text;
  const rows = (await findActivities(ctx, text)).map((row) => (pointed.note ? { ...row, note: [pointed.note, row.note].filter(Boolean).join(" ") } : row));
  if (!rows.length) {
    return {
      missing: true,
      error: `${quoteWith(text.slice(0, 40), "이/가")} 들어간, 내가 고칠 수 있는 활동이 없습니다. 활동은 작성자·보드 관리자·학교 관리자가 고칠 수 있고, 비공개 활동은 작성자만 고칠 수 있습니다.`,
    };
  }
  if (rows.length > 1) {
    // 「보드/활동」이 똑같은 활동이 둘 이상이면 이름으로는 다시 골라도 또 여럿이다. 문항 수·저장 시각으로 구분해 보여 주고
    // 고른 것은 활동 id로 다시 부르게 한다(#846: 같은 이름 양식 둘에서 「두 번째」를 고르자 찾지 못함).
    const picks = rows.map((row) => row.pick);
    const twins = picks.some((pick, index) => picks.indexOf(pick) !== index);
    const lines = rows.slice(0, 5).map((row, index) => {
      const facts = [row.state, `문항 ${askedCount(row.form)}개`, savedAt(row.form) ? `마지막 저장 ${savedAt(row.form)}` : ""].filter(Boolean);
      return `${index + 1}) 「${row.pick}」(${facts.join(", ")})${twins ? `: activity "${row.id}"` : ""}`;
    });
    return {
      error: `같은 이름의 활동이 ${rows.length}개입니다:\n${lines.join("\n")}\n사용자에게 문항 수·저장 시각을 함께 보여 주며 어느 것인지 묻고, ${
        twins ? "고른 활동의 id를 activity에 넣어" : "activity에 「보드/활동」 꼴로"
      } ${tool ? `${tool} 도구를 ` : ""}다시 부르세요.`,
    };
  }
  // 사용자가 이름을 말하지 않았는데 화면 목록의 활동 여럿이 맞으면 모델이 고른 하나 대신 묻는다(#1312, core/screenContext).
  const loose = pointed.note ? null : groundedChoice(screenItems(ctx.pageContext, "activity"), { title: rows[0].form?.title, id: rows[0].id }, {
    what: "활동", nameOf: (one) => one.title, idOf: (one) => one.id, again: `${tool || "도구"}의 activity에 그 활동 id를 넣어`,
    said: ctx.decideForMe ? "" : `${ctx.userMessage ?? ""} ${ctx.taskRequest ?? ""}`.trim(), seen: ctx.priorAnswer || "",
  });
  if (loose) return loose;
  // 이름이 같은 활동이 또 있을 수 있으면, 다시 부를 때 그 활동 id로 부르게 한다.
  const row = { ...rows[0], again: ID_RE.test(text) ? `"${text}"` : rows[0].again };
  return row.note ? { row, note: row.note } : { row };
};

/**
 * 사용자가 따옴표로 이름을 댄, 화면에 연 활동이 아닌 다른 활동(#1353). 원본 편집 화면을 연 채 「복사본 '… (복사)'만
 * 고쳐 줘」라고 하면 화면 초안은 열린 원본에 들어간다. 제목이 똑같은 활동 하나만 본다. 없으면 null.
 */
export const namedOtherActivity = async (ctx, message) => {
  const screenId = String(ctx?.pageContext?.formId || "");
  const flat = (text) => String(text || "").replace(/\s+/g, "");
  for (const name of quotedNames(message)) {
    const rows = await findActivities(ctx, name).catch(() => []);
    const same = rows.filter((row) => flat(row.form?.title) === flat(name));
    if (same.length === 1 && String(same[0].form?._id || "") !== screenId) return same[0];
  }
  return null;
};
