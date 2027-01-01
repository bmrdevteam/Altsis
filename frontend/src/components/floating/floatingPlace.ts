/** 펼친 목록 자리 셈(FloatingPanel). 화면 밖으로 나가지 않게 아래·위와 너비를 정한다. */
export type Rect = { top: number; bottom: number; left: number; width: number };
export type Viewport = { width: number; height: number };

const PAD = 8;
/** 여느 팝업(2026)보다 위. 칸이 더 높은 층(창·패널) 안에 있으면 그 층보다 하나 위로 띄운다. */
export const BASE_LAYER = 2030;

export const floatingPlace = (
  rect: Rect,
  contentHeight: number,
  view: Viewport,
  {
    gap = 4,
    minWidth = 0,
    maxWidth = Infinity,
    maxHeight = Infinity,
    overlap = false,
  }: { gap?: number; minWidth?: number; maxWidth?: number; maxHeight?: number; overlap?: boolean } = {},
) => {
  const width = Math.min(Math.max(rect.width, minWidth), maxWidth, view.width - PAD * 2);
  const left = Math.max(PAD, Math.min(rect.left, view.width - PAD - width));
  const below = view.height - rect.bottom - gap - PAD;
  const above = rect.top - gap - PAD;
  const want = Math.min(contentHeight, maxHeight);
  if (overlap && want > below && want > above) {
    // 아래도 위도 모자라면 누른 칸을 덮고, 화면 아래 끝에 맞춰 다 보인다
    const whole = Math.min(view.height - PAD * 2, maxHeight);
    return { top: view.height - PAD - Math.min(want, whole), left, width, maxHeight: whole, up: false };
  }
  const up = want > below && above > below;
  const room = Math.max(0, Math.min(up ? above : below, maxHeight));
  const height = Math.min(want, room);
  return {
    top: up ? rect.top - gap - height : rect.bottom + gap,
    left,
    width,
    maxHeight: room,
    up,
  };
};

/** 칸을 감싼 요소들 가운데 가장 높은 층(z-index)보다 하나 위. */
export const layerAbove = (anchor: HTMLElement | null) => {
  let top = BASE_LAYER;
  for (let el = anchor?.parentElement; el && el !== document.body; el = el.parentElement) {
    const z = Number.parseInt(window.getComputedStyle(el).zIndex, 10);
    if (Number.isFinite(z) && z >= top) top = z + 1;
  }
  return top;
};
