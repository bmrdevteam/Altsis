const isScrollable = (el: HTMLElement) => {
  const { overflowY } = window.getComputedStyle(el);
  return overflowY === "auto" || overflowY === "scroll";
};

/** 이 요소를 담은 가장 가까운 스크롤 상자. */
export const findScrollParent = (el: HTMLElement): HTMLElement | null => {
  let node = el.parentElement;
  while (node && node !== document.body) {
    if (isScrollable(node)) return node;
    node = node.parentElement;
  }
  return null;
};

/**
 * 가장 가까운 스크롤 상자만 움직여 요소를 가운데에 보인다.
 * scrollIntoView는 바깥 화면까지 함께 밀어, 좁은 화면에서 제목과 단추가 위로 가려졌다.
 */
export const centerInScrollParent = (el: HTMLElement) => {
  const box = findScrollParent(el);
  if (!box) return;
  const offset =
    el.getBoundingClientRect().top - box.getBoundingClientRect().top;
  box.scrollTo({
    top: Math.max(0, box.scrollTop + offset - box.clientHeight / 2),
    behavior: "smooth",
  });
};
