import { fillHeight } from "./BoardChatFrame";

describe("fillHeight", () => {
  it("fills what is left of the scroll area below the frame", () => {
    // 스크롤 영역은 화면 56px 아래에서 시작해 700px 높이, 아래 여백 24px, 틀은 화면 300px 지점
    expect(
      fillHeight({
        scrollerTop: 56,
        scrollerClientHeight: 700,
        scrollerPaddingBottom: 24,
        scrollTop: 0,
        frameTop: 300,
      }),
    ).toBe(700 - (300 - 56) - 24);
  });

  it("gives the same height after the page was scrolled", () => {
    expect(
      fillHeight({
        scrollerTop: 56,
        scrollerClientHeight: 700,
        scrollerPaddingBottom: 24,
        scrollTop: 100,
        frameTop: 200,
      }),
    ).toBe(432);
  });

  it("keeps a usable minimum on very short screens", () => {
    expect(
      fillHeight({
        scrollerTop: 0,
        scrollerClientHeight: 300,
        scrollerPaddingBottom: 24,
        scrollTop: 0,
        frameTop: 250,
      }),
    ).toBe(240);
  });
});
