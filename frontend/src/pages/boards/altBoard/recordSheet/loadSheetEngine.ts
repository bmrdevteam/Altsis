/** 시트 엔진을 받는다. 이미 받았거나 받는 중이면 같은 것을 돌려준다. */
export const loadSheetEngine = () => import("./univerEngine");

/** 곧 쓸 엔진을 미리 받는다. 실패하면 시트를 열 때 다시 받으며 알린다. */
export const preloadSheetEngine = () => {
  loadSheetEngine().catch(() => undefined);
};
