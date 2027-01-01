import { isWritingOutside, keepFocus } from "./keepFocus";

const engineInput = (parent: HTMLElement) => {
  const container = document.createElement("div");
  container.id = "univer-doc-selection-container-1";
  container.innerHTML = '<div contenteditable="true" tabindex="0"></div>';
  parent.appendChild(container);
  return container.firstElementChild as HTMLElement;
};

let root: HTMLElement;
let typing: HTMLInputElement;
beforeEach(() => {
  document.body.innerHTML = "<input /><section></section>";
  typing = document.querySelector("input")!;
  root = document.querySelector("section")!;
});

it("열리는 동안 엔진이 가져간 초점을 쓰던 자리에 돌려준다", () => {
  typing.focus();
  const stop = keepFocus(root);
  engineInput(document.body).focus(); // 시트 안으로 옮겨지기 전
  expect(document.activeElement).toBe(typing);
  engineInput(root).focus();
  expect(document.activeElement).toBe(typing);
  stop();
});

it("쓰던 자리가 없으면 초점을 비운다", () => {
  const stop = keepFocus(root);
  const input = engineInput(root);
  const blur = jest.spyOn(input, "blur");
  input.focus();
  expect(blur).toHaveBeenCalled();
  stop();
});

it("다른 시트와 다른 칸의 초점은 건드리지 않는다", () => {
  const other = document.body.appendChild(document.createElement("section"));
  const stop = keepFocus(root);
  const input = engineInput(other);
  input.focus();
  expect(document.activeElement).toBe(input);
  typing.focus();
  expect(document.activeElement).toBe(typing);
  stop();
});

it("다 열렸거나 사용자가 시트를 누르면 막지 않는다", () => {
  const input = engineInput(root);
  keepFocus(root);
  root.dispatchEvent(new Event("pointerdown"));
  input.focus();
  expect(document.activeElement).toBe(input);
});

it("시트 밖의 칸에 쓰는 중인지 안다", () => {
  expect(isWritingOutside(root)).toBe(false);
  typing.focus();
  expect(isWritingOutside(root)).toBe(true);
  engineInput(root).focus();
  expect(isWritingOutside(root)).toBe(false);
});
