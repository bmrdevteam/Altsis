/** 고등 활동지(한국어) */
import { blank, gap, p, pages, pic, run, sheet, wide } from "./parts.js";

const korean = () => {
  const s = sheet("high", "plum");
  return pages(
    s.head({ unit: "고등학교 국어 · 논증 읽기", title: "주장은 근거 위에 선다", sub: "글의 주장과 근거를 가려내고 반론을 씁니다.", art: "argue-head" }),
    s.reading(
      [
        ["1", "우리 학교 도서관은 오후 다섯 시에 문을 닫는다. 나는 시험 기간만이라도 아홉 시까지 열어야 한다고 생각한다."],
        ["2", "집에 조용한 자리가 없는 학생이 있다. 학생회가 물은 200명 가운데 74명이 그렇게 답했다. 도서관은 그들에게 유일한 책상이다."],
        ["3", "전기료와 안전을 걱정하는 목소리도 있다. 맞는 걱정이다. 그러나 한 층만 열고 교사와 학부모가 번갈아 지키면 비용과 위험을 함께 줄일 수 있다."],
      ],
      "읽기 길잡이",
      ["주장에 밑줄을, 근거에 물결줄을 그어 보세요.", "지어낸 학생 글입니다. 조사의 수도 지어낸 것입니다."]
    ),
    gap,
    s.step("1", "논증의 뼈대를 세워 봅시다."),
    s.table(["주장", "근거", "예상한 반론과 답"], [[3, 3, 3]]),
    gap,
    s.step("2", "근거를 따져 봅시다."),
    s.table(["물음", "내 판단", "까닭"], [["주장과 이어지는 근거인가?", "", ""], ["조사를 믿을 만한가?", "", ""], ["빠진 근거가 있는가?", "", ""]], [210, 110, 0]),
    gap,
    s.step("3", "반대하는 처지에서 한 문단을 써 봅시다.", "글쓴이의 답까지 살펴서 씁니다."),
    s.lines(3)
  );
};

const english = () => {
  const s = sheet("high", "ocean");
  return pages(
    s.head({ unit: "고등학교 영어 · 요지와 요약", title: "The Umbrella Library", sub: "글의 흐름을 잡고 한 문장으로 요약합니다.", art: "umbrella-head" }),
    s.reading(
      [
        ["1", "Near the gate of our school stands a wooden box with twelve umbrellas. Nobody guards it. A small sign says, “Take one. Bring it back.”"],
        ["2", "In the first month, five umbrellas disappeared. The student council almost closed the box. Instead, they wrote the borrower’s story on each handle: a wet morning, a job interview, a grandmother’s visit."],
        ["3", "After that, people began to return them, and some even added new ones. The box now holds nineteen. Perhaps we take better care of things when we can see the people behind them."],
      ],
      "Words",
      ["<strong>guard</strong> 지키다", "<strong>council</strong> 회의, 학생회", "<strong>instead</strong> 그 대신에", "<strong>handle</strong> 손잡이"]
    ),
    gap,
    s.step("1", "문단마다 한 일을 우리말로 적어 봅시다."),
    s.table(["1 시작", "2 문제와 해결", "3 결과와 생각"], [[1, 1, 1]]),
    gap,
    s.step("2", "빈칸에 알맞은 말을 써서 요약문을 완성해 봅시다."),
    s.boxes([p(run("When the council wrote the borrowers’ ______________ on the handles, people started to ______________ the umbrellas, because they could ______________ the people behind them.", { s: 15, c: s.L.ink }), "left", 2)]),
    gap,
    s.step("3", "글쓴이의 생각에 대한 내 의견을 영어로 써 봅시다.", "글의 마지막 문장을 다시 읽어 보세요."),
    s.lines(3),
    gap,
    s.check("돌아보기", "흐름을 잡았다", "요약할 수 있다", "의견을 쓸 수 있다")
  );
};

