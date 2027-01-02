/** 초등 활동지(한국어) */
import { blank, fractionSlot, gap, p, pages, pic, run, sheet, tick, wide } from "./parts.js";

const fraction = (top, bottom) => `$\\dfrac{${top}}{${bottom}}$`;
const TALL = 2.6;
/** 칸에 표시할 분수 */
const BARS = [[3, 4], [2, 5], [5, 6]];

const korean = () => {
  const s = sheet("elementary", "leaf");
  const line = `${s.strong("__________")}`;
  return pages(
    s.head({ unit: "초등 1~2학년 국어 · 흉내 내는 말", title: "비 오는 날의 소리", sub: "소리와 모양을 흉내 내는 말로 나타내요.", art: "rain-head" }),
    s.talk("frog", "생각 열기", "비가 오면 어떤 소리가 나나요? 개구리는 어떻게 뛰나요? 몸으로 흉내 내며 말해 보세요."),
    gap,
    s.step("1", "그림에 어울리는 말을 찾아 써 보세요."),
    s.tag("낱말 주머니", p(run(`폴짝폴짝${wide(4)}주룩주룩${wide(4)}쨍쨍${wide(4)}살랑살랑${wide(4)}둥둥`, { s: 16, c: s.L.ink, b: 1 }), "center")),
    s.boxes(["snd1", "snd2", "snd3", "snd4"].map((art) => pic(art, 128)), [blank(), blank(), blank(), blank()]),
    gap,
    s.step("2", "흉내 내는 말을 넣어 문장을 완성해 보세요."),
    s.boxes([p(run("비가 ", { s: 16 }) + line + run(" 내려요.", { s: 16 })) + p(run("개구리가 ", { s: 16 }) + line + run(" 뛰어요.", { s: 16 })) + p(run("우산이 물 위에 ", { s: 16 }) + line + run(" 떠 있어요.", { s: 16 }))]),
    gap,
    s.step("3", "비 오는 날에 본 것을 그리고, 흉내 내는 말로 써 보세요.", "사진을 넣어도 돼요."),
    s.dashes(blank(5), p(run("내가 본 것", { s: 14, c: s.L.main, b: 1 })) + blank(2) + p(run("흉내 내는 말", { s: 14, c: s.L.main, b: 1 })) + blank(2)),
    gap,
    s.check("스스로 확인", "소리를 흉내 냈어요", "모양을 흉내 냈어요", "문장으로 썼어요")
  );
};

const english = () => {
  const s = sheet("elementary", "sky");
  const words = [["apple", "red"], ["banana", "yellow"], ["leafy", "green"], ["fish", "blue"], ["grapes", "purple"]];
  return pages(
    s.head({ unit: "초등 3~4학년 영어 · 색깔", title: "What color is it?", sub: "색깔을 묻고 영어로 답해요.", art: "color-head" }),
    s.talk("bird", "Listen and say", "What color is it? It’s yellow! 나는 무슨 색일까요? 짝과 묻고 답해 보세요."),
    gap,
    s.step("1", "그림의 색을 영어로 써 보세요.", "아래 낱말에서 골라요."),
    s.boxes(words.map(([art]) => pic(art, 90)), words.map(() => p(run(`It’s${wide(1)}`, { s: 15 })))),
    s.tag("낱말 상자", p(run(["blue", "green", "purple", "red", "yellow"].join(wide(5)), { s: 16, c: s.L.ink, b: 1 }), "center")),
    gap,
    s.step("2", "따라 쓰고 뜻을 써 보세요."),
    s.table(["낱말", "따라 쓰기", "뜻"], [["red", "", ""], ["blue", "", ""], ["green", "", ""]], [120, 0, 150]),
    gap,
    s.step("3", "친구에게 묻고 표를 채워 보세요.", "What color do you like?"),
    s.table(["이름", "I like ...", "그 색의 물건"], [["", "", ""], ["", "", ""], ["", "", ""]], [150, 0, 0]),
    gap,
    s.check("스스로 확인", "색깔을 말해요", "묻고 답해요", "낱말을 써요")
  );
};

