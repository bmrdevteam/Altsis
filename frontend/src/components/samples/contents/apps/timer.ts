import type { TAppSample } from "../../types";

export const timer: TAppSample = {
  // 짜임: 화면 가득한 시계. 바탕의 물이 시간만큼 줄고, 아래에 단계가 길이대로 놓인다
  id: "app-timer",
  mode: "site",
  app: true,
  group: "run",
  make: () => ({
    name: "수업 흐름 타이머",
    side: `<span class="dim" id="whole"></span>`,
    data: [
      {
        id: "steps",
        title: "수업 단계",
        head: ["단계", "분", "할 일"],
        rows: [
          ["여는 이야기", "5", "사진을 보고 궁금한 것 한 가지 적기"],
          ["혼자 생각", "3", "내 생각을 공책에 적기"],
          ["모둠 나눔", "12", "서로 다른 의견 두 가지 찾기"],
          ["함께 정리", "15", "모둠마다 1분씩 발표하기"],
          ["돌아보기", "5", "오늘 알게 된 것 한 문장으로 쓰기"],
        ],
      },
    ],
    html: `<section class="tile sea">
<i id="water"></i>
<p class="title step" id="name"></p>
<p class="title clock" id="clock" role="timer"></p>
<p class="todo" id="todo" aria-live="polite"></p>
<div class="row mid">
<button class="btn" id="go">시작</button>
<button class="btn sub" id="more">1분 더</button>
<button class="btn sub" id="skip">다음 단계</button>
<button class="btn sub" id="zero">처음부터</button>
</div>
</section>
<ol class="track" id="track"></ol>`,
    foot: "단계를 누르면 그 단계로 갑니다. 한 단계가 끝나면 소리로 알리고 다음 단계로 넘어갑니다.",
    css: `
main { grid-template-rows: 1fr auto; max-width: none; }
.sea { position: relative; overflow: hidden; display: grid; align-content: center; justify-items: center; gap: 10px; min-height: 420px; text-align: center; }
.sea > * { position: relative; }
.sea #water { position: absolute; inset: auto 0 0; height: 100%; background: color-mix(in srgb, var(--site) 17%, var(--paper)); transition: height .4s linear; }
.step { font-size: clamp(24px, 3.4vw, 40px); color: var(--ink); }
.clock { font-size: clamp(88px, 21vw, 260px); line-height: 1; font-variant-numeric: tabular-nums; letter-spacing: -.03em; color: var(--ink); }
.todo { margin-bottom: 16px; font-size: clamp(18px, 2.2vw, 26px); color: var(--ink); }
.sea[data-near=true] .clock { color: var(--site); }
.track { display: flex; gap: 6px; }
.track button { position: relative; overflow: hidden; width: 100%; min-height: 72px; padding: 10px 12px; border: 0; border-radius: min(var(--round), 14px); text-align: left; line-height: 1.35; }
.track li { min-width: 0; } .track b { display: block; }
.track [data-state=done] { opacity: .45; } .track [data-state=now] { outline: 4px solid var(--ink); outline-offset: 2px; }
@media (max-width: 720px) { .track { display: grid; } .track button { min-height: 48px; } .track b { display: inline; margin-right: 8px; } }`,
    script: `
const steps = rowsOf("steps").map(([name, minutes, todo]) => ({ name, todo, length: Math.max(0.1, Number(minutes) || 5) * 60 }));
let at = 0, left = steps[0].length, total = left, end = 0, timer = 0;
const two = (n) => String(n).padStart(2, "0");
const paint = () => {
  const seconds = Math.ceil(left);
  $("#name").textContent = steps[at].name;
  $("#todo").textContent = steps[at].todo || "";
  $("#clock").textContent = two(Math.floor(seconds / 60)) + ":" + two(seconds % 60);
  $("#water").style.height = (left / total) * 100 + "%";
  $(".sea").dataset.near = !!timer && left <= 30;
  $("#go").textContent = timer ? "멈추기" : left < total ? "이어 하기" : "시작";
  $("#skip").disabled = at === steps.length - 1;
  $$("#track button").forEach((button, i) => { button.dataset.state = i < at ? "done" : i === at ? "now" : "next"; });
};
const stop = () => { clearInterval(timer); timer = 0; };
const run = () => { stop(); end = Date.now() + left * 1000; timer = setInterval(tick, 200); };
const goto = (next, keep) => { stop(); at = next; total = left = steps[at].length; if (keep) run(); paint(); };
const tick = () => {
  left = Math.max(0, (end - Date.now()) / 1000);
  if (left) return paint();
  if (at < steps.length - 1) { ring(660, 880); return goto(at + 1, true); }
  stop();
  ring(880, 660, 880, 1100);
  paint();
  $("#todo").textContent = "모두 마쳤어요. 수고했습니다!";
};
$("#go").onclick = () => { if (timer) { tick(); stop(); } else { if (!left) goto(0); run(); } paint(); };
$("#more").onclick = () => { left += 60; total = Math.max(total, left); if (timer) run(); paint(); };
$("#skip").onclick = () => goto(at + 1, !!timer);
$("#zero").onclick = () => goto(0);
$("#track").append(...steps.map((step, i) => {
  const item = make("li"), button = make("button", tone(i).trim());
  item.style.flex = Math.max(step.length, 180) + " 1 0";
  button.append(make("b", "", step.name), make("span", "small", Math.round(step.length / 6) / 10 + "분"));
  button.onclick = () => goto(i, !!timer);
  item.append(button);
  return item;
}));
$("#whole").textContent = "모두 " + Math.round(steps.reduce((sum, step) => sum + step.length, 0) / 60) + "분";
paint();`,
  }),
};
