import { act, render } from "@testing-library/react";
import { bookOfTables } from "./book";
import SheetEditor from "./SheetEditor";

const mockMount = jest.fn();
jest.mock("./bookEngine", () => ({ mountBook: (options: object) => mockMount(options) }));
jest.mock("./SheetRibbon", () => () => null);

const openedWith = async (focusOnOpen: boolean | undefined, coarse: boolean) => {
  window.matchMedia = ((query: string) => ({ matches: coarse && query === "(pointer: coarse)" })) as never;
  mockMount.mockReset().mockReturnValue({ tools: null, setDark: () => {}, view: () => null, peek: () => ({ book }), dispose: () => {} });
  const view = render(<SheetEditor book={book} focusOnOpen={focusOnOpen} />);
  await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
  view.unmount();
  return mockMount.mock.calls[0][0].focusOnOpen;
};
const book = bookOfTables([{ name: "점수", rows: [["가"]] }], "시트1");

test("화면을 혼자 쓰는 시트만, 화면 키보드가 없는 기기에서 초점을 받는다", async () => {
  expect(await openedWith(true, false)).toBe(true);
  expect(await openedWith(undefined, false)).toBe(false); // 문서 안에 끼운 시트
  expect(await openedWith(true, true)).toBe(false);
});

test("칸에 치다 Esc로 버리면 그만큼만 없던 일로 알린다", async () => {
  mockMount.mockReset().mockReturnValue({ tools: null, setDark: () => {}, view: () => null, peek: () => ({ book }), read: async () => book, dispose: () => {} });
  const onEdit = jest.fn();
  const onTakeBack = jest.fn();
  render(<SheetEditor book={book} onEdit={onEdit} onTakeBack={onTakeBack} />);
  await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
  const { onTyping, onTypingEnd, onEdit: changed } = mockMount.mock.calls[0][0];
  act(() => {
    onTyping();
    onTyping();
    onTypingEnd(false);
  });
  expect(onEdit).toHaveBeenCalledTimes(2);
  expect(onTakeBack).toHaveBeenLastCalledWith(2);
  act(() => {
    onTyping();
    onTypingEnd(true);
    changed();
    onTypingEnd(false); // 치지 않고 연 칸을 닫은 것
  });
  expect(onTakeBack).toHaveBeenCalledTimes(1);
});
