import { readIssueSettings } from "types/docIssues";
import { docTabsFor } from "./docTabs";

describe("docTabsFor", () => {
  test("교직원은 늘 발급본·실시간·결재", () => {
    expect(docTabsFor(true, readIssueSettings(undefined))).toEqual(["issued", "live", "appr"]);
  });

  test("학생: 설정 없는 양식은 지금처럼 실시간만", () => {
    expect(docTabsFor(false, readIssueSettings(undefined))).toEqual(["live"]);
  });

  test("학생: 발급본만이면 실시간이 없다", () => {
    expect(docTabsFor(false, readIssueSettings({ view: "issued" }))).toEqual(["issued"]);
  });

  test("학생: 실시간 양식이라도 신청을 받으면 발급본을 본다", () => {
    expect(docTabsFor(false, readIssueSettings({ view: "live", request: true }))).toEqual(["issued", "live"]);
    expect(docTabsFor(false, readIssueSettings({ view: "both" }))).toEqual(["issued", "live"]);
  });
});
