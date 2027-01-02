/** 중등 활동지(한국어) */
import { blank, gap, p, pages, pic, run, sheet, tick, wide } from "./parts.js";

const korean = () => {
  const s = sheet("middle", "grape");
  return pages(
    s.head({ unit: "중학교 국어 · 소설 읽기", title: "인물의 마음 따라가기", sub: "말과 행동에서 드러나지 않은 마음을 찾아봅니다.", art: "novel-head" }),
    s.reading(
      [
        ["가", "우산은 하나였다. 현관에 선 지우는 비 오는 운동장을 보다가, 신발 끈을 세 번이나 고쳐 맸다."],
        ["나", "“먼저 가.” 민서가 말했다. 지우는 대답 대신 우산을 폈다. 살 하나가 휘어 있었다."],
        ["다", "둘은 어깨를 반쯤 적시며 걸었다. 어제 일은 아무도 꺼내지 않았다. 민서의 걸음이 조금 느려졌다."],
        ["라", "갈림길에서 지우가 우산을 내밀었다. “내일 줘.” 그러고는 빗속으로 뛰었다. 뛰면서 웃고 있었다."],
      ],
      "읽기 길잡이",
      ["같은 행동을 되풀이하는 까닭은 무엇일까요?", "‘어제 일’은 무엇이었을지 상상해 보세요."]
    ),
    gap,
    s.step("1", "행동에 숨은 마음을 찾아 써 봅시다."),
    s.table(["지우의 행동", "그때의 마음", "그렇게 생각한 까닭"], [["신발 끈을 세 번 고쳐 맸다", "", ""], ["대답 대신 우산을 폈다", "", ""], ["“내일 줘.”라고 말했다", "", ""]], [196, 160, 0]),
    gap,
    s.step("2", "지우의 마음이 어떻게 바뀌었는지 선으로 나타내 봅시다.", "사진으로 바꿔 넣어도 됩니다."),
    s.boxes([{ h: pic("mood", 500), pad: 5 }]),
    gap,
    s.step("3", "민서가 되어 그날 밤의 일기를 두 문장으로 써 봅시다."),
    s.lines(2)
  );
};

const english = () => {
  const s = sheet("middle", "ocean");
  return pages(
    s.head({ unit: "중학교 영어 · 지난 일 말하기", title: "My Weekend", sub: "지난 주말에 한 일을 읽고, 내 주말을 씁니다.", art: "week-head" }),
    s.reading(
      [
        ["", "Last Saturday I got up late and made pancakes with my brother. They looked terrible, but they tasted great."],
        ["", "In the evening we watched a movie at home. I fell asleep before the end."],
        ["", "On Sunday I went to the river and took photos of birds. I didn’t finish my homework, so I did it at night. What did you do?"],
      ],
      "Words",
      ["<strong>terrible</strong> 형편없는", "<strong>fall asleep</strong> 잠들다", "<strong>before the end</strong> 끝나기 전에"]
    ),
    gap,
    s.step("1", "한 일을 차례에 맞게 적어 봅시다."),
    s.boxes([{ h: pic("timeline", 520), pad: 2, span: 3 }], [blank(1), blank(1), blank(1)]),
    gap,
    s.step("2", "지난 일을 나타내는 꼴을 찾아 써 봅시다."),
    s.table(["지금", "지난 일", "지금", "지난 일"], [["make", "", "watch", ""], ["go", "", "take", ""], ["look", "", "do", ""]], [110, 0, 110, 0]),
    gap,
    s.step("3", "내 주말을 세 문장으로 써 봅시다.", "한 문장에는 didn’t를 넣어요."),
    s.lines(3),
    gap,
    s.check("돌아보기", "차례를 알 수 있다", "지난 꼴을 쓸 수 있다", "내 이야기를 쓸 수 있다")
  );
};

