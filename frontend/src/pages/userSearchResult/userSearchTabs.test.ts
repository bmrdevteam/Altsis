import i18n from "i18n";
import {
  USER_SEARCH_TAB,
  USER_SEARCH_TAB_KO_NAME,
  USER_SEARCH_TAB_LABEL_KEY,
  TUserSearchTab,
  userSearchTabOfHash,
} from "./userSearchTabs";

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

const tabs = Object.keys(USER_SEARCH_TAB) as TUserSearchTab[];

describe("사용자 조회 화면의 탭", () => {
  test("한국어 화면의 탭 이름은 전과 같은 글자", () => {
    expect(tabs.map((tab) => i18n.t(USER_SEARCH_TAB_LABEL_KEY[tab]))).toEqual([
      "일정",
      "시간표",
      "수강 현황",
      "개설 수업",
      "담당 수업",
    ]);
  });

  test("영어 화면은 영어 이름, Alter에 넘기는 이름은 그대로 한국어", async () => {
    await i18n.changeLanguage("en");
    expect(i18n.t(USER_SEARCH_TAB_LABEL_KEY.schedule)).toBe("Schedule");
    expect(i18n.t(USER_SEARCH_TAB_LABEL_KEY.timetable)).toBe("Timetable");
    expect(USER_SEARCH_TAB_KO_NAME.timetable).toBe("시간표");
    expect(USER_SEARCH_TAB_KO_NAME.mentoring).toBe("담당 수업");
  });

  test("새 키와 옛 한글 해시를 같은 탭으로 읽는다", () => {
    for (const tab of tabs) {
      expect(userSearchTabOfHash(`#${tab}`)).toBe(tab);
      expect(userSearchTabOfHash(`#${USER_SEARCH_TAB_KO_NAME[tab]}`)).toBe(tab);
      expect(userSearchTabOfHash(`#${encodeURIComponent(USER_SEARCH_TAB_KO_NAME[tab])}`)).toBe(tab);
    }
  });

  test("비었거나 모르는 해시는 일정 탭", () => {
    expect(userSearchTabOfHash("")).toBe("schedule");
    expect(userSearchTabOfHash("#없는 탭")).toBe("schedule");
  });
});
