/** 도입: 규모와 켤 기능을 고르면 금액이 나온다. 금액은 요금표의 칸(data-price)에서 읽는다. */
import { every, one, startSite } from "./site";

startSite();

const sizes = every<HTMLButtonElement>("#size button");
const parts = every<HTMLButtonElement>("#add button");
const cells = every<HTMLTableCellElement>(".price th, .price td");
let size = 0;

const price = (key: string | undefined) => Number(every(`.price tr[data-key="${key}"] td`)[size]?.dataset.price || 0);
/** 「월 30,000원」·「₩30,000 a month」의 숫자만 바꾼다 */
const write = (box: Element | null, amount: number) => {
  if (box) box.textContent = (box.textContent || "").replace(/[\d,]+/, amount.toLocaleString("ko-KR"));
};
const chosen = (button: HTMLButtonElement) => button.getAttribute("aria-pressed") === "true";

const paint = () => {
  const month = parts.filter(chosen).reduce((sum, { dataset }) => sum + price(dataset.key), 0);
  write(one("#mon"), month);
  write(one("#yr"), month * 12);
  parts.forEach((button) => write(one("em", button), price(button.dataset.key)));
  sizes.forEach((button, i) => button.setAttribute("aria-pressed", String(i === size)));
  cells.forEach((cell) => cell.classList.toggle("on", cell.cellIndex === size + 1));
};

sizes.forEach((button, i) =>
  button.addEventListener("click", () => {
    size = i;
    paint();
  }),
);
// 학사(Alt)는 늘 들어간다
parts.slice(1).forEach((button) =>
  button.addEventListener("click", () => {
    button.setAttribute("aria-pressed", String(!chosen(button)));
    paint();
  }),
);
paint();
