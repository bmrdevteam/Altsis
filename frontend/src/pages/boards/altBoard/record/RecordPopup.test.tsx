/** 승인된 응답을 학생 기록에 넣기: 응답 번호를 줄 번호로 보내고, 한 명이 막혀도 나머지는 넣는다. */
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { setStorageAccount } from "utils/accountStorage";
import RecordButton from "./RecordButton";

const mockSave = jest.fn();
let mockArchives: Record<string, any>;
let mockRole: string;
jest.mock("contexts/authContext", () => {
  const formArchive = [
    {
      label: "비공개",
      dataType: "array",
      authTeacher: "undefined",
      fields: [{ label: "장소", type: "input" }],
    },
    {
      label: "봉사활동",
      dataType: "array",
      authTeacher: "viewAndEditMyStudents",
      fields: [
        { label: "장소", type: "input", maxBytes: 30 },
        { label: "시간", type: "input-number" },
      ],
    },
  ];
  const auth = {
    currentUser: { _id: "t1", auth: "member", schools: [] },
    currentSchool: { _id: "s", formArchive },
    currentSeason: { _id: "season" },
  };
  return {
    useAuth: () => ({ ...auth, currentRegistration: { role: mockRole } }),
  };
});
jest.mock("hooks/useAPIv2", () => {
  const api = {
    RegistrationAPI: {
      RRegistrations: async () => ({
        registrations: [
          { _id: "r1", user: "u1", userId: "s1", userName: "김민지" },
          { _id: "r2", user: "u2", userId: "s2", userName: "이도윤" },
        ],
      }),
    },
    ArchiveAPI: {
      RArchiveByRegistration: async ({ query }: any) => ({
        archive: mockArchives[query.registration],
      }),
      UArchiveByRegistration: (props: any) => mockSave(props),
    },
  };
  return { __esModule: true, default: () => api };
});

const form: any = {
  _id: "f1",
  title: "봉사",
  fields: [
    { _id: "p", label: "장소", type: "text" },
    { _id: "h", label: "시간", type: "number" },
  ],
};
const row = (_id: string, _respondent: string, p: string): any => ({
  _id,
  _respondent,
  data: { p, h: 3 },
});
const first = row("row-00001", "u1", "도서관");

beforeEach(() => {
  setStorageAccount("t1");
  window.localStorage.clear();
  mockRole = "teacher";
  mockArchives = {
    r1: {
      _id: "a1",
      data: { 봉사활동: [{ 장소: "하천", 시간: 2, _rowId: "old-00001" }] },
    },
    r2: { _id: "a2", data: {} },
  };
  mockSave.mockReset().mockImplementation(async ({ params, data }: any) => {
    if (params._id === "a2")
      throw {
        response: { status: 403, data: { message: "PERMISSION_DENIED" } },
      };
    const added = data.changes.added[0];
    return {
      archive: {
        _id: params._id,
        data: { 봉사활동: [{ ...added.values, _rowId: added.rowId }] },
      },
    };
  });
});

const open = async () => {
  render(
    <RecordButton
      form={form}
      row={first}
      loadAll={async () => [first, row("row-00002", "u2", "센터")]}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "기록에 넣기" }));
  await screen.findByText("하천");
};

test("고친 값을 그 학생의 기록에 넣고, 넣은 뒤에는 다시 넣을 수 없다", async () => {
  await open();
  fireEvent.change(screen.getByRole("textbox", { name: "장소" }), {
    target: { value: "시립도서관" },
  });
  const put = screen.getByRole("button", { name: "넣기" });
  await waitFor(() => expect(put).not.toHaveAttribute("aria-disabled", "true"));
  fireEvent.click(put);
  await screen.findByText("넣음");
  expect(mockSave).toHaveBeenCalledWith({
    params: { _id: "a1" },
    data: {
      label: "봉사활동",
      registration: "r1",
      changes: {
        edited: [],
        removed: [],
        added: [
          { rowId: "row-00001", values: { 장소: "시립도서관", 시간: 3 } },
        ],
      },
    },
  });
  expect(put).toHaveAttribute("aria-disabled", "true");
});

test("모두: 한 명이 막혀도 나머지는 넣고 까닭을 그 줄에 적는다", async () => {
  await open();
  fireEvent.click(screen.getByRole("button", { name: "모두" }));
  const put = await screen.findByRole("button", { name: "2건 넣기" });
  fireEvent.click(put);
  const blocked = within(
    (await screen.findByRole("alert")).closest("tr") as HTMLElement,
  );
  expect(blocked.getByText("이도윤")).toBeInTheDocument();
  expect(screen.getByText("넣음")).toBeInTheDocument();
  expect(mockSave).toHaveBeenCalledTimes(2);
});

test("모두: 체크를 뺀 응답은 넣지 않는다", async () => {
  await open();
  fireEvent.click(screen.getByRole("button", { name: "모두" }));
  await screen.findByRole("button", { name: "2건 넣기" });
  fireEvent.click(screen.getByRole("checkbox", { name: /이도윤/ }));
  fireEvent.click(screen.getByRole("button", { name: "1건 넣기" }));
  await screen.findByText("넣음");
  expect(mockSave).toHaveBeenCalledTimes(1);
});

test("학생을 알 수 없으면 고르고, 넣기 전에는 다시 고를 수 있다", async () => {
  mockArchives.r2.data = { 봉사활동: [{ 장소: "센터", _rowId: "old-00002" }] };
  render(
    <RecordButton
      form={form}
      row={row("row-00003", "t1", "도서관")}
      loadAll={async () => null}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "기록에 넣기" }));
  await screen.findByRole("option", { name: /이도윤/ });
  const pick = screen.getByRole("combobox", { name: "학생" });
  fireEvent.change(pick, { target: { value: "r2" } });
  await screen.findByText("센터");
  fireEvent.change(pick, { target: { value: "r1" } });
  await screen.findByText("하천");
  fireEvent.click(screen.getByRole("button", { name: "넣기" }));
  await screen.findByText("넣음");
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(mockSave.mock.calls[0][0].params._id).toBe("a1");
});

test("모두를 읽지 못하면 없다고 하지 않고 한 건으로 돌아간다", async () => {
  render(<RecordButton form={form} row={first} loadAll={async () => null} />);
  fireEvent.click(screen.getByRole("button", { name: "기록에 넣기" }));
  await screen.findByText("하천");
  fireEvent.click(screen.getByRole("button", { name: "모두" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "이 응답" })).toHaveAttribute(
      "aria-pressed",
      "true",
    ),
  );
  expect(screen.queryByText("넣을 응답이 없습니다.")).toBeNull();
});

test("양식의 최대 글자 수를 넘으면 넣지 않는다", async () => {
  await open();
  fireEvent.change(screen.getByRole("textbox", { name: "장소" }), {
    target: { value: "가".repeat(11) },
  });
  expect(await screen.findByText("30바이트를 넘었습니다")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "넣기" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("기록을 고칠 수 없는 사람에게는 단추가 없다", () => {
  mockRole = "student";
  render(<RecordButton form={form} row={first} loadAll={async () => []} />);
  expect(screen.queryByRole("button")).toBeNull();
});
