import { reminderNotes } from "../lib/reminderNotes.js";
import createReminder from "../defs/createReminder.tool.js";

describe("리마인더 카드가 사용자 말과 다른 점을 밝힌다 (#719)", () => {
  test("할 일이라고 부르고 마감일만 주면 리마인더로 넣는다는 것과 정한 시각을 말한다", () => {
    const note = reminderNotes(
      { userMessage: "이번 주 금요일(12/18)까지 '기말고사 감독 시간표 확인' 할 일을 추가해줘. 우선순위는 높음으로." },
      "09:00"
    );
    expect(note).toMatch(/할 일 목록이 없어 리마인더로/);
    expect(note).toMatch(/알림 시각을 말하지 않아 따로 정했습니다\(09:00\)/);
  });

  test("시각을 말한 알림 요청에는 덧붙이지 않는다", () => {
    expect(reminderNotes({ userMessage: "내일 오전 8시에 출석 확인 알려 줘" }, "08:00")).toBe("");
    expect(reminderNotes({ userMessage: "금요일 15:30에 회의 자료 챙기라고 알려 줘" }, "15:30")).toBe("");
  });

  test("사용자 말을 모르면 덧붙이지 않는다", () => {
    expect(reminderNotes({}, "09:00")).toBe("");
  });

  test("확인 카드 문구에 들어간다", async () => {
    const out = await createReminder.propose(
      { userMessage: "다음 주 월요일까지 생활기록부 점검 할 일 추가해 줘" },
      { title: "생활기록부 점검", date: "2099-01-05", time: "09:00" }
    );
    expect(out.summary).toMatch(/리마인더를 추가합니다\./);
    expect(out.summary).toMatch(/리마인더로 넣습니다/);
  });

  test("메모 칸에 제목을 그대로 되풀이했으면 카드에 메모를 적지 않는다", async () => {
    const card = (memo) => createReminder.propose({ userMessage: "내일 9시에 시약 점검 알려 줘" }, { title: "시약 점검", date: "2099-01-05", time: "09:00", memo });
    const labels = async (memo) => (await card(memo)).card.fields.map(({ label }) => label);
    expect(await labels(" 시약 점검 ")).not.toContain("메모");
    expect((await card("시약 점검")).summary).not.toMatch(/메모:/);
    expect(await labels("2층 과학실")).toContain("메모");
  });
});
