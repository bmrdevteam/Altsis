/**
 * 보드 화면의 「상단에 고정」은 글에도 활동에도 있다. manage_post pin·unpin이 글을 찾지 못하면 같은 이름의 활동을 고정한다.
 * 2026-12-22 피클 #1970 71R: 「「…」 활동을 상단에 고정해 줘」가 계획에서 보드 글 관리로 가서 「글을 찾지 못했다」로 끝났다.
 * 설정 쪽(change_setting activity.pinned)과 같은 ACTIVITY_PIN_SETTING(권한·읽기·저장)을 쓴다. 카드 stamp가 「a:」로 시작하면 활동이다.
 */
import { AlterError } from "../../core/errors.js";
import { quoteWith } from "../../core/particle.js";
import { sayParts } from "../../core/say.js";
import { ACTIVITY_PIN_SETTING } from "./activityPinSetting.js";
import { findEditableActivities } from "./settingsCatalog.js";

const PREFIX = "a:";

export const isActivityPin = (pin) => String(pin || "").startsWith(PREFIX);

// 시험은 활동 찾기를 넘긴다(DB 없이).
const findActivities = (ctx, text) => (ctx.deps?.findPinnableActivities || findEditableActivities)(ctx, text, ACTIVITY_PIN_SETTING.canUse);

const boardName = (row) => String(row.board?.name || row.board?.title || "보드");
const stampOf = (row, on) => `${PREFIX}${row.id}:${on ? 1 : 0}`;

/** 글 대신 활동 하나를 찾는다. 하나가 아니면 null(글 쪽 오류를 그대로 둔다). */
const findOne = async (ctx, text) => {
  const named = String(text || "").trim() || String(ctx.pageContext?.formId || "");
  if (!named) return null;
  const rows = await findActivities(ctx, named);
  return rows.length === 1 ? rows[0] : null;
};

/** manage_post propose의 활동 쪽. 글을 못 찾았을 때만 부른다. @returns {Promise<object|null>} */
export const proposeActivityPin = async (ctx, data) => {
  if (data.action === "delete") return null;
  const row = await findOne(ctx, data.post);
  if (!row) return null;
  const on = data.action === "pin";
  const now = await ACTIVITY_PIN_SETTING.read(ctx, row);
  if (now === on) return { read: true, summary: `${row.label} 활동은 이미 ${on ? "고정되어" : "고정되지 않아"} 있습니다. 카드를 만들지 않았습니다.` };
  const what = on ? "내 활동 목록 맨 위에 고정합니다" : "내 활동 목록 고정에서 풉니다";
  return {
    // 대상 이름표가 목록이 만든 꼴(「제목」(보드))일 때만 제목·보드를 값으로 싣는다. 아니면 원문을 보인다.
    summary: sayParts(`${row.label} 활동을 ${what}(나에게만 보이는 순서).`, [`「${row.form?.title}」(${boardName(row)})` === row.label ? [on ? "say.summary.activityPin" : "say.summary.activityUnpin", { title: String(row.form.title), board: boardName(row) }] : null]),
    input: { action: data.action, post: row.id, board: String(row.board._id) },
    pin: stampOf(row, now),
  };
};

/** manage_post commit의 활동 쪽. */
export const commitActivityPin = async (ctx, data, pin) => {
  const rows = await findActivities(ctx, data.post);
  if (rows.length !== 1) throw new AlterError("FORBIDDEN", 403, "활동을 찾지 못했거나 고정할 수 없습니다.");
  const row = rows[0];
  const on = data.action === "pin";
  if (stampOf(row, await ACTIVITY_PIN_SETTING.read(ctx, row)) !== pin) {
    throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 고정 상태가 바뀌었습니다. 다시 요청해 주세요.");
  }
  await ACTIVITY_PIN_SETTING.apply(ctx, row, on);
  return {
    summary: `${quoteWith(row.form.title, "을/를")} ${on ? "내 활동 목록 맨 위에 고정했습니다" : "고정에서 풀었습니다"}.`,
    refresh: "boards",
  };
};
