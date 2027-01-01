import { render, screen } from "@testing-library/react";
import OpenFile from "./OpenFile";

jest.mock("./DriveFile", () => new Promise(() => {}));

test("편집기를 받는 동안에도 화면을 채워 뒤의 목록이 밀리지 않는다", () => {
  const { container } = render(<OpenFile place={{ drive: "me", folder: "", item: "", open: "i1", as: "edit" }} go={jest.fn()} onChanged={jest.fn()} hasMine />);
  const waiting = screen.getByRole("region", { name: "불러오는 중..." });
  expect(container.contains(waiting)).toBe(false); // 목록 옆이 아니라 body에 뜬다
  expect(container.textContent).toBe("");
});
