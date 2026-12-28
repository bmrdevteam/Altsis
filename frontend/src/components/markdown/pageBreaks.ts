/**
 * 쪽 보기에서 어디서 쪽을 넘길지 정하는 셈. 화면에서 잰 크기(px)만 받는다. 재고 그리는 일은 extensions/pageFlow.ts.
 * 인쇄할 때 브라우저가 나누는 규칙과 같다: 문단은 줄에서 나누되 양쪽에 두 줄은 남기고, 표의 행과 그림은 통째로 넘기고, 제목은 다음 글과 함께 간다.
 */
export type TPageBox = {
  top: number;
  bottom: number;
  /** 줄마다의 자리. 나눌 수 있는 글에만 있다 */
  lines?: () => { top: number; bottom: number }[];
  /** 제목 */
  heading?: boolean;
  /** 여기서 쪽을 넘긴다(쪽 나누기) */
  cut?: boolean;
};
/** 종이 한 장의 높이, 위아래 여백, 종이 사이 */
export type TPaper = { height: number; margin: number; gap: number };
/** at번째 상자(line이 있으면 그 줄)부터 새 쪽이다. top은 종이 묶음의 맨 위에서 잰, 그 상자가 놓일 자리 */
export type TBreak = { at: number; line?: number; top: number };

/** 나눈 문단의 앞뒤에 남기는 줄 */
const KEEP = 2;

export const pageBreaks = (boxes: TPageBox[], { height, margin, gap }: TPaper): { breaks: TBreak[]; pages: number } => {
  const breaks: TBreak[] = [];
  const stride = height + gap;
  const startOf = (page: number) => page * stride + margin;
  const endOf = (page: number) => page * stride + height - margin;
  /** 잰 자리에 더하면 종이 위의 자리가 된다 */
  let shift = boxes.length ? margin - boxes[0].top : 0;
  let page = 0;
  /** 지금 쪽의 첫 상자. 그 앞에서는 다시 넘기지 않는다 */
  let first = 0;
  let cut = false;

  const turn = (at: number, top: number, line?: number) => {
    page += 1;
    first = at;
    shift = startOf(page) - top;
    breaks.push({ at, line, top: startOf(page) });
  };

  for (let at = 0; at < boxes.length; at += 1) {
    const box = boxes[at];
    if (box.cut) {
      cut = true;
      continue;
    }
    if (cut) turn(at, box.top);
    cut = false;
    if (box.bottom + shift <= endOf(page)) continue;

    const lines = box.lines?.() ?? [];
    let done = 0;
    let moved = false;
    while (lines.length && lines[lines.length - 1].bottom + shift > endOf(page)) {
      const end = endOf(page) - shift;
      let line = lines.findIndex(({ bottom }) => bottom > end);
      line = Math.min(line, lines.length - KEEP);
      if (line - done < KEEP) {
        // 이 쪽에 남길 줄이 모자란다. 쪽의 맨 위에서도 그렇다면(아주 큰 글자) 넘겨도 같다.
        if (done || at === first) break;
        moved = true;
        break;
      }
      turn(at, lines[line].top, line);
      first = at;
      done = line;
    }
    if (lines.length && !moved && lines[lines.length - 1].bottom + shift <= endOf(page)) continue;

    if (!done && at > first) {
      let from = at;
      while (from - 1 > first && boxes[from - 1].heading) from -= 1;
      turn(from, boxes[from].top);
      // 넘긴 자리에서 다시 본다
      at = from - 1;
      continue;
    }
    // 한 쪽보다 큰 것(긴 그림, 긴 행)은 나눌 수 없다. 끝나는 쪽부터 이어 간다.
    while (box.bottom + shift > startOf(page + 1)) page += 1;
  }
  return { breaks, pages: page + 1 };
};
