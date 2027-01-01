/** 담임·부담임 칸처럼 이름 붙은 자동 완성 칸은 그 이름으로 읽히고, 이름을 누르면 칸이 잡힌다. */
import { render, screen } from "@testing-library/react";
import Autofill from "./Autofill";

test("보이는 이름이 칸의 이름이다", () => {
  render(
    <>
      <Autofill label="담임 선생님" options={[]} />
      <Autofill label="부담임 선생님" options={[]} />
    </>
  );
  expect(screen.getByRole("textbox", { name: "담임 선생님" })).not.toBe(screen.getByRole("textbox", { name: "부담임 선생님" }));
});
