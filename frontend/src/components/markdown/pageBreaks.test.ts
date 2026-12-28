import { pageBreaks, TPageBox } from "./pageBreaks";

// 종이 120, 위아래 여백 10(본문 100), 종이 사이 20. 둘째 쪽 본문은 150에서 시작한다.
const paper = { height: 120, margin: 10, gap: 20 };
/** 위에서부터 이어 쌓은 상자 */
const stack = (...parts: (Omit<Partial<TPageBox>, "lines"> & { height: number; lines?: number })[]): TPageBox[] => {
  let top = 1000;
  return parts.map(({ height, lines, ...rest }) => {
    const start = top;
    top += height;
    const each = height / (lines ?? 1);
    return { ...rest, top: start, bottom: top, lines: lines ? () => Array.from({ length: lines }, (_, at) => ({ top: start + at * each, bottom: start + (at + 1) * each })) : undefined };
  });
};
const at = (...parts: Parameters<typeof stack>) => pageBreaks(stack(...parts), paper);

it("다 들어가면 넘기지 않는다", () => {
  expect(at({ height: 50 }, { height: 50 })).toEqual({ breaks: [], pages: 1 });
  expect(pageBreaks([], paper)).toEqual({ breaks: [], pages: 1 });
});
it("걸친 것은 통째로 다음 쪽의 첫 줄에서 시작한다", () => {
  expect(at({ height: 60 }, { height: 50 }, { height: 50 }, { height: 10 })).toEqual({ breaks: [{ at: 1, top: 150 }, { at: 3, top: 290 }], pages: 3 });
});
it("긴 문단은 줄에서 나누고, 앞뒤에 두 줄은 남긴다", () => {
  expect(at({ height: 50 }, { height: 100, lines: 10 }).breaks).toEqual([{ at: 1, line: 5, top: 150 }]);
  // 앞에 한 줄만 들어가면 통째로, 뒤에 한 줄만 남으면 두 줄을 보낸다
  expect(at({ height: 90 }, { height: 50, lines: 5 }).breaks).toEqual([{ at: 1, top: 150 }]);
  expect(at({ height: 60 }, { height: 50, lines: 5 }).breaks).toEqual([{ at: 1, line: 3, top: 150 }]);
  expect(at({ height: 70 }, { height: 40, lines: 3 }).breaks).toEqual([{ at: 1, top: 150 }]);
});
it("여러 쪽에 걸친 문단은 쪽마다 나눈다", () => {
  expect(at({ height: 250, lines: 25 })).toEqual({ breaks: [{ at: 0, line: 10, top: 150 }, { at: 0, line: 20, top: 290 }], pages: 3 });
});
it("제목은 다음 글과 함께 넘어간다", () => {
  expect(at({ height: 60 }, { height: 20, heading: true }, { height: 50 }).breaks).toEqual([{ at: 1, top: 150 }]);
});
it("쪽 나누기 뒤는 자리가 남아도 새 쪽이다", () => {
  expect(at({ height: 10 }, { height: 1, cut: true }, { height: 10 })).toEqual({ breaks: [{ at: 2, top: 150 }], pages: 2 });
});
it("한 쪽보다 큰 것은 그대로 두고, 끝난 쪽부터 이어 간다", () => {
  const { breaks, pages } = at({ height: 200 }, { height: 20 }, { height: 50 });
  expect(pages).toBe(3);
  expect(breaks).toEqual([{ at: 2, top: 290 }]);
});
