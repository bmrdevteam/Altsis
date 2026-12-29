/** 첫 페이지와 도입 문서가 함께 쓰는 것. 화면에 보이는 글은 모두 html에 적고, 여기에는 두지 않는다(홈페이지 편집기에서 고칠 수 있게). */
import { isPaused, onPause, setPaused } from "../src/components/screenDemo/stage";

export const one = <T extends Element = HTMLElement>(query: string, root: ParentNode = document) => root.querySelector<T>(query);
export const every = <T extends Element = HTMLElement>(query: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T>(query));

const PLAY = '<svg viewBox="0 0 16 16"><path d="M4 2l10 6-10 6z"/></svg>';
const PAUSE = '<svg viewBox="0 0 16 16"><path d="M3 2h4v12H3zM9 2h4v12H9z"/></svg>';

/** 보이는 칸이 나타나게 하고, 움직임을 멈추는 단추를 잇는다 */
export const startSite = () => {
  document.documentElement.classList.add("js");
  const seen = new IntersectionObserver(
    (entries) =>
      entries.forEach(({ isIntersecting, target }) => {
        if (!isIntersecting) return;
        target.classList.add("in");
        seen.unobserve(target);
      }),
    { threshold: 0.04 },
  );
  every(".reveal").forEach((box) => seen.observe(box));

  const stops = every(".stop");
  const show = () =>
    stops.forEach((button) => {
      button.innerHTML = isPaused() ? PLAY : PAUSE;
      button.setAttribute("aria-label", button.dataset[isPaused() ? "play" : "pause"] || "");
    });
  stops.forEach((button) => button.addEventListener("click", () => setPaused(!isPaused())));
  onPause(show);
  show();
};
