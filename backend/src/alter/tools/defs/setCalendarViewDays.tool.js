/**
 * 내 일정 화면의 주간 표시 요일을 바꾼다("주간 보기는 월~금만"). 본인 설정만 바꾸며, 확인 카드를 누른 뒤에 저장한다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle } from "../../core/particle.js";
import { getOrCreateCalendarSetting } from "../../../services/calendarSettings.js";
import { defineTool } from "../defineTool.js";

const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"];

/** [1,2,3,4,5] → "월~금", [0,6] → "일, 토". 일요일은 주의 첫날(0)이다. */
export const describeDays = (days) => {
  const sorted = [...new Set(days)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort((a, b) => a - b);
  if (sorted.length === 7) return "일~토(매일)";
  const runs = [];
  for (const d of sorted) {
    const last = runs[runs.length - 1];
    if (last && d === last[1] + 1) last[1] = d;
    else runs.push([d, d]);
  }
  return runs
    .map(([a, b]) => (a === b ? DAY_NAMES[a] : b === a + 1 ? `${DAY_NAMES[a]}, ${DAY_NAMES[b]}` : `${DAY_NAMES[a]}~${DAY_NAMES[b]}`))
    .join(", ");
};

const normalizeDays = (days) =>
  [...new Set(days)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort((a, b) => a - b);

export default defineTool({
  name: "set_calendar_view_days",
  label: "일정 표시 요일",
  description: "내 일정 화면 주간 보기에 보일 요일을 바꿉니다(0=일, 1=월 … 6=토). 확인 카드를 누르면 저장합니다.",
  input: z
    .object({
      days: z.array(z.number().int().min(0).max(6)).min(1, "요일을 하나 이상 고르세요.").max(7),
    })
    .strict(),
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: true,
    requiredRoles: ["owner", "admin", "manager", "teacher", "student"],
    costTier: "low",
  },
  promptHints: [
    "일정 화면의 주간 표시 요일(\"월~금만 보이게\")은 set_calendar_view_days(days: 0=일…6=토)로 바꿉니다.",
  ],
  include: () => true,
  async propose(ctx, data) {
    const next = normalizeDays(data.days);
    if (!next.length) return { error: "INVALID_INPUT", summary: "요일을 하나 이상 고르세요." };
    const setting = await getOrCreateCalendarSetting(ctx.academyId, ctx.user);
    const before = normalizeDays(setting.visibleDays || [0, 1, 2, 3, 4, 5, 6]);
    if (before.join() === next.join()) {
      return { error: "INVALID_INPUT", summary: `이미 ${describeDays(next)}만 보이게 되어 있습니다.` };
    }
    return {
      summary: `일정 화면 주간 보기의 표시 요일을 ${describeDays(before)}에서 ${describeDays(next)}${particle(describeDays(next), "으로/로")} 바꿉니다.`,
      pin: before.join(","),
    };
  },
  async commit(ctx, data, { pin } = {}) {
    const next = normalizeDays(data.days);
    if (!next.length) throw new AlterError("INVALID_INPUT", 400, "요일을 하나 이상 고르세요.");
    const setting = await getOrCreateCalendarSetting(ctx.academyId, ctx.user);
    const before = normalizeDays(setting.visibleDays || [0, 1, 2, 3, 4, 5, 6]);
    if (pin && pin !== before.join(",")) {
      throw new AlterError("INVALID_INPUT", 409, "카드를 만든 뒤 설정이 바뀌었습니다. 다시 요청해 주세요.");
    }
    setting.visibleDays = next;
    await setting.save();
    return { summary: `주간 보기에 ${describeDays(next)}만 보이게 했습니다.`, refresh: "calendarSettings" };
  },
});
