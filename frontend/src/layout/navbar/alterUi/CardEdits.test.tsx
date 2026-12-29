import { fireEvent, render, screen } from "@testing-library/react";
import ConfirmationDetails from "./ConfirmationDetails";
import { cardEditsOf } from "./cardEdits";
import type { AlterConfirmationCard } from "./confirmationCard";

jest.mock("components/markdown", () => ({ MarkdownViewer: () => null }));

const card = (id: string): AlterConfirmationCard => ({
  id,
  stage: "before_execute",
  skillId: "remind_responses",
  edits: {
    people: [
      { key: "a", label: "김하늘" },
      { key: "b", label: "이바다" },
    ],
    message: { value: "마감은 12월 30일 17:00입니다. 아직 내지 않았으면 제출해 주세요.", max: 200, notice: { key: "form.reminder.due", params: { month: 12, day: 30, time: "17:00" } } },
  },
});

const show = (id: string) => render(<ConfirmationDetails details={[]} card={card(id)} />);

test("받는 사람을 빼면 고친 명단을 기억하고, 마지막 한 명은 뺄 수 없다", () => {
  show("c1");
  expect(cardEditsOf("c1")).toBeUndefined();
  fireEvent.click(screen.getByRole("button", { name: "김하늘 빼기" }));
  expect(cardEditsOf("c1")).toMatchObject({ people: ["b"] });
  expect(screen.queryByText("김하늘")).toBeNull();
  expect(screen.queryByRole("button", { name: "이바다 빼기" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "모두" }));
  expect(cardEditsOf("c1")).toMatchObject({ people: ["a", "b"] });
});

test("글을 고친 것만 보내고, 비우고 나오면 처음 글로 돌아온다", () => {
  show("c2");
  const box = screen.getByLabelText("보낼 글") as HTMLTextAreaElement;
  const basic = box.value;
  expect(basic).toMatch(/12월 30일 17:00/);
  fireEvent.change(box, { target: { value: "내일까지 내 주세요" } });
  expect(cardEditsOf("c2")).toMatchObject({ message: "내일까지 내 주세요" });
  fireEvent.change(box, { target: { value: "  " } });
  fireEvent.blur(box);
  expect(box.value).toBe(basic);
  expect(cardEditsOf("c2")?.message).toBeUndefined();
});

test("다시 그려도 고친 것이 남고, 고칠 칸이 없는 카드에는 아무것도 없다", () => {
  show("c3").unmount();
  const first = show("c3");
  fireEvent.click(screen.getByRole("button", { name: "이바다 빼기" }));
  first.unmount();
  show("c3");
  expect(screen.queryByText("이바다")).toBeNull();
  const { container } = render(<ConfirmationDetails details={[]} card={{ id: "c4", stage: "before_execute", edits: { people: "x" } }} />);
  expect(container.querySelector("textarea")).toBeNull();
});
