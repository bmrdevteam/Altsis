import { classroomUsage, slotInMessage } from "../defs/getClassroomUsage.tool.js";
import { createAgentTools } from "../registry.js";
import { boardWorkDeps } from "../../routing/rules/intent.js";

const rooms = ["과학실", "2-1", "1-1", "2-2", "체육관"];
const courses = [
  { classTitle: "2학년 과학", classroom: "과학실", time: [{ label: "월3", day: "월" }, { label: "수2", day: "수" }] },
  { classTitle: "1학년 과학", classroom: "과학실", time: [{ label: "목1", day: "목" }] },
  { classTitle: "체육", classroom: "체육관", time: [{ label: "화4", day: "화" }] },
  { classTitle: "시간 없는 수업", classroom: "2-1", time: [] },
];

describe("#905 강의실 사용과 빈 강의실", () => {
  test("월요일 3교시에 쓰는 강의실을 빼고 빈 강의실을 셈한다", () => {
    const out = classroomUsage({ rooms, courses, day: "월요일", period: 3 });
    expect(out.busy).toEqual([{ room: "과학실", classTitles: ["2학년 과학"] }]);
    expect(out.free).toEqual(["2-1", "1-1", "2-2", "체육관"]);
    expect(out.summary).toContain("비어 있는 강의실 4개");
    expect(out.summary).toContain("시간이 비어 있는 수업 1개");
  });

  test("시간을 주지 않으면 강의실마다 요일·교시 순으로 쓰는 수업을 적는다", () => {
    const out = classroomUsage({ rooms, courses });
    expect(out.rooms[0]).toEqual({ room: "과학실", listed: true, uses: ["월 3교시 2학년 과학", "수 2교시 2학년 과학", "목 1교시 1학년 과학"] });
    expect(out.summary).toContain("2-2: 쓰는 수업 없음");
  });

  test("학기 강의실 목록에 없지만 수업에 적힌 강의실도 센다", () => {
    const out = classroomUsage({ rooms: ["과학실"], courses: [{ classTitle: "음악", classroom: "음악실", time: [{ label: "월3" }] }], day: "월", period: 3 });
    expect(out.notInSeasonList).toEqual(["음악실"]);
    expect(out.busy.map((b) => b.room)).toEqual(["음악실"]);
    expect(out.free).toEqual(["과학실"]);
  });

  test("말에서 요일·교시를 읽는다", () => {
    expect(slotInMessage("월요일 3교시에 비어 있는 강의실 있어?")).toEqual({ day: "월", period: 3 });
    expect(slotInMessage("매일 3교시")).toBeNull();
  });

  test("강의실을 말한 턴에 도구가 실리고, 핸들러가 사용자 말의 시간으로 셈한다", async () => {
    const deps = boardWorkDeps({ message: "월요일 3교시에 비어 있는 강의실 있어?" });
    const tool = createAgentTools({ ...deps, mode: "chat" }).find((t) => t.name === "get_classroom_usage");
    expect(tool).toBeTruthy();
    expect(createAgentTools({ ...boardWorkDeps({ message: "내 할 일 알려줘" }), mode: "chat" }).map((t) => t.name)).not.toContain("get_classroom_usage");
    const out = await tool.execute(
      {
        academyId: "a",
        user: { _id: "t1", auth: "owner" },
        school: { _id: "s1" },
        seasonId: "season1",
        userMessage: "월요일 3교시에 비어 있는 강의실 있어?",
        loadClassroomUsage: async () => ({ rooms, courses }),
      },
      {}
    );
    expect(out.error).toBeUndefined();
    expect(out.free).toEqual(["2-1", "1-1", "2-2", "체육관"]);
  });
});
