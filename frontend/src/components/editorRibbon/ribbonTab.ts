/** 도구 줄의 탭 고르기. 표·도형처럼 고른 것에만 있는 탭(문맥 탭)은 고르는 순간 열리고, 벗어나면 쓰던 탭으로 돌아온다. */
export type TRibbonPlace = {
  /** 열린 탭 */
  tab: string;
  /** 문맥 탭이 닫힐 때 돌아갈 탭 */
  before: string;
  /** 지금 고른 것의 탭. 없으면 null */
  context: string | null;
};

export const HOME: TRibbonPlace = { tab: "home", before: "home", context: null };

/**
 * 고른 것이 바뀌었을 때
 * @param opens 문맥 탭을 바로 여는가. 글자를 치는 것(글 상자)을 고를 때는 글자 도구를 가리지 않게 열지 않는다.
 */
export const meetContext = (place: TRibbonPlace, context: string | null, opens = true): TRibbonPlace => {
  if (context === place.context) return place;
  const { before } = place;
  if (context && opens) return { tab: context, before, context };
  return { tab: place.tab === place.context ? before : place.tab, before, context };
};

/** 사람이 탭을 눌렀을 때 */
export const pickTab = (place: TRibbonPlace, tab: string): TRibbonPlace => ({
  ...place,
  tab,
  before: tab === place.context ? place.before : tab,
});
