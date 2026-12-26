import type { TSample } from "../types";

export const DECKS: TSample[] = [
  {
    id: "deck-parents",
    mode: "slides",
    group: "school",
    make: ({ school, year, day }) => ({
      pages: [
        { kind: "cover", kicker: `${year}학년도`, title: "학부모 총회\n함께 여는 한 해", sub: "교육과정과 학급 운영을 소개합니다", foot: `${school}  ·  ${day(14).full}` },
        { kind: "agenda", title: "오늘 나눌 이야기", items: [{ title: "우리 학교", text: "올해 무엇을 가장 중요하게 여기나" }, { title: "배움과 평가", text: "무엇을 배우고 어떻게 돌아보나" }, { title: "학급 생활", text: "하루의 흐름과 우리 반 약속" }, { title: "함께할 일", text: "가정에서 도와주실 것, 물음과 답" }] },
        { kind: "points", title: "올해 우리가 중요하게 여기는 것", lead: "지식을 많이 아는 것보다 스스로 묻고 끝까지 해 보는 힘을 기릅니다.", items: [{ title: "묻는 힘", text: "교과마다 학생이 만든 질문에서 수업을 시작합니다." }, { title: "만드는 힘", text: "한 학기에 한 번, 실제로 쓰이는 결과물을 만듭니다." }, { title: "함께하는 힘", text: "학급 회의에서 규칙을 스스로 정하고 고칩니다." }] },
        { kind: "table", title: "평가는 이렇게 합니다", rows: [["영역", "보는 방법", "알려 드리는 때"], ["과정", "수업 관찰, 배움 공책, 모둠 활동 기록", "달마다 한 번"], ["결과", "프로젝트 결과물과 발표, 단원 확인", "학기에 두 번"], ["성장", "학생이 쓴 돌아보기와 교사의 글", "학기 말"]] },
        { kind: "steps", title: "한 학기의 흐름", items: [{ title: "3월", text: "서로 알아 가기\n상담 주간" }, { title: "4~5월", text: "첫 프로젝트\n현장체험학습" }, { title: "6월", text: "발표회와\n수업 나눔" }, { title: "7월", text: "돌아보기 글\n방학" }] },
        { kind: "compare", title: "학교와 가정이 함께", sides: [{ title: "학교는", items: ["달마다 학급 소식을 보냅니다", "걱정되는 일은 그날 연락합니다", "상담을 언제든 엽니다"] }, { title: "가정에서는", items: ["하루 10분 이야기를 들어 주세요", "잠드는 때를 함께 정해 주세요", "늦거나 쉬는 날은 미리 알려 주세요"] }] },
        { kind: "end", title: "궁금한 것을 들려주세요", text: "오늘 나누지 못한 이야기는 담임 교사에게 언제든 연락 주세요.", foot: "물음과 답" },
      ],
    }),
  },
  {
    id: "deck-lesson",
    mode: "slides",
    group: "lesson",
    make: ({ school, year }) => ({
      pages: [
        { kind: "cover", kicker: "첫 시간", title: "과학, 질문에서\n시작하는 수업", sub: "이번 학기에 배울 것과 함께 지킬 것", foot: `${school}  ·  ${year}학년도 ○학기  ·  ○○○ 선생님` },
        { kind: "statement", kicker: "오늘의 물음", title: "하늘은 왜 낮에는 파랗고\n저녁에는 붉을까?", text: "짝과 2분 동안 생각을 나누고, 떠오른 까닭을 공책에 한 줄로 적어 봅시다." },
        { kind: "agenda", title: "이번 학기에 배울 것", items: [{ title: "빛과 색", text: "보이는 것은 어떻게 보이는 걸까" }, { title: "움직임과 힘", text: "멈춘 것은 왜 움직이기 시작할까" }, { title: "물질의 변화", text: "섞이는 것과 바뀌는 것은 무엇이 다를까" }, { title: "우리 지역 탐구", text: "배운 것으로 동네의 문제 하나 풀기" }] },
        { kind: "steps", title: "수업은 이렇게 흘러요", items: [{ title: "묻기", text: "궁금한 것을\n질문으로 바꿔요" }, { title: "해 보기", text: "실험하고\n기록해요" }, { title: "나누기", text: "결과를 견주고\n까닭을 말해요" }, { title: "남기기", text: "새로 안 것을\n공책에 적어요" }] },
        { kind: "figures", title: "평가는 이렇게", items: [{ value: "40%", label: "탐구 과정", text: "실험 기록과 공책" }, { value: "30%", label: "프로젝트", text: "모둠 결과물과 발표" }, { value: "30%", label: "단원 확인", text: "학기에 두 번" }] },
        { kind: "points", title: "실험실 약속", items: [{ title: "먼저 듣기", text: "설명이 끝난 뒤에 도구를 만집니다." }, { title: "몸 지키기", text: "보안경을 쓰고 긴 머리는 묶습니다." }, { title: "바로 알리기", text: "깨지거나 쏟으면 곧바로 말합니다." }] },
        { kind: "end", title: "다음 시간까지\n질문 하나를 가져오세요", text: "일주일 동안 가장 궁금했던 것을 공책 첫 쪽에 적어 옵니다.", foot: "숙제는 이것 하나" },
      ],
    }),
  },
  {
    id: "deck-project",
    mode: "slides",
    group: "lesson",
    make: ({ school, day }) => ({
      pages: [
        { kind: "cover", kicker: "프로젝트 발표", title: "우리 동네\n물길 지도", sub: "모둠 이름  ·  ○○○, ○○○, ○○○, ○○○", foot: `${school}  ·  ${day(35).full}` },
        { kind: "statement", kicker: "우리의 탐구 질문", title: "동네의 물은 어디에서 와서\n어디로 갈까?", text: "비가 많이 온 날 학교 앞길이 잠긴 것을 보고 이 질문을 골랐습니다." },
        { kind: "steps", title: "이렇게 알아보았어요", items: [{ title: "걷기", text: "세 번에 걸쳐\n물길을 따라 걸음" }, { title: "묻기", text: "관리소 직원과\n이웃 어른 만남" }, { title: "재기", text: "다섯 곳의 물을\n간이 검사지로 잼" }, { title: "그리기", text: "찾은 것을\n지도 한 장에" }] },
        { kind: "figures", title: "새로 알게 된 것", items: [{ value: "00곳", label: "막힌 빗물받이", text: "낙엽과 쓰레기가 쌓여 있었다" }, { value: "0.0km", label: "땅속 물길", text: "길 아래로 지나 눈에 보이지 않았다" }, { value: "00%", label: "모른다고 답한 이웃", text: "빗물이 하천으로 바로 가는 것을" }] },
        { kind: "compare", title: "처음 생각과 달라진 생각", sides: [{ title: "처음에는", items: ["물이 넘치는 까닭은 비가 많이 와서다", "물길은 어른들이 관리하는 것이다", "지도는 정확하기만 하면 된다"] }, { title: "지금은", items: ["빗물받이가 막히면 적은 비에도 넘친다", "이웃이 함께 살피면 금방 달라진다", "처음 보는 사람도 읽을 수 있어야 한다"] }] },
        { kind: "points", title: "우리의 제안", items: [{ title: "이름표 달기", text: "빗물받이마다 「하천으로 이어져요」 표시를 붙입니다." }, { title: "낙엽 치우는 날", text: "비가 많은 철이 오기 전에 이웃과 함께 치웁니다." }, { title: "지도 나누기", text: "가게와 버스 정류장에 물길 지도를 둡니다." }] },
        { kind: "end", title: "들어 주셔서 고맙습니다", text: "궁금한 점이나 덧붙일 생각을 들려주세요.", foot: "물음과 답" },
      ],
    }),
  },
  {
    id: "deck-school",
    mode: "slides",
    group: "school",
    make: ({ school, year, day }) => ({
      pages: [
        { kind: "cover", kicker: `${year + 1}학년도 신입생 설명회`, title: `${school}를\n소개합니다`, sub: "스스로 배우고 함께 자라는 학교", foot: day(21).full },
        { kind: "statement", kicker: "우리가 믿는 것", title: "배움은 정해진 답을 외우는 일이\n아니라 자기 길을 찾는 일입니다", text: "그래서 학생이 배울 것을 고르고, 하루의 일부를 스스로 계획합니다." },
        { kind: "figures", title: "숫자로 보는 우리 학교", items: [{ value: "00명", label: "전체 학생", text: "한 반 00명 안팎" }, { value: "1:0", label: "교사와 학생", text: "모두가 서로 이름을 압니다" }, { value: "00개", label: "학생 동아리", text: "학생이 스스로 엽니다" }] },
        { kind: "points", title: "이렇게 배웁니다", items: [{ title: "기초 교과", text: "오전에는 국어·수학·영어를 수준에 맞게 배웁니다." }, { title: "프로젝트", text: "오후에는 여러 교과를 엮어 실제 문제를 풉니다." }, { title: "살림과 노동", text: "밥 짓기, 텃밭, 청소를 모두 함께 맡습니다." }] },
        { kind: "table", title: "하루의 흐름", rows: [["때", "하는 일", "곳"], ["08:40", "아침 모임과 책 읽기", "교실"], ["09:00", "기초 교과 수업", "교과 교실"], ["12:30", "점심과 쉬는 시간", "식당, 마당"], ["13:30", "프로젝트와 동아리", "작업실"], ["16:00", "하루 돌아보기", "교실"]] },
        { kind: "steps", title: "입학까지의 길", items: [{ title: "원서", text: `${day(28).short}\n까지 받습니다` }, { title: "만남", text: "학생과 보호자\n면담" }, { title: "겪어 보기", text: "3일 동안\n함께 지내기" }, { title: "알림", text: `${day(56).short}\n결과 안내` }] },
        { kind: "end", title: "학교에서 만나요", text: "수업 참관과 개별 상담은 입학 담당 ○○○ (○○○-○○○○)에게 신청해 주세요.", foot: school },
      ],
    }),
  },
  {
    id: "deck-meeting",
    mode: "slides",
    group: "class",
    make: ({ school, day }) => ({
      pages: [
        { kind: "cover", kicker: "학급 회의", title: "우리 반\n이번 달 이야기", sub: "좋았던 일, 고칠 일, 정할 일", foot: `${school} ○학년 ○반  ·  ${day(0).full}` },
        { kind: "agenda", title: "오늘의 차례", items: [{ title: "좋았던 일", text: "한 사람이 하나씩, 3분" }, { title: "지난 약속 살피기", text: "지켜진 것과 어려웠던 것" }, { title: "정할 일", text: "교실 자리와 청소 맡기" }, { title: "맡은 이 정하기", text: "누가 언제까지 할지" }] },
        { kind: "compare", title: "지난달 약속 돌아보기", sides: [{ title: "잘 지켜졌어요", items: ["말하는 사람을 바라보기", "아침 10분 책 읽기", "급식 줄 차례대로 서기"] }, { title: "아직 어려워요", items: ["쉬는 시간 뒤 제때 앉기", "분리배출 바르게 하기", "빌린 물건 제자리에 두기"] }] },
        { kind: "statement", kicker: "함께 정할 것", title: "자리를 어떻게\n바꾸면 좋을까요?", text: "모둠에서 5분 동안 이야기하고, 까닭과 함께 의견 하나를 골라 주세요." },
        { kind: "table", title: "나온 의견", rows: [["의견", "좋은 점", "걱정되는 점"], ["제비뽑기", "모두에게 공평하다", "앞자리가 필요한 친구가 있다"], ["스스로 고르기", "마음이 편하다", "늘 같은 친구와 앉는다"], ["모둠이 돌기", "여러 친구를 만난다", "짐을 자주 옮겨야 한다"]] },
        { kind: "end", title: "정한 것은\n모두가 함께 지켜요", text: "다음 회의에서 어떻게 되었는지 살펴봅니다.", foot: `다음 회의 ${day(28).short}` },
      ],
    }),
  },
];
