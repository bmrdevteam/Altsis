/** 보드 목록의 시작 메뉴: 새로 만들기 · 템플릿 · 파일로 만들기 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import BoardStartMenu from "./BoardStartMenu";

const mockFromFile = jest.fn();
const mockRead = jest.fn();
jest.mock("hooks/useTemplateAPI", () => ({ __esModule: true, default: () => ({ CBoardFromFile: mockFromFile }) }));
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({}), ALERT_ERROR: jest.fn() }));
jest.mock("components/template/templateFiles", () => ({ readJsonFile: (file: File) => mockRead(file) }));
jest.mock("./BoardCreate", () => ({ __esModule: true, default: () => <p>새 보드 창</p> }));
jest.mock("components/template/page/TemplatePage", () => ({ __esModule: true, default: ({ tab, onApplied }: any) => <button onClick={() => onApplied({ kind: "board" })}>{`템플릿 창 ${tab}`}</button> }));

const open = (schoolId: string | undefined = "s1") => {
  const onCreated = jest.fn();
  const view = render(<BoardStartMenu schoolId={schoolId} seasonId="t1" className="x" onCreated={onCreated} />);
  fireEvent.click(screen.getByRole("button", { name: "보드 생성" }));
  return { onCreated, ...view };
};
const choose = (name: string) => fireEvent.click(screen.getByRole("menuitem", { name }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(window, "alert").mockImplementation(() => {});
});

test("메뉴는 새로 만들기, 템플릿, 파일로 만들기 차례다", () => {
  open();
  expect(screen.getAllByRole("menuitem").map((one) => one.textContent)).toEqual(["새로 만들기", "템플릿", "파일로 만들기 (JSON)"]);
  choose("새로 만들기");
  expect(screen.getByText("새 보드 창")).toBeInTheDocument();
});

test("「템플릿」은 보드가 먼저 보이는 템플릿 창을 열고, 보드가 생기면 목록을 다시 읽는다", async () => {
  const { onCreated } = open();
  choose("템플릿");
  fireEvent.click(await screen.findByRole("button", { name: "템플릿 창 board" }));
  expect(onCreated).toHaveBeenCalled();
});

test("파일은 이름을 정해 만든다. 읽지 못한 파일은 알린다", async () => {
  const { onCreated, container } = open();
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  mockRead.mockRejectedValueOnce(new Error("bad"));
  fireEvent.change(input, { target: { files: [new File(["x"], "a.json")] } });
  await waitFor(() => expect(window.alert).toHaveBeenCalledTimes(1));

  const file = { title: "동아리 보드" };
  mockRead.mockResolvedValueOnce(file);
  mockFromFile.mockResolvedValue({});
  fireEvent.change(input, { target: { files: [new File(["{}"], "b.json")] } });
  const name = await screen.findByLabelText("보드 이름");
  expect(name).toHaveValue("동아리 보드");
  fireEvent.change(name, { target: { value: "목공 동아리" } });
  fireEvent.submit(name);
  await waitFor(() => expect(onCreated).toHaveBeenCalled());
  expect(mockFromFile).toHaveBeenCalledWith({ data: { school: "s1", file, name: "목공 동아리", season: "t1" } });
  expect(screen.queryByLabelText("보드 이름")).toBeNull();
});
