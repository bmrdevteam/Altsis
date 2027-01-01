import { fireEvent, render, screen } from "@testing-library/react";
import CourseCoverImageEditor from "./CourseCoverImageEditor";

jest.mock("components/drive/attach/DriveAttach", () => ({ __esModule: true, default: () => null }));

test("바탕색은 이름이 있는 단추로 고르고, 고른 색을 알린다", () => {
  const onColorChanged = jest.fn();
  const noop = jest.fn();
  render(<CourseCoverImageEditor onImageSelected={noop} onImageUrlSet={noop} onImageRemoved={noop} onColorChanged={onColorChanged} />);
  expect(screen.getByRole("group", { name: "바탕색" })).toBeInTheDocument();
  expect(screen.getByLabelText("직접 고르기")).toHaveAttribute("type", "color");
  fireEvent.click(screen.getByRole("button", { name: "초록" }));
  expect(onColorChanged).toHaveBeenCalledWith("#10b981");
  expect(screen.getByRole("button", { name: "초록" })).toHaveAttribute("aria-pressed", "true");
});
