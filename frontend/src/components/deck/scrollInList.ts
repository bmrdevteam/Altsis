/** 목록만 움직여 그 줄을 보인다. `scrollIntoView`는 바깥 화면까지 끌고 간다. */
export const scrollInList = (list: HTMLElement | null, item?: Element) => {
  if (!list || !item) return;
  const box = list.getBoundingClientRect();
  const row = item.getBoundingClientRect();
  const gap = (start: number, end: number, from: number, to: number) => (start < from ? start - from : Math.max(0, end - to));
  list.scrollTop += gap(row.top, row.bottom, box.top, box.bottom);
  list.scrollLeft += gap(row.left, row.right, box.left, box.right);
};
