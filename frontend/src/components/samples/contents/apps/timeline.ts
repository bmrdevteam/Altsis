import type { TAppSample } from "../../types";

export const timeline: TAppSample = {
  // 짜임: 옆으로 흐르는 줄, 위아래로 엇갈린 사건
  id: "app-timeline",
  mode: "site",
  app: true,
  group: "study",
  make: () => ({
    name: "우리 역사 연표",
    side: `<span class="row" id="kinds" role="group" aria-label="갈래 고르기"></span>`,
    data: [
      {
        id: "events",
        title: "사건 (해의 차례대로 적습니다)",
        head: ["해", "갈래", "이름", "설명"],
        rows: [
          ["1377", "문화", "직지 인쇄", "청주 흥덕사에서 금속 활자로 『직지』를 찍었다. 지금 남아 있는 금속 활자 책 가운데 가장 오래되었다."],
          ["1392", "나라", "조선 건국", "이성계가 새 나라를 세우고, 두 해 뒤 한양으로 도읍을 옮겼다."],
          ["1441", "과학", "측우기", "빗물의 양을 재는 기구를 만들어, 지방마다 같은 방법으로 비를 재게 했다."],
          ["1446", "문화", "훈민정음 반포", "세종이 백성이 쉽게 익힐 글자를 만들어 널리 알렸다."],
          ["1592", "나라", "임진왜란", "일본이 쳐들어와 일곱 해 동안 전쟁이 이어졌다. 의병과 수군이 크게 맞섰다."],
          ["1610", "과학", "동의보감 완성", "허준이 여러 의학책을 모아 정리했다. 세 해 뒤 책으로 나왔다."],
          ["1796", "과학", "수원 화성 완공", "거중기 같은 기구를 써서 성을 쌓고, 그 과정을 책으로 자세히 남겼다."],
          ["1861", "과학", "대동여지도", "김정호가 우리 땅을 22첩으로 접어 볼 수 있는 큰 지도로 펴냈다."],
          ["1894", "나라", "동학 농민 운동", "농민들이 잘못된 정치를 바로잡고 외세를 물리치자고 일어섰다."],
          ["1919", "나라", "3·1 운동", "온 나라에서 독립을 외쳤다. 그해 4월 대한민국 임시 정부가 세워졌다."],
          ["1945", "나라", "광복", "8월 15일, 서른다섯 해의 식민 지배에서 벗어났다."],
        ],
      },
    ],
    html: `<section class="river" id="river" tabindex="0" aria-label="연표, 옆으로 넘깁니다">
<ol id="line"></ol>
</section>
<section class="tile look">
<p class="title year" id="year"></p>
<div class="stack">
<h2 id="name"></h2>
<p id="text" aria-live="polite"></p>
</div>
<div class="row">
<button class="btn sub" id="prev">이전</button>
<button class="btn" id="next">다음</button>
</div>
</section>`,
    foot: "사건을 누르거나 「다음」으로 넘깁니다. 줄 위의 숫자는 앞 사건에서 지난 햇수입니다.",
    css: `
main { grid-template-rows: 1fr auto; max-width: none; padding-inline: 0; }
.river { overflow-x: auto; min-height: 380px; } #line { position: relative; display: flex; width: max-content; min-width: 100%; height: 100%; min-height: 380px; padding: 0 max(24px, 6vw); }
#line::before { content: ""; position: absolute; left: 0; right: 0; top: calc(50% - 4px); height: 8px; background: var(--ink); }
#line li { position: relative; display: grid; grid-template-rows: 1fr 1fr; width: 174px; } #line li:nth-child(even) button { grid-row: 2; align-self: start; margin-top: 34px; } #line li:nth-child(odd) button { align-self: end; margin-bottom: 34px; }
#line li::after { content: ""; position: absolute; left: 50%; top: 50%; width: 24px; height: 24px; translate: -50% -50%; border: 5px solid var(--ink); border-radius: 50%; background: var(--bg); } #line [data-on=true]::after { background: var(--site); scale: 1.5; }
#line small { position: absolute; left: 0; top: calc(50% + 10px); translate: -50%; padding: 1px 8px; border-radius: 99px; background: var(--paper); color: var(--ink); font-size: 13px; z-index: 1; }
#line button { width: 196px; margin-inline: -11px; padding: 14px 16px; border: 0; border-radius: min(var(--round), 16px); text-align: left; transition: translate .2s; } #line button b { display: block; font: var(--weight) 30px/1.1 var(--title); } #line button span { font-weight: 700; } #line [data-on=true] button { outline: 4px solid var(--ink); outline-offset: 2px; z-index: 2; } #line [data-off=true] button { opacity: .22; }
.look { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 14px clamp(18px, 4vw, 54px); margin-inline: clamp(14px, 3vw, 36px); min-height: 170px; } .year { font-size: clamp(48px, 8vw, 112px); line-height: 1; color: var(--site); } .look h2 { font-size: clamp(22px, 2.8vw, 34px); }
@media (max-width: 760px) { .look { grid-template-columns: 1fr; } }`,
    script: `
const events = rowsOf("events"), kinds = [...new Set(events.map(([, kind]) => kind))];
let at = 0, only = "";
const items = events.map(([year, kind, name], i) => {
  const item = make("li"), button = make("button", tone(kinds.indexOf(kind)).trim());
  button.append(make("b", "", year), make("span", "", name));
  button.onclick = () => go(i);
  item.append(button);
  const gap = i ? Number(year) - Number(events[i - 1][0]) : 0;
  if (gap > 0) item.append(make("small", "", gap + "년"));
  return item;
});
const shown = (i) => !only || events[i][1] === only;
const go = (i, still) => {
  at = i;
  const [year, kind, name, text] = events[i];
  items.forEach((item, n) => { item.dataset.on = n === i; item.dataset.off = !shown(n); });
  $("#year").textContent = year;
  $("#name").textContent = name + " · " + kind;
  $("#text").textContent = text;
  $("#prev").disabled = !events.slice(0, i).some((_, n) => shown(n));
  $("#next").disabled = !events.some((_, n) => n > i && shown(n));
  if (!still) $("#river").scrollTo({ left: items[i].offsetLeft - $("#river").clientWidth / 2 + 87, behavior: "smooth" });
};
const step = (way) => { for (let i = at + way; events[i]; i += way) if (shown(i)) return go(i); };
$("#prev").onclick = () => step(-1);
$("#next").onclick = () => step(1);
$("#kinds").append(...["", ...kinds].map((kind) => {
  const button = make("button", "chip", kind || "모두");
  button.setAttribute("aria-pressed", kind === only);
  button.onclick = () => { only = kind; $$("#kinds button").forEach((one) => one.setAttribute("aria-pressed", one === button)); go(shown(at) ? at : events.findIndex((_, i) => shown(i))); };
  return button;
}));
addEventListener("keydown", ({ key }) => { if (key === "ArrowRight") step(1); if (key === "ArrowLeft") step(-1); });
$("#line").append(...items);
go(0, true);`,
  }),
};
