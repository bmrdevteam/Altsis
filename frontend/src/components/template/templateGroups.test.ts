/**
 * 템플릿 고르기 창의 묶음(#2813): 묶음 나누기, 많이 쓴 순, 이름으로 찾기, 사용 횟수 글.
 */
import i18n from "i18n";
import { TTemplate } from "types/template";
import {
  groupLabel,
  groupOf,
  groupTemplates,
  searchTemplates,
  useCountLabel,
} from "./templateGroups";

const one = (title: string, extra: Partial<TTemplate> = {}): TTemplate => ({
  _id: title,
  kind: "boardActivity",
  title,
  scope: "global",
  version: 1,
  academyId: "root",
  ...extra,
});

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("묶음 나누기", () => {
  it("보드 활동은 분류로, 관리자 양식과 꾸러미는 종류로 묶는다", () => {
    expect(groupOf(one("조퇴 신청", { category: "request" }))).toBe("request");
    expect(groupOf(one("시간표", { kind: "timetable" }))).toBe("timetable");
    // 분류는 보드 활동만 갖는다: 다른 종류에 적혀 있어도 종류가 묶음이다
    expect(groupOf(one("꾸러미", { kind: "pack", category: "lesson" }))).toBe(
      "pack",
    );
  });

  it("분류가 없거나 모르는 값인 옛 템플릿은 기타다", () => {
    expect(groupOf(one("옛 템플릿"))).toBe("etc");
    expect(groupOf(one("모르는 분류", { category: "행정" as any }))).toBe(
      "etc",
    );
    expect(groupLabel("etc")).toBe("기타");
  });

  it("묶음은 정해진 순서로, 빈 묶음 없이, 묶음 안은 많이 쓴 순으로 놓는다(같으면 받은 순서)", () => {
    const sections = groupTemplates([
      one("옛 템플릿"),
      one("토론 활동지", { category: "lesson", useCount: 1 }),
      one("기안", { category: "request" }),
      one("휴가 신청", { category: "request", useCount: 4 }),
      one("조퇴 신청", { category: "request" }),
      one("출장 신청", { category: "request", useCount: 4 }),
      one("꾸러미", { kind: "pack" }),
    ]);
    expect(
      sections.map((section) => [
        groupLabel(section.group),
        section.items.map((item) => item.title),
      ]),
    ).toEqual([
      ["신청·결재", ["휴가 신청", "출장 신청", "기안", "조퇴 신청"]],
      ["수업 활동", ["토론 활동지"]],
      ["기타", ["옛 템플릿"]],
      ["양식 세트", ["꾸러미"]],
    ]);
  });

  it("앞에 놓을 묶음을 주면 그 묶음이 맨 앞에 온다", () => {
    const sections = groupTemplates(
      [
        one("시간표", { kind: "timetable" }),
        one("생활기록부", { kind: "print" }),
        one("꾸러미", { kind: "pack" }),
      ],
      "print",
    );
    expect(sections.map((section) => section.group)).toEqual([
      "print",
      "timetable",
      "pack",
    ]);
  });
});

describe("이름으로 찾기", () => {
  const all = [
    one("Room request", { useCount: 1 }),
    one("강의실 신청", { category: "survey", useCount: 3 }),
    one("조퇴 신청", { category: "request" }),
  ];

  it("묶음을 가리지 않고 이름에 든 글로 찾는다(대소문자 무시). 많이 쓴 순이다", () => {
    expect(searchTemplates(all, " 신청 ").map((item) => item.title)).toEqual([
      "강의실 신청",
      "조퇴 신청",
    ]);
    expect(searchTemplates(all, "ROOM").map((item) => item.title)).toEqual([
      "Room request",
    ]);
    expect(searchTemplates(all, "없는 이름")).toEqual([]);
  });
});

describe("사용 횟수", () => {
  it("0이거나 칸이 없으면(옛 템플릿) 숫자를 보이지 않는다", () => {
    expect(useCountLabel({})).toBe("");
    expect(useCountLabel({ useCount: 0 })).toBe("");
    expect(useCountLabel({ useCount: 12 })).toBe("12회 사용");
  });

  it("영어는 한 번일 때 단수로 적는다", async () => {
    await i18n.changeLanguage("en");
    expect(useCountLabel({ useCount: 1 })).toBe("Used 1 time");
    expect(useCountLabel({ useCount: 2 })).toBe("Used 2 times");
    expect(groupLabel("request")).toBe("Requests & approvals");
  });
});
