import { flattenObject } from "functions/functions";
import { readIssueSettings } from "types/docIssues";
import { sourceFormOf } from "./sourceForm";

const form = {
  _id: "f1",
  title: "통지표",
  permissionView: { teacher: true, student: false, exceptions: [] },
  issue: {
    view: "both",
    request: true,
    direct: true,
    approvalLine: {
      steps: [{ order: 0, label: "담임", mode: "pick" }],
      circulation: { mode: "off", users: [] },
    },
  },
};
// 표가 줄 단추에 넘기는 모양(components/tableV2/Table.tsx flattenTableRow)
const row = {
  ...flattenObject(form as any),
  _id: form._id,
  tableRowIndex: 1,
} as { _id: string };

describe("표의 줄에서 원래 양식 찾기", () => {
  test("펼친 줄에는 발급 설정 객체가 없어 기본값으로 읽힌다(고치려는 문제)", () => {
    expect((row as any).issue).toBeUndefined();
    expect(readIssueSettings((row as any).issue)).toMatchObject({
      view: "live",
      request: false,
      direct: false,
    });
  });

  test("원래 양식을 찾으면 저장된 설정이 그대로 읽힌다", () => {
    const source = sourceFormOf([{ _id: "f0" }, form], row);
    expect(source).toBe(form);
    expect(readIssueSettings(source?.issue)).toMatchObject({
      view: "both",
      request: true,
      direct: true,
    });
    expect(readIssueSettings(source?.issue).approvalLine.steps).toHaveLength(1);
    expect(source?.permissionView.teacher).toBe(true);
  });

  test("목록에 없거나 줄이 없으면 찾지 못한다(펼친 줄로 대신하지 않는다)", () => {
    expect(sourceFormOf([form], { _id: "nope" })).toBeUndefined();
    expect(sourceFormOf([form], null)).toBeUndefined();
    expect(sourceFormOf([form], {})).toBeUndefined();
  });
});