const math = () => {
  const s = sheet("high", "night");
  const number = (mark) => run(`${mark} `, { s: 15, c: s.L.main, b: 1 });
  const text = (words) => run(words, { s: 15, c: s.L.ink });
  return pages(
    s.head({ unit: "고등학교 수학 · 이차함수", title: "꼭짓점을 찾으면 그래프가 보인다", sub: "완전제곱식으로 고쳐 그래프를 그립니다.", art: "quad-head", size: 27 }),
    s.tag("핵심 정리", p(text("이차함수 ") + "$y=a(x-p)^2+q$" + text("의 꼭짓점은 ") + "$(p,\\;q)$" + text(", 축은 직선 ") + "$x=p$" + text("이다."))),
    gap,
    s.step("1", "함께 풀기", "빈칸을 채우며 따라가 봅시다."),
    s.boxes([
      { h: pic("quad", 226), pad: 5, w: 250 },
      p("$y=x^2-4x+5$") + p("$\\;\\;=(x^2-4x+\\square)-\\square+5$") + p("$\\;\\;=(x-\\square)^2+\\square$") + p(text("꼭짓점 ") + "$(\\;\\;\\;\\;,\\;\\;\\;\\;)$") + p(text("축 ") + "$x=\\;\\underline{\\qquad}$"),
    ]),
    gap,
    s.step("2", "스스로 풀기"),
    s.boxes(
      [{ h: p(number("①") + "$y=x^2+2x-3$" + text("을 완전제곱식으로 고치고, 꼭짓점을 찾아 그래프를 그리시오.")) + blank(3), v: "top" }, { h: pic("plane", 210), pad: 5, w: 250 }],
      [{ h: p(number("②") + "$y=-x^2+6x-5$" + text("의 최댓값과 그때의 ") + "$x$" + text("의 값을 구하시오.")) + blank(2), v: "top", span: 2 }]
    ),
    gap,
    s.tag("한 걸음 더", p(text("폭이 ") + "$x$" + text(" m, 둘레가 20 m인 직사각형 꽃밭의 넓이가 가장 클 때는 언제인지 이차함수로 설명하시오."))),
    s.dashes(blank(3))
  );
};

const social = () => {
  const s = sheet("high", "deep");
  const ask = (text) => p(run(text, { s: 14, c: s.L.ink }));
  return pages(
    s.head({ unit: "고등학교 사회 · 시장과 가격", title: "가격은 어떻게 정해질까", sub: "수요와 공급 곡선으로 가격의 움직임을 설명합니다.", art: "market-head" }),
    s.tag("핵심 정리", p(run("<strong>수요</strong> 사려는 마음. 다른 조건이 같을 때 가격이 오르면 사려는 양이 준다.", { s: 14, c: s.L.ink })) + p(run("<strong>공급</strong> 팔려는 마음. 다른 조건이 같을 때 가격이 오르면 팔려는 양이 는다.", { s: 14, c: s.L.ink }))),
    gap,
    s.step("1", "그래프를 읽어 봅시다."),
    s.boxes([{ h: pic("market", 290), pad: 5, w: 314 }, { h: ask("① 두 곡선이 만나는 점의 가격을 무엇이라고 합니까?") + blank(1) + ask("② 가격이 P₁보다 높으면 시장에서 어떤 일이 일어납니까?") + blank(2) + ask("③ 그다음 가격은 어떻게 움직입니까?") + blank(1), v: "top" }]),
    gap,
    s.step("2", "어느 곡선이 어느 쪽으로 움직일까요?", "위의 그래프에 새 곡선을 그려 확인합니다."),
    s.table(["일어난 일", "움직이는 곡선", "방향", "가격"], [["딸기가 몸에 좋다는 소식이 퍼졌다", "", "", ""], ["딸기밭에 냉해가 들었다", "", "", ""], ["딸기를 따는 기계가 싸졌다", "", "", ""]], [250, 0, 0, 0]),
    gap,
    s.step("3", "최근에 가격이 달라진 물건을 하나 골라 까닭을 설명해 봅시다."),
    s.lines(3),
    gap,
    s.check("돌아보기", "균형을 설명할 수 있다", "곡선을 옮길 수 있다", "사례에 쓸 수 있다")
  );
};

