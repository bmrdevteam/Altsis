import type { TAppSample } from "../../types";

export const story: TAppSample = {
  // 짜임: 펼친 책. 왼쪽 장면 그림, 오른쪽 글과 갈림길
  id: "app-story",
  mode: "site",
  app: true,
  group: "play",
  make: () => ({
    name: "갈림길 이야기",
    side: `<span class="dim" id="found"></span>`,
    data: [
      {
        id: "story",
        title: "장면 (「가는 곳」이 비어 있으면 이야기의 끝입니다)",
        head: ["번호", "제목", "글", "고를 말 1", "가는 곳", "고를 말 2", "가는 곳"],
        rows: [
          ["1", "비 오는 하굣길", "비가 쏟아지는데 우산이 하나뿐이다. 현관 앞에서 아직 말을 나눠 본 적 없는 반 친구가 하늘만 올려다보고 있다.", "같이 쓰자고 말한다", "2", "모르는 척 지나간다", "3"],
          ["2", "우산 하나", "둘이 쓰니 어깨가 반씩 젖는다. 친구가 작은 소리로 말한다. 「나 사실 오늘이 이사 와서 첫날이야.」", "동네를 구경시켜 준다", "4", "집까지 바래다준다", "5"],
          ["3", "젖은 가방", "모퉁이를 돌다 뒤를 보니 친구가 가방을 머리에 이고 뛰어온다. 책이 다 젖을 것 같다.", "멈춰서 기다린다", "2", "그냥 걸어간다", "6"],
          ["4", "비밀 장소", "내가 좋아하는 다리 밑으로 간다. 빗소리가 북소리처럼 울린다. 친구가 휘파람을 분다.", "나도 따라 분다", "7", "가만히 듣는다", "8"],
          ["5", "초인종", "친구네 문 앞. 「잠깐만!」 하고 들어간 친구가 따뜻한 귤 두 개를 들고 나온다. 내일 같이 학교에 가기로 했다.", "", "", "", ""],
          ["6", "빈 의자", "이튿날 친구의 자리가 비어 있다. 감기에 걸렸다고 한다. 나는 우산을 하나 더 챙겨 두기로 한다.", "", "", "", ""],
          ["7", "두 사람의 노래", "음이 자꾸 틀려 둘 다 웃음이 터진다. 그날부터 비가 오면 우리는 다리 밑에서 만난다.", "", "", "", ""],
          ["8", "듣는 사람", "휘파람이 끝나자 친구가 말한다. 「끝까지 들어 준 사람은 네가 처음이야.」 비가 그쳐 있었다.", "", "", "", ""],
        ],
      },
    ],
    html: `<section class="book tile">
<div class="scene" id="scene" aria-hidden="true">
<i></i>
<i></i>
<i></i>
<b class="title" id="no"></b>
</div>
<div class="page">
<h2 id="name"></h2>
<p class="words" id="words" aria-live="polite"></p>
<div class="stack" id="ways"></div>
</div>
</section>
<ol class="row mid path" id="path" aria-label="지나온 길"></ol>`,
    foot: "지나온 길을 누르면 그 장면으로 돌아가 다른 길을 고를 수 있습니다.",
    css: `
main { align-content: center; }
.book { display: grid; grid-template-columns: 1fr 1.15fr; padding: 0; overflow: hidden; min-height: 500px; }
.scene { position: relative; overflow: hidden; min-height: 220px; background: var(--s1); transition: background .6s; }
.scene i { position: absolute; transition: all .8s cubic-bezier(.3, .9, .3, 1); }
.scene i:nth-child(1) { width: 34%; aspect-ratio: 1; left: var(--x); top: 14%; border-radius: 50%; background: var(--s2); }
.scene i:nth-child(2) { inset: auto -20% -12% -20%; height: var(--h); border-radius: 50% 50% 0 0; background: var(--s3); }
.scene i:nth-child(3) { inset: auto 24% -30% -34%; height: calc(var(--h) * 1.1); border-radius: 50% 50% 0 0; background: var(--s4); }
.scene b { position: absolute; right: 22px; top: 12px; font-size: 54px; color: var(--ts); }
.page { display: grid; align-content: center; gap: 22px; padding: clamp(22px, 4.4vw, 64px); }
.page h2 { font-size: clamp(27px, 3.6vw, 46px); } .words { font-size: clamp(18px, 1.7vw, 22px); line-height: 1.9; }
.way { display: flex; justify-content: space-between; gap: 14px; min-height: 58px; padding: 14px 22px; border: 2px solid var(--line); border-radius: min(var(--round), 16px); background: var(--soft); color: var(--ink); font-weight: 700; text-align: left; } .way::after { content: "→"; } .way:hover { border-color: var(--site); }
.path li:not(:last-child)::after { content: "·"; margin-left: 10px; } .path button { min-height: 44px; padding: 4px 6px; border: 0; background: none; font-weight: 700; text-decoration: underline; text-underline-offset: 5px; }
@media (max-width: 760px) { .book { grid-template-columns: 1fr; } }`,
    script: `
const pages = new Map(rowsOf("story").map(([no, name, words, ...rest]) => [no, { no, name, words, ways: [rest.slice(0, 2), rest.slice(2, 4)].filter(([say, to]) => say && to) }]));
const ends = [...pages.values()].filter(({ ways }) => !ways.length).length, found = new Set(), first = [...pages.keys()][0];
let path = [first];
const show = () => {
  const { no, name, words, ways } = pages.get(path.at(-1)) || pages.get(first);
  const turn = [...pages.keys()].indexOf(no), scene = $("#scene").style;
  [1, 2, 3, 4].forEach((n) => scene.setProperty("--s" + n, "var(--c" + (((turn + n - 1) % 4) + 1) + ")"));
  scene.setProperty("--ts", "var(--t" + ((turn % 4) + 1) + ")");
  scene.setProperty("--x", 8 + ((turn * 23) % 56) + "%");
  scene.setProperty("--h", 34 + ((turn * 17) % 26) + "%");
  $("#no").textContent = no;
  $("#name").textContent = name;
  $("#words").textContent = words;
  if (!ways.length) found.add(no);
  $("#found").textContent = "찾은 끝 " + found.size + " / " + ends;
  const buttons = ways.map(([say, to]) => { const way = make("button", "way", say); way.onclick = () => { path.push(to); show(); }; return way; });
  if (!buttons.length) { const again = make("button", "btn", found.size < ends ? "끝! 다른 길도 가 볼까요?" : "모든 끝을 찾았어요. 처음부터 다시"); again.onclick = () => { path = [first]; show(); }; buttons.push(again); }
  $("#ways").replaceChildren(...buttons);
  $("#path").replaceChildren(...path.map((step, i) => { const item = make("li"), link = make("button", "", (pages.get(step) || { name: step }).name); link.onclick = () => { path = path.slice(0, i + 1); show(); }; item.append(link); return item; }));
};
show();`,
  }),
};
