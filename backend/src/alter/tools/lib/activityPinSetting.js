/**
 * 활동을 내 활동 목록 위에 고정하기(활동 카드의 「상단에 고정」, AltFormFavorite). 2026-12-19 피클 #1970: 화면에 단추가 있는데
 * Alter는 「활동은 상단 고정 대상이 아니다」라고 답했다. 고정은 이 사용자 혼자의 목록 순서라 활동을 고칠 권한이 없어도
 * 볼 수 있는 활동이면 된다(화면 컨트롤러 altFormFavorites.create와 같이 비공개 활동은 만든 사람만).
 */
import { AltFormFavorite } from "../../../models/index.js";

const idText = (value) => String(value?._id ?? value ?? "");

/** 고정할 수 있는 활동: 공개 활동이거나 내가 만든 비공개 활동(구성원 판정은 활동 목록 찾기가 학교 범위로 한다). */
const canPin = (form, _board, user) => !form.isDraft || idText(form.creator) === idText(user?._id);

const favorites = (ctx) => (ctx.deps?.AltFormFavorite ? ctx.deps.AltFormFavorite : AltFormFavorite(ctx.academyId));

export const ACTIVITY_PIN_SETTING = {
  id: "activity.pinned",
  target: "activity",
  area: "활동",
  // 찾기는 이름으로만 한다(괄호 안은 찾기에서 빠짐). 낱말 둘이라 「상단에 고정」·「상단 고정을 풀어」 모두 맞는다(matchSettings).
  label: "상단 고정(내 활동 목록 맨 위)",
  canUse: canPin,
  read: async (ctx, t) => Boolean(await favorites(ctx).exists({ user: ctx.user._id, form: t.form._id })),
  apply: async (ctx, t, value) => {
    const key = { user: ctx.user._id, form: t.form._id };
    if (!value) return favorites(ctx).deleteOne(key);
    return favorites(ctx).updateOne(key, { $setOnInsert: { ...key, board: t.board._id, school: t.form.school || t.board.schoolId } }, { upsert: true });
  },
  refresh: "boards",
};
