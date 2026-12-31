/** 문서함이 Alter에 넘기는 것: 막은 항목은 빼고, 실은 기록 항목의 이름을 서버가 다시 보게 함께 보낸다. */
import { render } from "@testing-library/react";
import useRegisterAlterDocsReview from "./useRegisterAlterDocsReview";

const mockRegister = jest.fn();
jest.mock("contexts/alterContext", () => ({ useAlter: () => ({ registerPageContext: mockRegister }) }));

const cell = (location: string) => ({ type: "data", dataText: [{ tag: "DATA", location }] });
const form = { data: [{ type: "table", data: { table: [[cell("s//archive//인적사항//성명"), cell("s//archive//건강//병력")]] } }] };
const Page = ({ dbData }: { dbData?: object }) => {
  useRegisterAlterDocsReview({ formTitle: "생활기록부", keptLabels: ["건강"], getFormData: () => form, getDbData: () => dbData });
  return null;
};
const pageOf = (dbData?: object) => {
  mockRegister.mockClear();
  render(<Page dbData={dbData} />);
  return mockRegister.mock.calls[0][0];
};

test("대화와 점검 모두 막은 항목을 빼고 실은 항목 이름을 보낸다", () => {
  const page = pageOf({ s: { archive: { 인적사항: { 성명: "김하늘" }, 건강: { 병력: "천식" } } } });
  for (const sent of [page.getChatSnapshot(), page.getReviewDocument()]) {
    expect(JSON.stringify(sent)).toContain("김하늘");
    expect(JSON.stringify(sent)).not.toContain("천식");
    expect(sent.archiveLabels).toEqual(["인적사항"]);
  }
});

test("학생을 고르기 전에는 실은 항목이 없다고 보낸다", () => {
  expect(pageOf().getChatSnapshot().archiveLabels).toEqual([]);
});