const math = () => {
  const s = sheet("elementary", "tomato");
  const pair = (a, b, c, d) => p(`${tick}${wide(1)}${fraction(a, b)}${wide(8)}${tick}${wide(1)}${fraction(c, d)}`, "center", TALL);
  return pages(
    s.head({ unit: "초등 3~4학년 수학 · 분수", title: "피자를 똑같이 나누어요", sub: "전체를 똑같이 나눈 것 가운데 몇인지 분수로 나타내요.", art: "frac-head" }),
    s.talk("chef", "생각 열기", "피자 한 판을 똑같이 8조각으로 나누었어요. 그 가운데 3조각을 먹었어요. 남은 피자는 전체의 얼마일까요?"),
    gap,
    s.boxes(
      [{ h: pic("frac-pizza", 112), w: 150, pad: 4, tall: 2 }, p(run("먹은 피자는 전체의 얼마인가요?", { s: 15 })), { h: fractionSlot(), w: 110, pad: 4 }],
      [p(run("남은 피자는 전체의 얼마인가요?", { s: 15 })), { h: fractionSlot(), w: 110, pad: 4 }]
    ),
    gap,
    s.step("1", "색칠한 부분을 분수로 써 보세요."),
    s.boxes(["a", "b", "c", "d"].map((art) => pic(`frac-${art}`, 104)), [1, 2, 3, 4].map(fractionSlot)),
    gap,
    s.step("2", "분수만큼 칸에 표시해 보세요."),
    s.boxes(
      BARS.map(([top, bottom], at) => ({ h: p(fraction(top, bottom), "center", TALL), span: bottom, bg: at % 2 ? undefined : s.L.soft })),
      BARS.flatMap(([, bottom], at) => Array.from({ length: bottom }, () => ({ h: p(tick, "center"), pad: 4, bg: at % 2 ? undefined : s.L.soft })))
    ),
    gap,
    s.step("3", "더 큰 쪽의 네모에 표시하세요.", "왜 그런지 짝에게 말해 보세요."),
    s.boxes([pair(3, 4, 1, 4), pair(2, 5, 4, 5), pair(1, 3, 1, 6)]),
    gap,
    s.check("스스로 확인", "똑같이 나눠요", "분수로 써요", "크기를 견줘요")
  );
};

const social = () => {
  const s = sheet("elementary", "ocean");
  return pages(
    s.head({ unit: "초등 3~4학년 사회 · 우리 고장", title: "우리를 돕는 곳", sub: "공공기관이 하는 일을 알아보고 어디에 부탁할지 골라요.", art: "town-head" }),
    s.talk("kid", "생각 열기", "도서관에서는 왜 돈을 내지 않을까요? 모두를 위해 일하는 곳을 공공기관이라고 해요."),
    gap,
    s.step("1", "그림을 보고 이름과 하는 일을 써 보세요.", "소방서, 도서관, 보건소, 우체국"),
    s.boxes(
      [1, 2, 3, 4].map((n) => pic(`place${n}`, 78)),
      Array.from({ length: 4 }, () => p(run(`이름${wide(1)}`, { s: 13, c: s.L.dim }))),
      Array.from({ length: 4 }, () => p(run("하는 일", { s: 13, c: s.L.dim })) + blank())
    ),
    gap,
    s.step("2", "이럴 때는 어디로 갈까요?"),
    s.table(["이런 일이 생겼어요", "가야 할 곳", "그렇게 생각한 까닭"], [["독감 예방 주사를 맞고 싶어요", "", ""], ["할머니께 선물을 보내고 싶어요", "", ""], ["공룡 책을 더 읽고 싶어요", "", ""]], [226, 130, 0]),
    gap,
    s.step("3", "우리 고장에 더 있으면 좋겠다고 생각하는 곳을 그려 보세요.", "사진을 넣어도 돼요."),
    s.dashes(blank(3), p(run(`이름${wide(1)}`, { s: 14, c: s.L.main, b: 1 })) + p(run("하는 일", { s: 14, c: s.L.main, b: 1 })) + blank(1)),
    gap,
    s.check("스스로 확인", "이름을 알아요", "하는 일을 알아요", "어디로 갈지 골라요")
  );
};

