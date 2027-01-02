import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { evaluationAuthOf } from "utils/evaluationForm";
import { TFormEvaluation } from "types/seasons";
import CoursePid from "./Index";

const mockSave = jest.fn();
const mockUpload = jest.fn();
let mockEnrollments: any[] = [];
let mockForm: TFormEvaluation = [];
const mockSyllabus = {
  _id: "c1",
  season: "t1",
  school: "s1",
  classTitle: "텃밭과 생태",
  subject: ["과학"],
  time: [],
  point: 1,
  limit: 20,
  teachers: [{ _id: "tea", userId: "tea", userName: "이서준", confirmed: true }],
};

jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  ALERT_ERROR: jest.fn(),
  default: () => ({
    SyllabusAPI: { RSyllabus: async () => ({ syllabus: mockSyllabus }) },
    SeasonAPI: { RSeason: async () => ({ season: { formEvaluation: mockForm } }) },
    EnrollmentAPI: {
      REnrollmentsWithEvaluation: async () => ({ enrollments: mockEnrollments }),
      REnrollments: async () => ({ enrollments: mockEnrollments }),
      UEvaluation: mockSave,
    },
    FileAPI: {},
  }),
}));
jest.mock("hooks/useEvaluationFileAPI", () => ({
  __esModule: true,
  default: () => ({
    CEvaluationFile: mockUpload,
    RSignedUrlEvaluationFile: async () => ({ preSignedUrl: "about:blank" }),
  }),
}));
const mockAuth = {
  currentUser: { _id: "tea", userId: "tea", auth: "member", schools: [] },
  currentSchool: { _id: "s1", boardEnabled: false },
  currentSeason: { _id: "t1", formEvaluation: [] },
  currentRegistration: { season: "t1", role: "teacher", permissionEvaluationV2: true },
};
jest.mock("contexts/authContext", () => ({ useAuth: () => mockAuth }));
jest.mock("hooks/useRegisterAlterSyllabusView", () => ({ __esModule: true, default: () => undefined }));
jest.mock("hooks/useRegisterAlterSnapshot", () => ({ __esModule: true, default: () => undefined }));
jest.mock("hooks/useRegisterAlterEvaluation", () => ({ __esModule: true, default: () => undefined }));
jest.mock("contexts/themeContext", () => ({ useTheme: () => ({ theme: "light", currentTheme: "light" }) }));
jest.mock("editor/EditorParser", () => ({ __esModule: true, default: () => null }));
jest.mock("components/drive/attach/DriveAttach", () => ({ __esModule: true, default: () => null }));
jest.mock("components/drive/useDriveEnabled", () => ({ __esModule: true, default: () => false }));
// 보드 쪽은 이 시험과 관계없고, 불러오면 글 편집기까지 따라온다
jest.mock("../courseBoardTabs", () => ({ courseBoardTabs: () => [] }));
jest.mock("pages/boards/popup/BoardManage", () => ({ __esModule: true, default: () => null }));
jest.mock("pages/boards/popup/BoardDuplicateFlow", () => ({ __esModule: true, default: () => null }));
jest.mock("./useSyllabusAltBoard", () => ({ __esModule: true, default: () => ({}) }));
jest.mock("pages/boards/altBoard/useAltBoardBadges", () => ({
  __esModule: true,
  default: () => ({ badges: {}, markChatRead: () => undefined, refresh: () => undefined }),
}));

const item = (label: string, type: TFormEvaluation[number]["type"], options: string[] = []) => ({
  label,
  type,
  options,
  combineBy: "term" as const,
  authOption: "editByTeacher" as const,
  auth: evaluationAuthOf("editByTeacher"),
});
const file = (name: string) => ({ originalName: name, key: `k/${name}`, mimeType: "application/pdf", size: 1 });

const open = async (until = "김하늘") => {
  window.history.replaceState(null, "", "/courses/mentoring/c1#evaluation");
  const view = render(
    <MemoryRouter initialEntries={["/courses/mentoring/c1#evaluation"]}>
      <Routes>
        <Route path="/courses/mentoring/:pid" element={<CoursePid />} />
      </Routes>
    </MemoryRouter>
  );
  await screen.findByText(until);
  return view;
};

beforeEach(() => {
  localStorage.clear();
  mockForm = [item("멘토평가", "input"), item("점수", "input-number"), item("활동 자료", "file")];
  mockEnrollments = [
    { _id: "e1", studentName: "김하늘", studentId: "haneul", studentGrade: "1학년", evaluation: { "활동 자료": [file("일지.pdf")] } },
    { _id: "e2", studentName: "박도윤", studentId: "doyun", studentGrade: "1학년", evaluation: { 점수: 0 } },
  ];
  mockSave.mockReset().mockResolvedValue({});
  mockUpload.mockReset().mockImplementation(async ({ data }: { data: FormData }) => file((data.get("file") as File).name));
});

