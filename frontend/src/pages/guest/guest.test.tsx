/** 계정 없이 내기와 접수증: 빠진 답과 동의를 먼저 묻고, 내면 접수증으로 가고, 접수증에서 고치고 거둔다. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import GuestForm from "./GuestForm";
import GuestReceipt from "./GuestReceipt";

jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn(), default: () => ({}) }));
jest.mock("components/markdown", () => ({ MarkdownWysiwygView: ({ content }: { content: string }) => <div>{content}</div> }));
const mockOutput = jest.fn();
jest.mock("pages/boards/altBoard/output/ActivityOutputView", () => ({ __esModule: true, default: (props: object) => (mockOutput(props), (<div data-output-paper>종이</div>)) }));
const mockApi: Record<string, jest.Mock> = { RGuestForm: jest.fn(), CGuestRow: jest.fn(), RGuestReceipt: jest.fn(), UGuestReceipt: jest.fn(), DGuestReceipt: jest.fn() };
jest.mock("hooks/useGuestAPI", () => ({ GuestAPI: new Proxy({}, { get: (_target, name: string) => (...args: unknown[]) => mockApi[name](...args) }) }));

const school = { name: "별무리학교", logo: null };
const fields = [
  { _id: "n", label: "이름", type: "text", required: true },
  { _id: "d", label: "오실 날", type: "radio", required: true, options: ["16일", "23일"] },
];
const seats = { d: { "16일": 0, "23일": 3 } };
const form = { school, title: "입학 설명회 신청", description: "", state: "open", fields, seats, notice: { purpose: "좌석 준비", items: ["이름", "오실 날"], keepMonths: 6, eraseOn: "2027-07-20" } };
const receipt = { school, title: "입학 설명회 신청", description: "", no: 38, submittedAt: "2027-01-01T03:00:00Z", eraseOn: "2027-07-20", fields: [...fields, { _id: "r", label: "자리 안내", type: "text", permission: "owner" }], data: { n: "정다은", d: "16일", r: null }, output: null, edit: null as object | null };

const open = async (path: string) => {
  await act(async () => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="apply/:academyId/:secret" element={<GuestForm />} />
          <Route path="apply/receipt/:academyId/:secret" element={<GuestReceipt />} />
        </Routes>
      </MemoryRouter>,
    );
  });
};
const press = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

beforeEach(() => {
  jest.clearAllMocks();
  window.alert = jest.fn();
  Element.prototype.scrollIntoView = jest.fn();
  mockApi.RGuestForm.mockResolvedValue(form);
  mockApi.RGuestReceipt.mockResolvedValue(receipt);
});

test("답과 동의가 모두 있어야 내고, 내면 접수증이 열린다", async () => {
  mockApi.CGuestRow.mockResolvedValue({ receipt: "a/key" });
  await open("/apply/a/link");
  expect(screen.getByText("좌석 준비")).toBeInTheDocument();
  expect(screen.getByText("2027년 7월 20일까지 보관한 뒤 지웁니다.")).toBeInTheDocument();
  await press("제출");
  expect(window.alert).toHaveBeenLastCalledWith("「이름」에 답해 주세요.");
  fireEvent.change(screen.getByLabelText(/이름/), { target: { value: "정다은" } });
  fireEvent.click(screen.getByRole("radio", { name: /23일/ }));
  await press("제출");
  expect(window.alert).toHaveBeenLastCalledWith("개인정보 수집과 이용에 동의해 주세요.");
  expect(mockApi.CGuestRow).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox", { name: "동의합니다." }));
  await press("제출");
  expect(mockApi.CGuestRow).toHaveBeenCalledWith("a", "link", { n: "정다은", d: "23일" }, true);
  expect(mockApi.RGuestReceipt).toHaveBeenCalledWith("a", "key");
  expect(screen.getByText(/접수번호 38/)).toBeInTheDocument();
});

test("자리가 찬 보기는 고를 수 없다", async () => {
  await open("/apply/a/link");
  expect(screen.getByRole("radio", { name: /16일/ })).toBeDisabled();
  expect(screen.getByText("3자리")).toBeInTheDocument();
});

test("받지 않는 때와 열 수 없는 주소는 문항 없이 알린다", async () => {
  mockApi.RGuestForm.mockResolvedValue({ school, title: "입학 설명회 신청", description: "", state: "closed" });
  await open("/apply/a/link");
  expect(screen.getByText("마감했습니다.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "제출" })).toBeNull();
});

test("출력 양식이 없으면 접수증을 만들어 보이고, 빈 교사 칸은 넣지 않는다", async () => {
  await open("/apply/receipt/a/key");
  const { output, school: name } = mockOutput.mock.calls[0][0];
  expect(name).toBe("별무리학교");
  expect(output.content).toContain("접수증");
  expect(output.content).toContain("38");
  expect(output.content).not.toContain("자리 안내");
  expect(screen.queryByRole("button", { name: "고치기" })).toBeNull();
});

test("고칠 때 처음 고른 보기는 자리가 없어도 그대로 둘 수 있다", async () => {
  mockApi.RGuestReceipt.mockResolvedValue({ ...receipt, edit: { fields, seats } });
  mockApi.UGuestReceipt.mockResolvedValue({});
  await open("/apply/receipt/a/key");
  await press("고치기");
  expect(screen.getByRole("radio", { name: /16일/ })).toBeEnabled();
  fireEvent.change(screen.getByLabelText(/이름/), { target: { value: "정다온" } });
  await press("저장");
  expect(mockApi.UGuestReceipt).toHaveBeenCalledWith("a", "key", expect.objectContaining({ n: "정다온", d: "16일" }));
});

test("취소는 되묻고, 지운 뒤에는 접수증을 보이지 않는다", async () => {
  mockApi.DGuestReceipt.mockResolvedValue({});
  window.confirm = jest.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
  await open("/apply/receipt/a/key");
  await press("제출 취소");
  expect(mockApi.DGuestReceipt).not.toHaveBeenCalled();
  await press("제출 취소");
  expect(mockApi.DGuestReceipt).toHaveBeenCalledWith("a", "key");
  expect(screen.getByText("제출을 취소하고 내용을 지웠습니다.")).toBeInTheDocument();
});

test("활동이 닫힌 접수증은 답 없이 알리고, 취소할 수 있다", async () => {
  mockApi.RGuestReceipt.mockResolvedValue({ closed: true, no: 38, eraseOn: "2027-07-20" });
  mockApi.DGuestReceipt.mockResolvedValue({});
  window.confirm = jest.fn().mockReturnValue(true);
  await open("/apply/receipt/a/key");
  expect(screen.getByRole("status")).toHaveTextContent("접수번호 38의 응답은");
  expect(screen.queryByRole("button", { name: "접수증 링크 복사" })).toBeNull();
  await press("제출 취소");
  expect(mockApi.DGuestReceipt).toHaveBeenCalledWith("a", "key");
  expect(screen.getByText("제출을 취소하고 내용을 지웠습니다.")).toBeInTheDocument();
});
