/** 첫 페이지: Alt, Shift, Ctrl 순서로 화면을 보여 준다. 시연 자료는 만들 때 문서에 담는다(build.js). */
import { newFilm, unpackScreens } from "../src/components/screenDemo/screens";
import { startPlayer } from "../src/components/screenDemo/player";
import { isPaused, joinStage } from "../src/components/screenDemo/stage";
import type { Film } from "../src/components/screenDemo/film";
import screens from "altsis:screens";
import { startRibbon } from "./ribbon";
import { every, one, startSite } from "./site";

const TOAST_MS = 2300;
const HOLD: Record<string, string> = { Alt: "alt", Shift: "shift", Control: "ctrl" };

type TSaid = { at: number; text: string }[];
/** 「3.5 수강 신청 완료; 7.5 …」 → 그 시각에 띄울 알림 */
const readSay = (say = ""): TSaid =>
  say
    .split(";")
    .map((part) => /^\s*([\d.]+)\s+(.+?)\s*$/.exec(part))
    .filter(Boolean)
    .map((match) => ({ at: Number(match![1]), text: match![2] }));

const newToast = (box: HTMLElement | null) => {
  let timer = 0;
  let said = 0;
  let before = 0;
  const hide = () => box?.classList.remove("on");
  return {
    hide,
    tick: (time: number, say: TSaid) => {
      if (time < before) said = 0;
      before = time;
      if (!box || said >= say.length || time < say[said].at) return;
      one("span", box)!.textContent = say[said].text;
      said += 1;
      if (isPaused()) return;
      box.classList.add("on");
      window.clearTimeout(timer);
      timer = window.setTimeout(hide, TOAST_MS);
    },
  };
};

const fill = (box: Element | null | undefined, part: number) => {
  const bar = box && one(".pg", box);
  if (bar) bar.style.transform = `scaleX(${Math.min(1, part)})`;
};

/** 멈춘 그림 위에 캔버스를 얹는다. 첫 장면을 그리기 전까지는 그림이 보인다 */
const canvasIn = (box: Element) => {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  box.appendChild(canvas);
  return canvas;
};

/** 맨 위: 키 셋과 그 키의 시연들 */
const startShowcase = (film: Film, light: (key: string) => void) => {
  const keys = every<HTMLButtonElement>("#keys button");
  const bars = every(".format-bar");
  const caption = one("#cap");
  const toast = newToast(one(".t-hero"));
  const chips = bars.flatMap((bar) => every(".chip", bar));
  let now = 0;
  let say: TSaid = [];
  const stage = one("#stage")!;
  const player = startPlayer(canvasIn(stage), film, chips[0].dataset.scene!, {
    onTick: (time, length) => {
      fill(chips[now], time / length);
      toast.tick(time, say);
    },
    onEnd: () => go((now + 1) % chips.length),
  });
  function go(next: number) {
    fill(chips[now], 0);
    now = next;
    const chip = chips[now];
    const key = chip.parentElement!.dataset.key!;
    bars.forEach((bar) => bar.toggleAttribute("hidden", bar.dataset.key !== key));
    keys.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.key === key)));
    chips.forEach((one_, i) => one_.setAttribute("aria-pressed", String(i === now)));
    one("#showcase")!.dataset.key = key;
    if (caption) caption.textContent = chip.dataset.caption || "";
    say = readSay(chip.dataset.say);
    toast.hide();
    light(key);
    player.play(chip.dataset.scene!);
  }
  const goKey = (key: string) => go(chips.findIndex((chip) => chip.parentElement!.dataset.key === key));
  chips.forEach((chip, i) => chip.addEventListener("click", () => go(i)));
  keys.forEach((button) => button.addEventListener("click", () => goKey(button.dataset.key!)));
  go(0);

  // 자판의 진짜 Alt, Shift, Ctrl을 눌러도 바뀐다
  let shown = false;
  new IntersectionObserver(([entry]) => (shown = entry.isIntersecting)).observe(stage);
  window.addEventListener("keydown", ({ key, repeat }) => {
    if (!HOLD[key] || repeat || !shown) return;
    const button = keys.find(({ dataset }) => dataset.key === HOLD[key]);
    button?.classList.add("down");
    if (button?.getAttribute("aria-pressed") !== "true") goKey(HOLD[key]);
  });
  window.addEventListener("keyup", () => keys.forEach((button) => button.classList.remove("down")));
};

/** 키마다 한 구역: 네모 칸들을 차례로 보여 준다. 휴대폰 화면이 있으면 PC 화면의 시각을 따라간다 */
const startSteps = (film: Film, list: string, wide: string, phone?: string, toastBox?: string) => {
  const box = one(list)!;
  const steps = every(":scope > div", box);
  const toast = newToast(toastBox ? one(toastBox) : null);
  let now = 0;
  const main = startPlayer(canvasIn(one(wide)!), film, steps[0].dataset.scene!, {
    onTick: (time, length) => {
      fill(steps[now], time / length);
      toast.tick(time, readSay(steps[now].dataset.say));
    },
    onEnd: () => go((now + 1) % steps.length),
  });
  const side = phone ? startPlayer(canvasIn(one(phone)!), film, steps[0].dataset.phone!) : null;
  function go(next: number) {
    now = next;
    steps.forEach((step, i) => {
      step.classList.toggle("on", i === now);
      step.setAttribute("aria-pressed", String(i === now));
      fill(step, 0);
    });
    if (box.scrollWidth > box.clientWidth + 9) box.scrollTo({ left: steps[now].offsetLeft - steps[0].offsetLeft, behavior: "smooth" });
    toast.hide();
    main.play(steps[now].dataset.scene!);
    side?.play(steps[now].dataset.phone!);
  }
  steps.forEach((step, i) => {
    step.insertAdjacentHTML("beforeend", '<span class="pg"></span>');
    step.tabIndex = 0;
    step.setAttribute("role", "button");
    step.addEventListener("click", () => go(i));
    step.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      go(i);
    });
  });
  go(0);
};

const start = () => {
  startSite();
  const ribbon = startRibbon(one<HTMLCanvasElement>("#ribbon")!, one<SVGElement>(".weave")!, one("#top")!);
  joinStage(one<HTMLCanvasElement>("#ribbon")!, () => ribbon);
  const film = newFilm(unpackScreens(screens));
  startShowcase(film, ribbon.light);
  startSteps(film, "#f-alt", "#s-alt");
  startSteps(film, "#f-shift", "#s-shift", "#s-phone", ".t-pair");
  startSteps(film, "#f-ctrl", "#s-ctrl");
};

start();