const scores = (view: HTMLElement) =>
  Array.from(view.querySelectorAll<HTMLInputElement>('input[inputmode="decimal"]'));

test("안 쓴 점수는 빈칸, 0점은 0으로 보인다", async () => {
  const { container } = await open();
  expect(scores(container).map((input) => input.value)).toEqual(["", "0"]);
});

test("점수를 써서 저장해도 올린 파일은 그대로 있고, 파일은 보내지 않는다", async () => {
  const { container } = await open();
  const [score] = scores(container);
  fireEvent.change(score, { target: { value: "85" } });
  await act(async () => {
    fireEvent.blur(score);
  });
  expect(mockSave).toHaveBeenCalledTimes(1);
  const { params, data } = mockSave.mock.calls[0][0];
  expect(params._id).toBe("e1");
  expect(data.evaluation["점수"]).toBe(85);
  expect(data.evaluation).not.toHaveProperty("활동 자료");
  expect(screen.getByText("일지.pdf")).toBeInTheDocument();
});

test("파일을 올리면 그 항목만 바로 저장하고, 쓰던 점수는 남는다", async () => {
  const { container } = await open();
  fireEvent.change(scores(container)[1], { target: { value: "70" } });
  const upload = container.querySelectorAll<HTMLInputElement>('input[type="file"]')[1];
  await act(async () => {
    fireEvent.change(upload, { target: { files: [new File(["x"], "사진.pdf", { type: "application/pdf" })] } });
  });
  await waitFor(() => expect(mockSave).toHaveBeenCalled());
  expect(mockSave.mock.calls[0][0]).toEqual({
    params: { _id: "e2" },
    data: { evaluation: { "활동 자료": [file("사진.pdf")] } },
  });
  expect(scores(container)[1].value).toBe("70");
  expect(screen.getByText("사진.pdf")).toBeInTheDocument();
});

test("수강생이 없으면 없다고 하고, 찾은 학생이 없는 것과 가른다", async () => {
  mockEnrollments = [];
  const { unmount } = await open("아직 수강생이 없어요.");
  unmount();
  mockEnrollments = [{ _id: "e1", studentName: "김하늘", studentId: "haneul", studentGrade: "1학년", evaluation: {} }];
  await open();
  fireEvent.change(screen.getAllByRole("searchbox")[0], { target: { value: "없는 이름" } });
  expect(await screen.findByText("조건에 맞는 학생이 없습니다.")).toBeInTheDocument();
});

const notes = (view: HTMLElement) => Array.from(view.querySelectorAll("textarea"));
const write = async (input: HTMLElement, value: string) => {
  fireEvent.change(input, { target: { value } });
  await act(async () => {
    fireEvent.blur(input);
  });
};
const sent = () => mockSave.mock.calls.map(([{ data }]) => data.evaluation);

describe("고친 항목만 저장한다", () => {
  beforeEach(() => {
    mockEnrollments[1].evaluation = { 멘토평가: "처음 글", 점수: 10 };
  });

  test("다른 교사가 그새 고쳤을 수 있는 안 고친 항목은 보내지 않는다", async () => {
    const { container } = await open();
    await write(scores(container)[1], "85");
    expect(mockSave.mock.calls).toEqual([[{ params: { _id: "e2" }, data: { evaluation: { 점수: 85 } } }]]);
  });

  test("이미 저장한 항목은 다음 저장에서 다시 보내지 않고, 지운 항목은 빈 값으로 보낸다", async () => {
    const { container } = await open();
    await write(scores(container)[1], "85");
    await write(notes(container)[1], "");
    expect(sent()).toEqual([{ 점수: 85 }, { 멘토평가: "" }]);
  });

  test("저장이 실패한 항목은 다음 저장에서 함께 보낸다", async () => {
    mockSave.mockRejectedValueOnce(new Error("끊김"));
    const { container } = await open();
    await write(scores(container)[1], "85");
    await write(notes(container)[1], "새 글");
    expect(sent()).toEqual([{ 점수: 85 }, { 멘토평가: "새 글", 점수: 85 }]);
  });

  test("저장하는 사이 처음 값으로 되돌리면 되돌린 값도 저장한다", async () => {
    let finish: (value: unknown) => void = () => undefined;
    mockSave.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const { container } = await open();
    await write(notes(container)[1], "고친 글");
    await write(notes(container)[1], "처음 글");
    expect(sent()).toEqual([{ 멘토평가: "고친 글" }]);
    await act(async () => finish({}));
    await waitFor(() => expect(sent()).toEqual([{ 멘토평가: "고친 글" }, { 멘토평가: "처음 글" }]));
  });
});
