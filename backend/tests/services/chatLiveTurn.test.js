/** 챗봇 턴: 답을 쓰는 대로 보내고, 추천 줄은 비치지 않으며, 끝난 답과 앞부분이 같다. 모델을 부르는 길은 진짜이고 네트워크만 가짜다. */
const mockAcademy = {};
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));
jest.mock("../../src/services/aiEntry.js", () => ({
  ...jest.requireActual("../../src/services/aiEntry.js"),
  assertSeasonAiAccess: async () => ({ academy: mockAcademy, season: null, school: null, registration: null }),
}));

import { runAlterSkill } from "../../src/services/aiSkills.js";
import { academy } from "../fixtures/approvalForm.js";
import { answerWith, restoreNetwork } from "../helpers/fakeNetwork.js";

Object.assign(mockAcademy, academy());
afterEach(restoreNetwork);

const run = (onEvent) => runAlterSkill({ academyId: "test", user: { _id: "u1", auth: "member" }, skill: "chat", seasonId: "s1", message: "첫 수업에서 할 활동 추천해 줘", history: [], context: {}, onEvent });

test("쓰는 대로 보낸 글이 끝난 답의 앞부분이다", async () => {
  answerWith(() => "준비물 없는 활동으로 골랐어요. 줄 세우기부터 해 보세요.\n<next>둘째 시간 활동도 추천해 줘</next>");
  const events = [];
  const result = await run((event, data) => events.push([event, data]));
  const live = events.filter(([event]) => event === "delta").map(([, data]) => data.text).join("");
  expect(live).toContain("줄 세우기부터");
  expect(live).not.toContain("next");
  expect(result.text.startsWith(live)).toBe(true);
  expect(events.filter(([event]) => event === "step").every(([, data]) => data.transient)).toBe(true);
});

test("받을 화면이 없는 턴도 같은 답을 돌려준다", async () => {
  answerWith(() => "안녕하세요.");
  expect((await run()).text).toBe("안녕하세요.");
});
