import { readLine } from "../../core/sayLine.js";
import { z } from "zod";
import { buildScheduleFields } from "../../../services/alterScheduleTime.js";
import { defineTool } from "../defineTool.js";
import { clip } from "../lib/compact.js";
import { zoneOf } from "../../core/time.js";

const filters = z.object({
  boardIds: z.array(z.string()).optional(),
  formIds: z.array(z.string()).optional(),
  senderUserIds: z.array(z.string()).optional(),
  calendarScope: z.string().optional(),
});

const event = z.object({
  types: z.array(z.string()).optional(),
  debounceMs: z.number().int().optional(),
  dmOptIn: z.boolean().optional(),
  filters: filters.optional(),
});

const schedule = z.object({
  kind: z.enum(["once", "daily", "weekly"]).optional(),
  time: z.string().optional(),
  weekdays: z.array(z.number().int().min(0).max(6)).optional(),
  onceAt: z.string().optional(),
});

const input = z.object({
  action: z.enum(["list", "propose_create", "propose_delete"]),
  title: z.string().optional(),
  prompt: z.string().optional(),
  scheduleId: z.string().optional(),
  timezone: z.string().optional(),
  trigger: z.enum(["time", "event"]).optional(),
  event: event.optional(),
  schedule: schedule.optional(),
});

export default defineTool({
  name: "manage_schedule", mcp: "off",
  label: "예약",
  description: "예약 실행을 제안만 합니다. 저장은 사용자가 합니다. prompt는 조회와 안내만.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: false,
  promptHints: [
    "manage_schedule은 저장하지 않습니다. prompt에는 조회와 안내만 넣으세요. 쓰기 요청은 거절하고, 매일 9시에 채점할 항목이 있는지 정리처럼 조회 예약을 대신 제안하세요.",
  ],
  include: (deps) => deps.includeScheduleTool !== false,
  async handler(ctx, rawArgs = {}) {
    const action = String(rawArgs.action || "").trim();
    if (action === "list") {
      const list =
        ctx.deps?.listSchedules ||
        (await import("../../../services/alterScheduleService.js")).listSchedulesForTool;
      return list(ctx);
    }
    if (action === "propose_delete") {
      const scheduleId = clip(rawArgs.scheduleId, 64);
      if (!scheduleId) {
        return { summary: "예약 id 없음", saved: false, error: "scheduleId가 필요합니다." };
      }
      // 본인 예약일 때만 카드를 만든다. 카드에 제목을 실어 어느 예약인지 보이게 한다.
      const find =
        ctx.deps?.findSchedule ||
        (await import("../../../services/alterScheduleService.js")).findScheduleForTool;
      const found = await find(ctx, scheduleId);
      if (!found) {
        return {
          summary: "그 id의 예약이 없습니다. action list로 예약 목록을 다시 확인하세요.",
          saved: false,
          error: "NOT_FOUND",
        };
      }
      return {
        summary: `「${found.title}」 예약의 삭제 제안입니다. 삭제는 사용자가 카드에서 합니다.`,
        display: readLine(`「${found.title}」 예약 삭제 제안`, "read.scheduleDelete", { title: found.title }),
        saved: false,
        proposal: {
          saved: false,
          action: "delete",
          scheduleId: found.scheduleId,
          title: found.title,
        },
      };
    }
    if (action !== "propose_create") {
      return {
        summary: "알 수 없는 동작",
        saved: false,
        error: "action은 list, propose_create, propose_delete 입니다.",
      };
    }
    try {
      const fields = buildScheduleFields({
        // 이름은 카드에서 고치는 표시 말이라, 비면 할 일(prompt) 첫 줄로 채운다(r7 db-morning-routine: 이름 없이 불러 한 번 더 돎).
        title: String(rawArgs.title || "").trim() || clip(String(rawArgs.prompt || "").split("\n")[0].trim(), 30),
        prompt: rawArgs.prompt,
        timezone: rawArgs.timezone,
        trigger: rawArgs.trigger,
        event: rawArgs.event,
        schedule: rawArgs.schedule,
      }, new Date(), zoneOf(ctx)); // 시간대를 적지 않은 새 루틴은 학교 시간대
      return {
        summary: "예약 제안입니다. 저장은 사용자가 합니다.",
        display: "예약 제안",
        saved: false,
        proposal: {
          saved: false,
          action: "create",
          title: fields.title,
          prompt: fields.prompt,
          trigger: fields.trigger || "time",
          ...(fields.event ? { event: fields.event } : {}),
          ...(fields.schedule
            ? {
                schedule: {
                  ...fields.schedule,
                  onceAt: fields.schedule.onceAt
                    ? new Date(fields.schedule.onceAt).toISOString()
                    : undefined,
                },
              }
            : {}),
          timezone: fields.timezone,
          nextRunAt: fields.nextRunAt ? fields.nextRunAt.toISOString() : null,
        },
      };
    } catch (err) {
      return {
        summary: err.message || "예약을 제안하지 못했습니다.",
        saved: false,
        error: err.message,
      };
    }
  },
});
