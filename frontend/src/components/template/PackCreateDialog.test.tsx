import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import PackCreateDialog from "./PackCreateDialog";

const mockAPI = { CPackTemplate: jest.fn() };
const mockAlertError = jest.fn();
jest.mock("hooks/useTemplateAPI", () => ({
  __esModule: true,
  default: () => mockAPI,
}));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: (err: unknown) => mockAlertError(err),
}));

const setup = (
  props: Partial<React.ComponentProps<typeof PackCreateDialog>> = {},
) => {
  const onSaved = jest.fn();
  const onClose = jest.fn();
  render(
    <PackCreateDialog
      schoolId="school-oid"
      recordForms={["학적 등록", "인적 사항"]}
      seasons={[
        { _id: "s2", year: "2031학년도", term: "2학기", evaluation: ["세특"] },
        {
          _id: "s1",
          year: "2031학년도",
          term: "1학기",
          evaluation: ["자기평가", "점수"],
        },
      ]}
      defaultSeasonId="s1"
      forms={[
        { _id: "f-print", title: "생활기록부", type: "print" },
        { _id: "f-time", title: "주 4일 시간표", type: "timetable" },
      ]}
      onSaved={onSaved}
      onClose={onClose}
      {...props}
    />,
  );
  return { onSaved, onClose };
};
const group = (name: string) => screen.getByRole("region", { name });
const check = (groupName: string, name: string) =>
  within(group(groupName)).getByRole("checkbox", { name: new RegExp(name) });
const saveButton = () => screen.getByRole("button", { name: "저장" });

beforeEach(() => {
  jest.clearAllMocks();
  mockAPI.CPackTemplate.mockResolvedValue({ template: { _id: "p1" } });
});

test("이름과 담을 것이 있어야 저장할 수 있다", () => {
  setup();
  expect(saveButton()).toBeDisabled();
  fireEvent.change(screen.getByLabelText("이름"), {
    target: { value: "우리 방식" },
  });
  expect(saveButton()).toBeDisabled();
  fireEvent.click(check("기록 양식", "인적 사항"));
  expect(saveButton()).toBeEnabled();
});

test("지금 학교의 설정이 갈래마다 나오고, 빈 갈래(강의계획서)는 나오지 않는다", () => {
  setup();
  expect(
    screen.getAllByRole("region").map((el) => el.getAttribute("aria-label")),
  ).toEqual(["기록 양식", "평가 항목", "시간표", "출력"]);
  // 처음 고른 학기(1학기)의 평가 항목이 나온다
  expect(within(group("평가 항목")).getByText("자기평가")).toBeInTheDocument();
  expect(within(group("평가 항목")).queryByText("세특")).toBeNull();
});

test("고른 것만 보내고, 평가 항목을 담으면 그 학기를 함께 보낸다", async () => {
  const { onSaved } = setup();
  fireEvent.change(screen.getByLabelText("이름"), {
    target: { value: " 우리 방식 " },
  });
  fireEvent.click(screen.getByRole("radio", { name: "우리 학교" }));
  // 갈래의 맨 윗 칸은 그 갈래를 모두 고른다
  fireEvent.click(check("기록 양식", "기록 양식"));
  fireEvent.click(check("평가 항목", "점수"));
  fireEvent.click(check("시간표", "주 4일 시간표"));
  fireEvent.click(check("출력", "생활기록부"));
  fireEvent.click(saveButton());
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ _id: "p1" }));
  expect(mockAPI.CPackTemplate).toHaveBeenCalledWith({
    data: {
      title: "우리 방식",
      scope: "school",
      school: "school-oid",
      season: "s1",
      formArchive: ["학적 등록", "인적 사항"],
      formEvaluation: ["점수"],
      forms: ["f-time", "f-print"],
    },
  });
});

test("학기를 바꾸면 고른 평가 항목을 비우고, 평가 항목이 없으면 학기를 보내지 않는다", async () => {
  setup();
  fireEvent.change(screen.getByLabelText("이름"), {
    target: { value: "우리 방식" },
  });
  fireEvent.click(check("평가 항목", "자기평가"));
  fireEvent.change(screen.getByLabelText("학기"), { target: { value: "s2" } });
  expect(within(group("평가 항목")).getByText("세특")).toBeInTheDocument();
  expect(saveButton()).toBeDisabled();
  fireEvent.click(check("기록 양식", "학적 등록"));
  fireEvent.click(saveButton());
  await waitFor(() => expect(mockAPI.CPackTemplate).toHaveBeenCalled());
  expect(mockAPI.CPackTemplate.mock.calls[0][0].data).toMatchObject({
    season: undefined,
    formArchive: ["학적 등록"],
    formEvaluation: [],
    forms: [],
  });
});

test("저장이 실패하면 창을 그대로 두고 알린다", async () => {
  mockAPI.CPackTemplate.mockRejectedValue(new Error("400"));
  const { onSaved } = setup();
  fireEvent.change(screen.getByLabelText("이름"), {
    target: { value: "우리 방식" },
  });
  fireEvent.click(check("기록 양식", "학적 등록"));
  fireEvent.click(saveButton());
  await waitFor(() => expect(mockAlertError).toHaveBeenCalled());
  expect(onSaved).not.toHaveBeenCalled();
  expect(saveButton()).toBeEnabled();
});