const science = () => {
  const s = sheet("high", "night");
  const ask = (text) => p(run(text, { s: 14, c: s.L.ink }));
  return pages(
    s.head({ unit: "고등학교 과학 · 물체의 운동", title: "그래프로 읽는 자동차의 움직임", sub: "속도-시간 그래프에서 가속도와 이동 거리를 구합니다.", art: "motion-head", size: 27 }),
    s.tag("핵심 정리", p(run(`속도-시간 그래프의 <strong>기울기</strong>는 가속도${wide(4)}그래프 아래의 <strong>넓이</strong>는 이동 거리`, { s: 15, c: s.L.ink }))),
    gap,
    s.step("1", "그래프를 보고 표를 채워 봅시다.", "곧은 길을 한 방향으로 달린 자동차입니다."),
    s.boxes([{ h: pic("vt", 470), pad: 5 }]),
    s.table(["구간", "걸린 시간(s)", "속도의 변화(m/s)", "가속도(m/s²)", "이동 거리(m)"], [["A → B", "", "", "", ""], ["B → C", "", "", "", ""], ["C → D", "", "", "", ""]], [90, 0, 0, 0, 0]),
    gap,
    s.step("2", "생각해 봅시다."),
    s.boxes([ask("B에서 C까지 자동차에 작용하는 알짜힘은 얼마입니까? 까닭도 쓰세요.") + blank(2), ask("C에서 D까지 가속도의 부호가 다른 까닭은 무엇입니까?") + blank(2)]),
    gap,
    s.step("3", "이 자동차가 10초 동안 달린 거리와 평균 속력을 구해 봅시다."),
    s.dashes(blank(2)),
    gap,
    s.check("돌아보기", "가속도를 구할 수 있다", "거리를 구할 수 있다", "힘과 잇는다")
  );
};

const frame = () => {
  const s = sheet("high", "plum");
  return pages(
    s.head({ unit: "고등학교 과목 · 단원 이름", title: "활동지 제목", sub: "이 활동의 목표를 한 문장으로 적습니다.", art: "blank-h" }),
    s.tag("핵심 정리", p(run("꼭 알아야 할 개념이나 공식을 적습니다.", { s: 15, c: s.L.ink }))),
    gap,
    s.step("1", "자료 읽기", "도움말"),
    s.reading([["1", "자료나 지문을 여기에 적습니다."], ["", ""], ["", ""]], "길잡이", ["살펴볼 점을 적습니다."]),
    gap,
    s.step("2", "분석하기"),
    s.table(["물음", "내 답", "근거"], [["", "", ""], ["", "", ""], ["", "", ""]]),
    gap,
    s.step("3", "내 생각 쓰기"),
    s.lines(4),
    gap,
    s.tag("한 걸음 더", p(run("더 깊이 생각할 물음을 적습니다.", { s: 15, c: s.L.ink }))),
    s.dashes(blank(3))
  );
};

export const HIGH = [
  { file: "high-korean", title: "주장은 근거 위에 선다 (고등 국어)", description: "논증의 뼈대를 세우고 반론을 씁니다.", make: korean },
  { file: "high-english", title: "The Umbrella Library (고등 영어)", description: "글의 흐름을 잡아 요약하고 의견을 영어로 씁니다.", make: english },
  { file: "high-math", title: "꼭짓점을 찾으면 그래프가 보인다 (고등 수학)", description: "완전제곱식으로 이차함수의 그래프를 그립니다.", make: math },
  { file: "high-social", title: "가격은 어떻게 정해질까 (고등 사회)", description: "수요와 공급 곡선으로 가격을 설명합니다.", make: social },
  { file: "high-science", title: "그래프로 읽는 자동차의 움직임 (고등 과학)", description: "속도-시간 그래프에서 가속도와 거리를 구합니다.", make: science },
  { file: "high-blank", title: "빈 활동지 (고등)", description: "고등 디자인에 선생님의 내용을 채웁니다.", make: frame },
];
