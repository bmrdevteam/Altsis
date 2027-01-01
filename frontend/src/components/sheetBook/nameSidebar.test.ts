import { waitFor } from "@testing-library/react";
import { nameSidebar } from "./nameSidebar";

it("엔진이 나중에 그린 옆 창과 닫기 단추의 영어 이름을 바꾸고, 끝내면 멈춘다", async () => {
  const root = document.createElement("div");
  const stop = nameSidebar(root);
  const draw = () => {
    root.innerHTML = '<section aria-label="Sidebar panel"><button aria-label="Close sidebar"></button></section>';
  };
  const names = () => Array.from(root.querySelectorAll("[aria-label]")).map((el) => el.getAttribute("aria-label"));
  draw();
  await waitFor(() => expect(names()).toEqual(["시트 옆 창", "옆 창 닫기"]));
  stop();
  draw();
  await new Promise((done) => setTimeout(done, 0));
  expect(names()).toEqual(["Sidebar panel", "Close sidebar"]);
});
