import { fireEvent, render, screen } from "@testing-library/react";
import ChatMessageSheet from "./ChatMessageSheet";

const setup = (extra: Partial<Parameters<typeof ChatMessageSheet>[0]> = {}) => {
  const props = {
    onClose: jest.fn(),
    onReply: jest.fn(),
    onPresetEmoji: jest.fn(),
    onOpenPicker: jest.fn(),
    ...extra,
  };
  render(<ChatMessageSheet {...props} />);
  return props;
};

describe("ChatMessageSheet (휴대폰 길게 누르기 메뉴)", () => {
  it("답장을 누르면 답장을 시작하고 메뉴를 닫는다", () => {
    const props = setup();
    fireEvent.click(screen.getByRole("menuitem", { name: "답장" }));
    expect(props.onReply).toHaveBeenCalled();
    expect(props.onClose).toHaveBeenCalled();
  });

  it("넘기지 않은 동작(수정·공지)은 메뉴에 나오지 않는다", () => {
    setup();
    expect(screen.queryByRole("menuitem", { name: "수정" })).toBeNull();
    expect(
      screen.queryByRole("menuitem", { name: /공지로 올리기/ }),
    ).toBeNull();
  });

  it("삭제는 한 번 더 물은 뒤에만 지운다", () => {
    const onDelete = jest.fn();
    setup({ onDelete });
    fireEvent.click(screen.getByRole("menuitem", { name: "삭제" }));
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.getByText("이 메시지를 삭제할까요?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: "삭제" }));
    expect(onDelete).toHaveBeenCalled();
  });

  it("리액션 단추는 고른 이모지를 넘긴다", () => {
    const props = setup();
    fireEvent.click(screen.getByRole("button", { name: "👍 리액션" }));
    expect(props.onPresetEmoji).toHaveBeenCalledWith("👍");
  });
});
