import { shownEventDescription } from "./syncedDescription";

describe("수업에서 온 일정의 설명", () => {
  test("강의실뿐인 설명은 강의실 칸과 겹치므로 그리지 않는다", () => {
    expect(shownEventDescription({ description: "강의실: 2-1", location: "2-1" })).toBeUndefined();
    expect(shownEventDescription({ description: "2-1", location: "2-1" })).toBeUndefined();
    expect(shownEventDescription({})).toBeUndefined();
  });

  test("다른 글이 있으면 그대로 보인다", () => {
    expect(shownEventDescription({ description: "강의실: 2-1" })).toBe("강의실: 2-1");
    expect(shownEventDescription({ description: "강의실: 2-1에서 만나요", location: "2-1" })).toBe("강의실: 2-1에서 만나요");
    expect(shownEventDescription({ description: "준비물 챙기기", location: "2-1" })).toBe("준비물 챙기기");
  });
});
