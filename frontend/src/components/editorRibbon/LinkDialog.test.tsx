import { fireEvent, render, screen } from "@testing-library/react";
import LinkDialog, { urlOf } from "./LinkDialog";

const places = [
  { id: "s1", name: "신청" },
  { id: "s2", name: "명단" },
];

test("적은 주소를 열 수 있는 주소로 만들고, 실행되는 주소는 만들지 않는다", () => {
  expect(urlOf(" example.com/a ")).toBe("https://example.com/a");
  expect(urlOf("http://example.com")).toBe("http://example.com");
  expect(urlOf("mailto:a@b.kr")).toBe("mailto:a@b.kr");
  expect(urlOf(["javascript", "alert(1)"].join(":"))).toBe("https://alert(1)");
  expect(urlOf("https://")).toBeNull();
  expect(urlOf(" ")).toBeNull();
});

test("링크를 주소나 다른 쪽으로 걸고 지운다", () => {
  const onPick = jest.fn();
  const { unmount } = render(<LinkDialog goal={null} places={places} onPick={onPick} onClose={jest.fn()} />);
  expect(screen.getByRole("button", { name: "적용" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "링크 제거" })).toBeNull();
  fireEvent.change(screen.getByLabelText("갈 곳"), { target: { value: "s2" } });
  fireEvent.click(screen.getByRole("button", { name: "적용" }));
  expect(onPick).toHaveBeenLastCalledWith({ place: "s2" });
  unmount();
  render(<LinkDialog goal={{ url: "https://a.kr" }} places={places} onPick={onPick} onClose={jest.fn()} />);
  expect(screen.getByLabelText("주소")).toHaveValue("https://a.kr");
  fireEvent.click(screen.getAllByRole("button").find(({ textContent }) => /링크/.test(textContent ?? ""))!);
  expect(onPick).toHaveBeenLastCalledWith(null);
});
