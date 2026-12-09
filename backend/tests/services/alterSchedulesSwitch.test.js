import { applyAcademyAiFlags } from "../../src/services/academyAiFlags.js";
import { enqueueAlterEvent } from "../../src/services/alterEvent.js";
import {
  beginManualRun,
  confirmProposal,
  createScheduleForUser,
} from "../../src/services/alterScheduleService.js";
import { executeClaimedSchedule } from "../../src/services/alterScheduleRun.js";

const user = { _id: "507f1f77bcf86cd799439011", userId: "teacher1" };

const depsWith = (academy) => ({
  findSeason: async () => ({ _id: "season1", school: "school1" }),
  findRegistration: async () => ({ role: "teacher" }),
  findAcademy: async () => academy,
  model: {
    findOne: async () => null,
    countDocuments: async () => 0,
    create: async () => {
      throw new Error("must not save while schedules are off");
    },
  },
});

const off = { aiEnabled: true, alterEventTriggersEnabled: true };

const body = {
  season: "season1",
  title: "아침 할 일",
  prompt: "오늘 할 일을 조회해서 정리해 줘",
  timezone: "Asia/Seoul",
  schedule: { kind: "daily", time: "08:00" },
};

describe("academy schedule switch", () => {
  test("a new academy starts with scheduled runs off and a teacher cannot create one", async () => {
    await expect(
      createScheduleForUser("demo", user, body, "settings", depsWith(off))
    ).rejects.toMatchObject({ code: "SCHEDULES_DISABLED", status: 403 });
  });

  test("confirming a chat proposal is refused while the switch is off", async () => {
    const proposal = { saved: false, action: "create", ...body };
    await expect(
      confirmProposal("demo", user, { season: "season1", proposal }, depsWith(off))
    ).rejects.toMatchObject({ code: "SCHEDULES_DISABLED" });
  });

  test("run now is refused while the switch is off", async () => {
    await expect(
      beginManualRun("demo", user, "507f1f77bcf86cd799439012", "season1", depsWith(off))
    ).rejects.toMatchObject({ code: "SCHEDULES_DISABLED" });
  });

  test("events are not queued unless both schedules and event triggers are on", async () => {
    const apply = jest.fn();
    const routines = async () => [
      { _id: "r1", user: "u1", enabled: true, trigger: "event", event: { types: ["form_posted"] } },
    ];
    const evt = { type: "form_posted", actorUserId: "u2" };
    const result = await enqueueAlterEvent("demo", evt, {
      apply,
      findRoutines: routines,
      findAcademy: async () => off,
      isTeacher: async () => true,
      canQueue: async () => true,
    });
    expect(result).toEqual({ queued: 0, reason: "disabled" });
    expect(apply).not.toHaveBeenCalled();
  });

  test("a run whose context load reports the switch off ends as skipped without calling the model", async () => {
    const executeAgent = jest.fn();
    const save = jest.fn();
    const disabled = Object.assign(new Error("예약 실행이 꺼져 있어 건너뛰었습니다."), {
      code: "SCHEDULES_DISABLED",
      skip: true,
    });
    const patch = await executeClaimedSchedule({
      academyId: "demo",
      doc: { _id: "s1", season: "season1", prompt: "할 일", trigger: "time", runs: [] },
      deps: {
        loadContext: async () => {
          throw disabled;
        },
        executeAgent,
        persistTurn: jest.fn(),
        notify: jest.fn(),
        save,
      },
    });
    expect(executeAgent).not.toHaveBeenCalled();
    expect(patch.lastStatus).toBe("skipped");
  });

  test("only the owner can turn scheduled runs on", () => {
    const academy = { aiEnabled: true };
    expect(applyAcademyAiFlags(academy, { alterSchedulesEnabled: true }).status).toBe(403);
    expect(academy.alterSchedulesEnabled).toBeUndefined();
    applyAcademyAiFlags(academy, { alterSchedulesEnabled: true }, { owner: true });
    expect(academy.alterSchedulesEnabled).toBe(true);
    expect(academy.aiEnabled).toBe(true);
  });
});

describe("schedule proposal tool follows the academy switch", () => {
  const toolsSeen = async (academy) => {
    const { runAlterAgent } = await import("../../src/alter/agent/runAlterAgent.js");
    let names = [];
    await runAlterAgent({
      ctx: { academy, user: { _id: "u1" }, registration: { role: "teacher" } },
      input: { message: "할 일 알려 줘" },
      mode: "chat",
      provider: {
        generate: async (turn) => {
          names = (turn.tools || []).map((tool) => tool.name || tool.function?.name);
          return { text: "확인했습니다.", toolCalls: [] };
        },
      },
    });
    return names;
  };

  test("Alter does not offer to make a schedule while the switch is off", async () => {
    expect(await toolsSeen({ aiEnabled: true })).not.toContain("manage_schedule");
    expect(await toolsSeen({ aiEnabled: true, alterSchedulesEnabled: true })).toContain(
      "manage_schedule"
    );
  });

  test("chat keeps its chat-only read tools while the switch is off", async () => {
    const off = await toolsSeen({ aiEnabled: true });
    for (const name of ["search_school_data", "lookup_credit_rules", "get_current_screen", "get_my_students", "get_course_evaluations", "get_student_records"]) {
      expect(off).toContain(name);
    }
  });
});