const science = () => {
  const s = sheet("elementary", "leaf");
  return pages(
    s.head({ unit: "초등 3~4학년 과학 · 식물의 한살이", title: "강낭콩이 자라요", sub: "씨앗이 자라 다시 씨앗을 맺을 때까지 살펴봐요.", art: "bean-head" }),
    s.talk("bean", "생각 열기", "나는 강낭콩이에요! 화분에 심고 물을 주면 어떤 일이 일어날까요? 자라는 데 무엇이 필요할까요?"),
    gap,
    s.step("1", "자라는 차례를 보고 빈칸을 채워 보세요."),
    s.boxes(
      [1, 2, 3, 4, 5].map((at) => pic(`bean${at}`, 104)),
      ["씨앗", "", "잎과 줄기", "", "꼬투리"].map((name) => (name ? p(run(name, { s: 14, b: 1, c: s.L.ink }), "center") : p("", "center")))
    ),
    gap,
    s.step("2", "내 강낭콩을 관찰해 적어 보세요.", "같은 곳에서, 같은 때에 재요."),
    s.table(["날짜", "키(cm)", "잎의 수", "새로 달라진 점"], [["", "", "", ""], ["", "", "", ""], ["", "", "", ""], ["", "", "", ""]], [110, 90, 90, 0]),
    gap,
    s.step("3", "물을 주지 않으면 어떻게 될지 예상하고, 알아볼 방법을 써 보세요."),
    s.boxes([p(run("내 예상", { s: 14, c: s.L.main, b: 1 })) + blank(2), p(run("같게 할 것", { s: 14, c: s.L.main, b: 1 })) + blank(2), p(run("다르게 할 것", { s: 14, c: s.L.main, b: 1 })) + blank(2)]),
    gap,
    s.check("스스로 확인", "차례를 말해요", "꾸준히 관찰해요", "실험을 계획해요")
  );
};

const frame = () => {
  const s = sheet("elementary", "sky");
  return pages(
    s.head({ unit: "초등 ○학년 · 단원 이름", title: "활동지 제목", sub: "오늘 배울 것을 한 문장으로 적어요.", art: "blank-e" }),
    s.talk("bird", "생각 열기", "학생에게 던질 첫 물음을 적어 주세요."),
    gap,
    s.step("1", "첫 번째 활동", "도움말"),
    s.boxes([blank(4), blank(4)]),
    gap,
    s.step("2", "두 번째 활동"),
    s.table(["보기", "내 답", "까닭"], [["", "", ""], ["", "", ""], ["", "", ""]]),
    gap,
    s.step("3", "그리고 써 보세요."),
    s.dashes(blank(6), blank(6)),
    gap,
    s.check("스스로 확인", "할 수 있어요", "설명할 수 있어요", "더 알고 싶어요")
  );
};

export const ELEMENTARY = [
  { file: "elementary-korean", title: "비 오는 날의 소리 (초등 국어)", description: "흉내 내는 말을 찾고 문장과 그림으로 나타냅니다.", make: korean },
  { file: "elementary-english", title: "What color is it? (초등 영어)", description: "색깔을 묻고 답하며 낱말을 익힙니다.", make: english },
  { file: "elementary-math", title: "피자를 똑같이 나누어요 (초등 수학)", description: "그림으로 분수를 쓰고 크기를 견줍니다.", make: math },
  { file: "elementary-social", title: "우리를 돕는 곳 (초등 사회)", description: "공공기관의 이름과 하는 일을 알아봅니다.", make: social },
  { file: "elementary-science", title: "강낭콩이 자라요 (초등 과학)", description: "한살이의 차례를 알고 관찰 기록을 남깁니다.", make: science },
  { file: "elementary-blank", title: "빈 활동지 (초등)", description: "초등 디자인에 선생님의 내용을 채웁니다.", make: frame },
];
