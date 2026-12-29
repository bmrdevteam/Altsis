import { createAgentTools } from "../../tools/registry.js";
import { routeTurn, workDepsOf } from "../../routing/routeTurn.js";

test("표만 부탁한 턴에는 알림·일정 만들기 도구를 싣지 않는다", () => {
  const names = (deps) => createAgentTools(deps).map((tool) => tool.name);
  const makes = ["create_reminder", "create_calendar_event"];
  expect(names({})).toEqual(expect.arrayContaining(makes));
  expect(names({ tableOnly: true }).filter((name) => makes.includes(name))).toEqual([]);
  const said = (message) => workDepsOf(routeTurn({ message })).tableOnly;
  expect(said("교사용 준비 일정표도 만들어 줘")).toBe(true);
  expect(said("내일 3시에 회의 일정 넣어 줘")).toBeUndefined();
});