const math = () => {
  const s = sheet("middle", "clay");
  return pages(
    s.head({ unit: "중학교 수학 · 일차방정식", title: "저울로 푸는 방정식", sub: "양쪽에서 똑같이 덜어 내면 저울은 기울지 않습니다.", art: "scale-head" }),
    s.tag("핵심 정리", p(run("등식의 양변에 같은 수를 더하거나 빼거나 곱하거나, 0이 아닌 같은 수로 나누어도 등식은 성립한다.", { s: 15, c: s.L.ink }))),
    gap,
    s.step("1", "저울을 식으로 나타내고 x의 값을 구해 봅시다."),
    s.boxes(
      [pic("scale1", 280), pic("scale2", 280)],
      [1, 2].map(() => p(s.strong("식") + run("  ________________", { s: 15 })) + p(s.strong("덜어 낸 것") + run("  ________________", { s: 15 })) + p("$x=$" + run(" ________", { s: 15 })))
    ),
    gap,
    s.step("2", "풀이의 빈칸을 채워 봅시다."),
    s.boxes([p("$3x-4=11$") + p("$3x=11+{}$ ____") + p("$3x=$ ____") + p("$x=$ ____"), p("$5x+2=2x+14$") + p("$5x-{}$ ____ $=14-2$") + p("____ $x=12$") + p("$x=$ ____")]),
    gap,
    s.step("3", "이야기를 방정식으로 바꾸어 풀어 봅시다."),
    s.boxes([p(run("공책 3권과 800원짜리 펜 한 자루를 샀더니 5,300원이었다. 공책 한 권은 얼마인가?", { s: 15, c: s.L.ink })) + blank(3)]),
    gap,
    s.check("돌아보기", "식으로 나타낼 수 있다", "풀이를 설명할 수 있다", "답을 확인할 수 있다")
  );
};

const social = () => {
  const s = sheet("middle", "pine");
  const ask = (text) => p(run(text, { s: 14, c: s.L.ink }));
  return pages(
    s.head({ unit: "중학교 사회 · 지도 읽기", title: "등고선으로 산을 읽어요", sub: "평평한 지도에서 땅의 높낮이를 찾아냅니다.", art: "map-head" }),
    s.tag("낱말 풀이", p(run("<strong>등고선</strong> 바다에서 잰 높이가 같은 곳을 이은 선", { s: 14, c: s.L.ink })) + p(run("<strong>단면도</strong> 땅을 세로로 자른 듯이 그린 그림", { s: 14, c: s.L.ink }))),
    gap,
    s.step("1", "지도를 보고 답해 봅시다."),
    s.boxes([
      { h: pic("contour", 276), pad: 5, w: 300 },
      { h: ask("① 가장 안쪽 등고선의 높이는 몇 m입니까?") + p("______________ m") + ask("② 이웃한 등고선은 높이가 얼마씩 다릅니까?") + p("______________ m") + ask("③ 등고선이 촘촘한 곳은 기울기가 어떻습니까?") + blank(), v: "top" },
    ]),
    gap,
    s.step("2", "A에서 B까지 자른 모습을 그려 봅시다.", "종이에 그렸으면 사진으로 바꿔 넣어요."),
    s.boxes([{ h: pic("profile", 600), pad: 5 }]),
    gap,
    s.step("3", "A와 B 가운데 어느 쪽에서 오르고 싶습니까?", "까닭을 등고선으로 설명해 봅시다."),
    s.lines(2),
    gap,
    s.check("돌아보기", "높이를 읽을 수 있다", "기울기를 견줄 수 있다", "단면도를 그릴 수 있다")
  );
};

/** 하나를 누른다 */
const FLOAT = `${tick} 뜬다${wide(2)}${tick} 가라앉는다`;

