/** 수강생은 수업의 「사용자」에서 명단과 내 출석을 오간다. */
import { act } from "react";
import { createRoot } from "react-dom/client";
import UsersTab from "./UsersTab";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
jest.mock("./MyAttendance", () => ({ __esModule: true, default: ({ syllabusId }: { syllabusId: string }) => <p>출석 {syllabusId}</p> }));
jest.mock("components/tableV2/Table", () => ({ __esModule: true, default: ({ data }: { data: { studentName: string }[] }) => <p>{data.map((row) => row.studentName).join()}</p> }));

test("명단으로 시작하고 「내 출석」을 누르면 내 출석이 열린다", () => {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  act(() => root.render(<UsersTab syllabusId="s1" rows={[{ studentName: "김하늘" }]} />));
  expect(container.textContent).toContain("김하늘");
  const button = Array.from(container.querySelectorAll("button")).find((one) => one.textContent === "내 출석");
  act(() => button!.click());
  expect(container.textContent).toContain("출석 s1");
  act(() => root.unmount());
});
