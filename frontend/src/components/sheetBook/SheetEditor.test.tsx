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
