import { readLine } from "../../core/sayLine.js";
import { z } from "zod";
import { buildScheduleFields, readsAsWrite } from "../../../services/alterScheduleTime.js";
import { defineTool } from "../defineTool.js";
import { clip } from "../lib/compact.js";
import { judgeSays } from "../lib/askedJudge.js";

/**
 * 예약 내용(prompt)이 쓰기로 읽혀 제안을 만들지 않을 때 Alter가 읽는 글(#2749). 낱말 판정은 영어 「anything to grade」처럼
 * 조회의 대상으로 나온 낱말도 쓰기로 읽으므로, 조회를 부탁한 사용자에게 「예약은 조회만 됩니다」라고만 옮기면 알아듣지 못한다.
 */
const WRITE_ROUTINE_NOTE =
  "예약 제안을 만들지 않았습니다. 예약 내용(prompt)에 저장·제출·채점·지우기나 다른 사람에게 보내기로 읽히는 말이 있고, 사용자의 말에서 조회만 하는 예약을 시킨 부분을 확인하지 못했습니다. 예약 실행은 읽기만 하고 결과는 사용자 본인에게만 알립니다. 사용자가 조회·확인만 부탁했으면 prompt를 「…가 있는지 확인해 알려 주기」처럼 조회하는 말로 다시 적어 한 번만 더 부르세요. 사용자가 저장하거나 남에게 보내는 일을 예약해 달라고 했으면 다시 부르지 말고, 예약은 조회와 본인 알림만 한다고 알린 뒤 같은 때에 조회해 알려 주는 예약(예: 매일 9시에 채점할 항목이 있는지 정리)을 대신 제안하세요.";

/**
 * 낱말 판정이 막은 예약 내용을 사용자 말만 보는 판단기에 한 번 더 묻는다(lib/askedJudge.js). 낱말이 통과시키면 부르지 않는다.
 * 판단기가 없으면(시험 대본·키 없는 실행) 전처럼 막힌다. 예약 실행이 쓰지 못하게 하는 것은 이 판정이 아니라 도구 층이다
 * (agent/modeTools.js runsInMode가 쓰기 도구를 빼고, writeConfirm.proposeWrite가 채팅 밖에서 카드를 만들지 않는다).
 * @returns {Promise<"reads"|"judged"|"writes">}
 */
const promptVerdict = async (ctx, tool, args) => {
  if (!readsAsWrite(args.prompt)) return "reads";
  return (await judgeSays(ctx, tool, args, "routine")) ? "judged" : "writes";
};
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

const manageSchedule = defineTool({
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
    const verdict = await promptVerdict(ctx, manageSchedule, rawArgs);
    if (verdict === "writes") return { summary: WRITE_ROUTINE_NOTE, saved: false, error: "WRITE_ROUTINE" };
    try {
      const fields = buildScheduleFields({
        // 이름은 카드에서 고치는 표시 말이라, 비면 할 일(prompt) 첫 줄로 채운다(r7 db-morning-routine: 이름 없이 불러 한 번 더 돎).
        title: String(rawArgs.title || "").trim() || clip(String(rawArgs.prompt || "").split("\n")[0].trim(), 30),
        prompt: rawArgs.prompt,
        timezone: rawArgs.timezone,
        trigger: rawArgs.trigger,
        event: rawArgs.event,
        schedule: rawArgs.schedule,
      }, new Date(), zoneOf(ctx), { judgedReadOnly: verdict === "judged" }); // 시간대를 적지 않은 새 루틴은 학교 시간대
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
          // 저장할 때 낱말 판정을 다시 하지 않게 하는 표시. 대화에 저장된 제안에서만 읽는다(routes/alterScheduleHandlers.js).
          ...(verdict === "judged" ? { readOnlyJudged: true } : {}),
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

export default manageSchedule;
