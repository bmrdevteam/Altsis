import i18n from "i18n";
import { shownEventDescription } from "./syncedDescription";

describe("수업에서 온 일정의 설명", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  test("한국어 화면은 저장된 글 그대로", () => {
    expect(shownEventDescription({ description: "강의실: 2-1", location: "2-1" })).toBe("강의실: 2-1");
    expect(i18n.t("common:cal.pop.roomLine", { room: "2-1" })).toBe("강의실: 2-1");
    expect(shownEventDescription({})).toBeUndefined();
  });

  test("영어 화면은 정확히 그 꼴일 때만 사전의 글로", async () => {
    await i18n.changeLanguage("en");
    expect(shownEventDescription({ description: "강의실: 2-1", location: "2-1" })).toBe("Classroom: 2-1");
    expect(shownEventDescription({ description: "강의실: 2-1" })).toBe("강의실: 2-1");
    expect(shownEventDescription({ description: "강의실: 2-1에서 만나요", location: "2-1" })).toBe("강의실: 2-1에서 만나요");
    expect(shownEventDescription({ description: "준비물 챙기기", location: "2-1" })).toBe("준비물 챙기기");
  });
});
