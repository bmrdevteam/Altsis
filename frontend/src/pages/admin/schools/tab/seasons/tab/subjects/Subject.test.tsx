import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import Subjects from "./Subject";

const mockSeason = jest.fn();
const mockSaveSubjects = jest.fn();
const mockItems = jest.fn();
const mockSaveItems = jest.fn();
let mockNarrow = false;
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
  default: () => ({ SeasonAPI: { RSeason: mockSeason, USeasonSubjects: mockSaveSubjects } }),
}));
jest.mock("hooks/useSubjectItemsAPI", () => ({ __esModule: true, default: () => ({ RSubjectItems: mockItems, USubjectItems: mockSaveItems }) }));
jest.mock("hooks/useNarrow", () => ({ __esModule: true, default: () => mockNarrow }));

const label = ["교과", "과목"];
const data = [["수학", "미적분"], ["사회", "세계사"]];
const items = { labels: ["영어"], names: [{ column: "과목", name: "미적분", values: [{ label: "영어", value: "Calculus" }] }] };

beforeEach(() => {
  mockNarrow = false;
  mockSeason.mockReset().mockResolvedValue({ season: { school: "school1", subjects: { label, data } } });
  mockItems.mockReset().mockResolvedValue(items);
  mockSaveSubjects.mockReset().mockImplementation(async ({ data: subjects }) => ({ season: { subjects } }));
  mockSaveItems.mockReset().mockImplementation(async (_school, patch) => ({ ...items, ...patch }));
  jest.spyOn(window, "confirm").mockReturnValue(true);
});

const rowOf = (text: string) => screen.getByText(text).closest("tr") as HTMLElement;

test("항목을 더하면 표에 칸이 생긴다", async () => {
  render(<Subjects _id="s1" />);
  await screen.findByText("Calculus");
  fireEvent.click(screen.getByRole("button", { name: "항목" }));
  fireEvent.change(screen.getByLabelText("항목 이름"), { target: { value: " 몽골어 " } });
  fireEvent.click(screen.getByRole("button", { name: "저장" }));
  expect(await screen.findByRole("columnheader", { name: "몽골어" })).toBeInTheDocument();
  expect(mockSaveItems).toHaveBeenCalledWith("school1", { labels: ["영어", "몽골어"] });
  expect(mockSaveSubjects).not.toHaveBeenCalled();
});

test("줄을 고치면 교과목은 학기에, 항목 값은 학교에 저장한다", async () => {
  render(<Subjects _id="s1" />);
  await screen.findByText("세계사");
  fireEvent.click(within(rowOf("세계사")).getByRole("button", { name: "수정" }));
  fireEvent.change(screen.getByLabelText("과목"), { target: { value: "세계사 탐구" } });
  fireEvent.change(screen.getByLabelText("영어"), { target: { value: "World History" } });
  fireEvent.click(screen.getByRole("button", { name: "저장" }));
  await waitFor(() => expect(mockSaveSubjects).toHaveBeenCalledWith({ params: { _id: "s1" }, data: { label, data: [data[0], ["사회", "세계사 탐구"]] } }));
  expect(mockSaveItems).toHaveBeenCalledWith("school1", { names: [{ column: "과목", name: "세계사 탐구", values: [{ label: "영어", value: "World History" }] }] });
});

test("교과 이름의 항목은 이름을 두고 값만 고친다", async () => {
  render(<Subjects _id="s1" />);
  await screen.findByText("Calculus");
  fireEvent.click(screen.getByRole("button", { name: "교과" }));
  fireEvent.click(within(rowOf("수학")).getByRole("button", { name: "수정" }));
  expect(screen.queryByLabelText("교과")).toBeNull();
  fireEvent.change(screen.getByLabelText("영어"), { target: { value: "Mathematics" } });
  fireEvent.click(screen.getByRole("button", { name: "저장" }));
  await waitFor(() => expect(mockSaveItems).toHaveBeenCalledWith("school1", { names: [{ column: "교과", name: "수학", values: [{ label: "영어", value: "Mathematics" }] }] }));
  expect(mockSaveSubjects).not.toHaveBeenCalled();
});

test("Esc는 고치기만 그만두고 창에는 닿지 않는다", async () => {
  render(<Subjects _id="s1" />);
  await screen.findByText("세계사");
  fireEvent.click(within(rowOf("세계사")).getByRole("button", { name: "수정" }));
  expect(fireEvent.keyDown(screen.getByLabelText("과목"), { key: "Escape" })).toBe(false);
  expect(screen.queryByLabelText("과목")).toBeNull();
});

test("휴대폰에서는 줄을 눌러 창에서 고친다", async () => {
  mockNarrow = true;
  render(<Subjects _id="s1" />);
  fireEvent.click(await screen.findByRole("button", { name: /미적분/ }));
  expect(screen.getByLabelText("영어")).toHaveValue("Calculus");
  expect(screen.getByLabelText("과목")).toHaveValue("미적분");
});

test("머리글이 없는 학기는 머리글부터 정한다", async () => {
  mockSeason.mockResolvedValue({ season: { school: "school1", subjects: { label: [], data: [] } } });
  render(<Subjects _id="s1" />);
  fireEvent.change(await screen.findByLabelText("머리글"), { target: { value: "교과/과목" } });
  fireEvent.click(screen.getByRole("button", { name: "저장" }));
  await waitFor(() => expect(mockSaveSubjects).toHaveBeenCalledWith({ params: { _id: "s1" }, data: { label, data: [] } }));
});
