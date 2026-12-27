import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import SchoolMemorySection from "./SchoolMemorySection";

const reply = (body: unknown, ok = true) => Promise.resolve({ ok, json: () => Promise.resolve(body) } as Response);
const row = { _id: "m1", content: "이번 주는 중간고사 기간", expiresAt: "2028-02-28T15:00:00.000Z" };

afterEach(() => jest.restoreAllMocks());

test("학교 관리자는 학교 맥락을 쓰고 지울 수 있다", async () => {
  const fetchMock = jest
    .spyOn(global, "fetch" as any)
    .mockImplementation(() => reply({ memories: [row], canWrite: true, limits: { perSchool: 30 } }));
  render(<SchoolMemorySection schoolId="s1" schoolName="햇살중" />);
  expect(await screen.findByText("이번 주는 중간고사 기간")).toBeInTheDocument();
  expect(screen.getByText(/까지 보관/)).toBeInTheDocument();
  fireEvent.change(screen.getByPlaceholderText("이번 주는 중간고사 기간입니다"), { target: { value: "수행평가 주간" } });
  fireEvent.click(screen.getByRole("button", { name: "저장" }));
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/alter/school-memories?school=s1"),
      expect.objectContaining({ method: "POST", body: JSON.stringify({ content: "수행평가 주간" }) })
    )
  );
});

test("관리자가 아니면 읽기만 하고, 비어 있으면 칸을 보이지 않는다", async () => {
  jest.spyOn(global, "fetch" as any).mockImplementation(() => reply({ memories: [row], canWrite: false }));
  const { unmount } = render(<SchoolMemorySection schoolId="s1" />);
  expect(await screen.findByText("이번 주는 중간고사 기간")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "저장" })).toBeNull();
  expect(screen.queryByRole("button", { name: /지우기/ })).toBeNull();
  unmount();
  jest.spyOn(global, "fetch" as any).mockImplementation(() => reply({ memories: [], canWrite: false }));
  const { container } = render(<SchoolMemorySection schoolId="s1" />);
  await waitFor(() => expect(container.querySelector("section")).toBeNull());
});

test("쓰던 글이 있으면 다른 줄을 고치기 전에 묻고, 다른 줄을 지워도 쓰던 글이 남는다", async () => {
  jest.spyOn(global, "fetch" as any).mockImplementation(() => reply({ memories: [row], canWrite: true }));
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  render(<SchoolMemorySection schoolId="s1" />);
  const box = await screen.findByPlaceholderText("이번 주는 중간고사 기간입니다");
  fireEvent.change(box, { target: { value: "쓰던 글" } });
  fireEvent.click(screen.getByRole("button", { name: /고치기/ }));
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(box).toHaveValue("쓰던 글");
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: /지우기/ }));
  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: "DELETE" })));
  await waitFor(() => expect(screen.getByRole("button", { name: "저장" })).toBeEnabled());
  expect(box).toHaveValue("쓰던 글");
});
