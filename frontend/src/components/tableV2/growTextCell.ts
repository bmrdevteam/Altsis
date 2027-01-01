/** 글 칸을 누르면 이만큼은 넓힌다 */
const COMFORTABLE = 300;

/**
 * 누른 글 칸을 쓰기 좋게 넓히고 글 길이만큼 키운다.
 * 좁은 화면에서는 줄 끝에 붙어 있는 실행 칸을 뺀, 눈에 보이는 폭까지만 넓힌다(넘치면 글이 잘려 보인다).
 * @param endColumns 줄 끝의 실행 칸 수(components/stickyEnd actionColumnsAtEnd)
 */
export const growTextCell = (input: HTMLTextAreaElement, endColumns: number) => {
  input.style.width = "100%";
  const box = input.closest("table")?.parentElement;
  const cells = Array.from(input.closest("tr")?.cells ?? []);
  const taken = cells.slice(cells.length - endColumns).reduce((sum, cell) => sum + cell.offsetWidth, 0);
  const wanted = box?.clientWidth ? Math.min(COMFORTABLE, box.clientWidth - taken) : COMFORTABLE;
  if (input.offsetWidth < wanted) input.style.width = `${wanted}px`;
  input.style.height = `${input.scrollHeight}px`;
};
