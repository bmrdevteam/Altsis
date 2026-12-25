import { readIssueSettings } from "types/docIssues";
import { docTabsFor } from "./docTabs";

describe("docTabsFor", () => {
  test("교직원은 늘 실시간·발급본을 본다", () => {
    expect(docTabsFor(true, readIssueSettings(undefined))).toEqual(["live", "issued"]);
    expect(docTabsFor(true, readIssueSettings({ view: "issued" }))).toEqual(["live", "issued"]);
  });

  test("교직원: 신청을 받는 양식이거나 할 결재가 있으면 결재가 붙는다", () => {
    expect(docTabsFor(true, readIssueSettings({ request: true }))).toEqual(["live", "issued", "appr"]);
    expect(docTabsFor(true, readIssueSettings(undefined), true)).toEqual(["live", "issued", "appr"]);
  });

  test("학생: 설정 없는 양식은 지금처럼 실시간만", () => {
    expect(docTabsFor(false, readIssueSettings(undefined))).toEqual(["live"]);
  });

  test("학생: 발급본만이면 실시간이 없다", () => {
    expect(docTabsFor(false, readIssueSettings({ view: "issued" }))).toEqual(["issued"]);
  });

  test("학생: 실시간 양식이라도 신청을 받으면 발급본을 본다", () => {
    expect(docTabsFor(false, readIssueSettings({ view: "live", request: true }))).toEqual(["live", "issued"]);
    expect(docTabsFor(false, readIssueSettings({ view: "both" }))).toEqual(["live", "issued"]);
  });

  test("학생에게는 결재가 없다", () => {
    expect(docTabsFor(false, readIssueSettings({ request: true }), true)).not.toContain("appr");
  });
});

describe("readIssueSettings: 인쇄", () => {
  test("적힌 적 없으면 허용, 끈 양식만 막는다", () => {
    expect(readIssueSettings(undefined).print).toBe(true);
    expect(readIssueSettings({ print: false }).print).toBe(false);
  });
});
