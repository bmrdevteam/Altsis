import { jest } from "@jest/globals";

import { preloadTurn } from "../preload.js";

const mockStarted = [];
const mockGates = {};
const mockDeferred = (name, value) => () => {
  mockStarted.push(name);
  return new Promise((resolve) => {
    mockGates[name] = () => resolve(value);
  });
};

jest.mock("../../tools/lib/memoryNote.js", () => ({
  loadMemoryNote: (...args) => mockDeferred("memory", "기억")(...args),
  loadSchoolNote: (...args) => mockDeferred("school", "")(...args),
  joinSchoolNote: (memory, school) => (school ? `${memory}|${school}` : memory),
  // 개수를 못 읽으면(null) 예전 칸을 쓴다. 두 저장소 칸은 memoryStores.test.js가 본다.
  loadMemoryCounts: async () => null,
}));
jest.mock("../../tools/lib/dateEvents.js", () => ({ loadDateEventsNote: (...args) => mockDeferred("dates", "행사")(...args) }));
jest.mock("../../tools/lib/pastedSender.js", () => ({
  loadPastedSenderNote: (...args) => mockDeferred("sender", { note: "보낸 사람", step: "보낸 학생의 평가를 보고 있습니다..." })(...args),
}));
jest.mock("../../tools/lib/courseProgress.js", () => ({
  loadCourseProgressNote: (...args) => mockDeferred("progress", { note: "진도", step: "수업 진도를 보고 있습니다...", records: [1] })(...args),
}));

describe("미리 읽기(#875)", () => {
  beforeEach(() => {
    mockStarted.length = 0;
  });

  test("네 가지를 하나가 끝나기 전에 모두 시작하고, 진행 문구는 예전 순서로 돌려준다", async () => {
    const pending = preloadTurn({ ctx: {}, input: { message: "내일 수업 이어서", images: Promise.resolve([{ id: 1 }]) } });
    await new Promise((resolve) => setImmediate(resolve));
    expect(mockStarted.sort()).toEqual(["dates", "memory", "progress", "school", "sender"]);
    for (const name of ["progress", "sender", "dates", "memory", "school"]) mockGates[name]();
    const out = await pending;
    expect(out).toMatchObject({ memory: "기억", dateEventsNote: "행사", sender: { note: "보낸 사람" }, progress: { note: "진도" } });
    expect(out.turnImages).toEqual([{ id: 1 }]);
    expect(out.steps).toEqual(["보낸 학생의 평가를 보고 있습니다...", "수업 진도를 보고 있습니다...", "첨부 사진 1장을 보고 있습니다..."]);
  });

  test("호출자가 넘긴 값은 다시 읽지 않고, 학생은 진도를 읽지 않으며, 사진 읽기가 실패하면 사진 없이 간다", async () => {
    const out = await preloadTurn({
      ctx: {},
      student: true,
      input: { message: "안녕", memory: "", dateEventsNote: "", senderNote: "", images: Promise.reject(new Error("x")) },
    });
    expect(mockStarted).toEqual([]);
    expect(out).toMatchObject({ memory: "", dateEventsNote: "", sender: { note: "" }, progress: { note: "" }, turnImages: [], steps: [] });
  });
});
