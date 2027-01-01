/** 이어 쓰기: 낸 응답의 단추와, 쓰는 화면의 앞 응답 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import CarryCard from "./CarryCard";
import NextCard from "./NextCard";
import { FROM_KEY, splitCarried } from "./useCarry";

const mockNext = jest.fn();
jest.mock("hooks/useActivityLinkAPI", () => () => ({ RActivityNext: mockNext }));
const settle = () => act(async () => undefined);
const onOpen = jest.fn();
beforeEach(() => jest.clearAllMocks());

const next = { form: "정산", title: "지출 정산", label: "정산 쓰기", ready: true, made: null as string | null, madeIsDraft: false };
const card = async (answer: typeof next | null) => {
  mockNext.mockResolvedValue({ next: answer });
  render(<NextCard rowId="품의1" afterApproval onOpen={onOpen} />);
  await settle();
};

test("결재가 끝난 응답에서 이어 쓴다", async () => {
  await card(next);
  expect(screen.getByText("결재 완료")).toBeInTheDocument();
  fireEvent.click(screen.getByText("정산 쓰기"));
  expect(onOpen).toHaveBeenCalledWith("정산", { mode: "respond", from: "품의1" });
});

test("이미 이어 쓴 응답이 있으면 그 응답을 연다. 쓰던 것이면 이어서 쓴다", async () => {
  await card({ ...next, made: "정산1" });
  fireEvent.click(screen.getByText("「지출 정산」 보기"));
  expect(onOpen).toHaveBeenCalledWith("정산", { mode: "responses", row: "정산1" });
  await card({ ...next, made: "정산2", madeIsDraft: true });
  fireEvent.click(screen.getByText("정산 쓰기"));
  expect(onOpen).toHaveBeenLastCalledWith("정산", { mode: "drafts", row: "정산2" });
});

test("결재 전이거나 다음 활동이 없으면 아무것도 보이지 않는다", async () => {
  await card({ ...next, ready: false });
  await card(null);
  expect(screen.queryByText("결재 완료")).toBeNull();
});

test("쓰는 화면은 이어 쓴 앞 응답을 보이고 다른 응답으로 바꾼다", () => {
  const items = ["실험 재료", "축제 물품"].map((title, at) => ({ row: `r${at}`, form: "품의", formTitle: "지출 품의", title, at: "2027-01-01T00:00:00Z", made: at === 1, data: {} }));
  const onPick = jest.fn();
  render(<CarryCard sources={["지출 품의"]} items={items} from={items[0]} editable onPick={onPick} onOpen={onOpen} />);
  fireEvent.click(screen.getByText("열기"));
  expect(onOpen).toHaveBeenCalledWith("품의", { mode: "responses", row: "r0" });
  fireEvent.click(screen.getByText("바꾸기"));
  expect(screen.getByText(/이미 이어 씀/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("축제 물품"));
  expect(onPick).toHaveBeenCalledWith(items[1]);
});

test("이어 쓰는 활동이 아니면 카드가 없고, 저장할 때 번호만 보낸다", () => {
  const { container } = render(<CarryCard sources={[]} items={[]} editable onPick={jest.fn()} onOpen={onOpen} />);
  expect(container).toBeEmptyDOMElement();
  expect(splitCarried({ a: "1", [FROM_KEY]: { row: "r0" } })).toEqual({ data: { a: "1" }, from: "r0" });
  expect(splitCarried({ a: "1" })).toEqual({ data: { a: "1" } });
});