const science = () => {
  const s = sheet("middle", "sky");
  return pages(
    s.head({ unit: "중학교 과학 · 물질의 특성", title: "뜰까, 가라앉을까?", sub: "질량과 부피를 재어 밀도를 구하고 견줍니다.", art: "density-head" }),
    s.tag("핵심 정리", p(run("밀도는 부피 1 cm³의 질량이다.  ", { s: 15, c: s.L.ink }) + "$\\text{밀도}=\\dfrac{\\text{질량}}{\\text{부피}}$", "left", 2.4)),
    gap,
    s.step("1", "예상하기", "크기가 같은 두 물체를 물에 넣었습니다."),
    s.boxes([{ h: pic("density", 240), pad: 4, w: 264 }, p(run("A와 B 가운데 어느 쪽이 더 무거울까요?", { s: 14, c: s.L.ink })) + blank(1) + p(run("그렇게 생각한 까닭", { s: 14, c: s.L.ink })) + blank(2)]),
    gap,
    s.step("2", "밀도를 구해 봅시다.", "물의 밀도는 1.0 g/cm³입니다. 표의 값은 예로 든 것입니다."),
    s.table(["물체", "질량(g)", "부피(cm³)", "밀도(g/cm³)", "물에서"], [["나무 도막", "14", "20", "", FLOAT], ["고무 마개", "24", "20", "", FLOAT], ["금속 추", "54", "20", "", FLOAT]], [100, 80, 90, 0, 190]),
    gap,
    s.step("3", "그래프로 견주어 봅시다.", "세 물체를 점으로 찍고 원점과 이어요. 사진으로 바꿔 넣어도 됩니다."),
    s.boxes([{ h: pic("mv", 290), pad: 5, w: 312 }, p(run("기울기가 가장 큰 물체는?", { s: 14, c: s.L.ink })) + blank(1) + p(run("기울기는 무엇을 뜻할까요?", { s: 14, c: s.L.ink })) + blank(2)]),
    gap,
    s.check("돌아보기", "밀도를 구할 수 있다", "뜨는 까닭을 말할 수 있다", "그래프를 읽을 수 있다")
  );
};

const frame = () => {
  const s = sheet("middle", "ocean");
  return pages(
    s.head({ unit: "중학교 과목 · 단원 이름", title: "활동지 제목", sub: "이 활동에서 할 것을 한 문장으로 적습니다.", art: "blank-m" }),
    s.reading([["", "지문이나 자료를 여기에 적습니다."], ["", ""], ["", ""]], "낱말 풀이", ["<strong>낱말</strong> 뜻"]),
    gap,
    s.step("1", "찾아보기", "도움말"),
    s.table(["찾은 것", "근거", "내 생각"], [["", "", ""], ["", "", ""], ["", "", ""]]),
    gap,
    s.step("2", "견주어 보기"),
    s.boxes([blank(4), blank(4)]),
    gap,
    s.step("3", "내 말로 정리하기"),
    s.lines(3),
    gap,
    s.check("돌아보기", "찾을 수 있다", "견줄 수 있다", "설명할 수 있다")
  );
};

export const MIDDLE = [
  { file: "middle-korean", title: "인물의 마음 따라가기 (중등 국어)", description: "짧은 이야기를 읽고 행동에 숨은 마음을 찾습니다.", make: korean },
  { file: "middle-english", title: "My Weekend (중등 영어)", description: "지난 일을 읽고 내 주말을 영어로 씁니다.", make: english },
  { file: "middle-math", title: "저울로 푸는 방정식 (중등 수학)", description: "저울 그림으로 일차방정식의 풀이를 익힙니다.", make: math },
  { file: "middle-social", title: "등고선으로 산을 읽어요 (중등 사회)", description: "등고선에서 높이와 기울기를 읽고 단면도를 그립니다.", make: social },
  { file: "middle-science", title: "뜰까, 가라앉을까? (중등 과학)", description: "질량과 부피로 밀도를 구하고 그래프로 견줍니다.", make: science },
  { file: "middle-blank", title: "빈 활동지 (중등)", description: "중등 디자인에 선생님의 내용을 채웁니다.", make: frame },
];
