import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DriveAPI } from "hooks/useDriveAPI";
import AttachDialog, { TAttachWish } from "./AttachDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockReceived = jest.fn();
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentSchool: { _id: "s1" }, currentSeason: { _id: "t1" }, currentUser: { _id: "u1" } }) }));
jest.mock("hooks/useMaterialAPI", () => ({ __esModule: true, default: () => ({ RMaterials: mockReceived }) }));
jest.mock("hooks/useDriveAPI", () => ({
  DriveAPI: Object.fromEntries(["RSpaces", "RItems", "RSearch", "RContent", "RReceivedContent"].map((name) => [name, jest.fn()])),
}));
const api = DriveAPI as unknown as Record<string, jest.Mock>;

const ME = { id: "me", type: "user", name: "", canWrite: true, canManage: true };
const HERE = { id: "b1", type: "board", name: "동아리", canWrite: true, canManage: false };
const item = (id: string, name: string, over = {}) => ({ id, space: "me", parent: null, kind: "file", name, ext: name.split(".").pop(), fileType: "image", size: 10, ...over });
const inside = (items: object[]) => ({ space: ME, path: [], items, nextCursor: null });

const settle = (ms = 0) => act(async () => void (await new Promise((resolve) => setTimeout(resolve, ms))));
const click = async (name: string | RegExp, role = "button") => {
  await act(async () => void fireEvent.click(screen.getByRole(role, { name })));
  await settle();
};
const onFiles = jest.fn();
const onClose = jest.fn();
const open = async (wish: Partial<TAttachWish> = {}) => {
  render(<AttachDialog onFiles={onFiles} onClose={onClose} {...wish} />);
  await settle();
};

beforeEach(() => {
  jest.clearAllMocks();
  api.RSpaces.mockResolvedValue({ me: ME, boards: [HERE] });
  api.RItems.mockImplementation(async ({ parent }: { parent?: string }) =>
    parent ? inside([item("3", "바다.png")]) : inside([item("f", "사진", { kind: "folder" }), item("1", "예산.xlsx"), item("2", "산.jpg")]));
  api.RContent.mockImplementation(async (id: string) => new TextEncoder().encode(`내용 ${id}`).buffer);
  api.RReceivedContent.mockResolvedValue(new ArrayBuffer(4));
  mockReceived.mockResolvedValue({ items: [{ id: "m1", name: "가정통신문.pdf", fileType: "pdf", size: 4, person: "박지후", source: "board" }], nextBefore: null });
});
afterEach(cleanup);

it("폴더를 오가며 고른 것을 차례대로 읽어, 형식을 밝힌 파일로 넘긴다", async () => {
  await open();
  await click(/예산\.xlsx/, "checkbox");
  await click(/사진/);
  await click(/바다\.png/, "checkbox");
  await click("2개 첨부");
  expect(api.RContent.mock.calls.map(([id]) => id)).toEqual(["1", "3"]);
  const files: File[] = onFiles.mock.calls[0][0];
  expect(files.map(({ name, type }) => [name, type])).toEqual([
    ["예산.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    ["바다.png", "image/png"],
  ]);
  expect(onClose).toHaveBeenCalled();
});

it("받지 않는 형식과 20MB가 넘는 파일, 정한 수를 넘는 것은 고를 수 없다", async () => {
  api.RItems.mockResolvedValue(inside([item("1", "예산.xlsx"), item("2", "산.jpg"), item("3", "강.jpg"), item("4", "큰.jpg", { size: 21 * 1024 * 1024 })]));
  await open({ accepts: (name) => /\.(jpg|png)$/.test(name), max: 2 });
  const canPick = (name: RegExp) => !(screen.getByRole("checkbox", { name }) as HTMLInputElement).disabled;
  expect([canPick(/예산/), canPick(/산\.jpg/), canPick(/강/), canPick(/큰/)]).toEqual([false, true, true, false]);
  cleanup();
  await open({ max: 1 });
  await click(/예산/, "checkbox");
  await click(/산\.jpg/, "checkbox");
  await click("1개 첨부");
  expect(api.RContent.mock.calls).toEqual([["2"]]);
});

it("보드 화면에서 열면 그 보드의 자료를 먼저 보인다", async () => {
  await open({ boardId: "b1" });
  expect(screen.getByRole("button", { name: "동아리" }).getAttribute("aria-pressed")).toBe("true");
  expect(api.RItems).toHaveBeenCalledWith(expect.objectContaining({ space: "b1" }));
});

it("받은 파일에서도 고른다", async () => {
  await open({ boardId: "b1" });
  await click("받은 파일");
  await click(/가정통신문/, "checkbox");
  await click("1개 첨부");
  expect(api.RReceivedContent).toHaveBeenCalledWith("m1");
  expect(onFiles.mock.calls[0][0][0].type).toBe("application/pdf");
});

it("읽지 못하면 창에 까닭을 두고, 고른 것을 그대로 둔다", async () => {
  api.RContent.mockRejectedValue({ response: { data: { message: "DRIVE_NOT_FOUND" } } });
  await open();
  await click(/예산/, "checkbox");
  await click("1개 첨부");
  expect(screen.getByRole("alert").textContent).toBeTruthy();
  expect(onFiles).not.toHaveBeenCalled();
  expect((screen.getByRole("checkbox", { name: /예산/ }) as HTMLInputElement).checked).toBe(true);
});
