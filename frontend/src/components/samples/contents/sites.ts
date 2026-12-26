import type { TSample } from "../types";

export const SITES: TSample[] = [
  {
    id: "site-school",
    mode: "site",
    group: "school",
    make: ({ school, year }) => ({
      name: school,
      menu: [["교육", 2], ["하루", 4], ["이야기", 5], ["오시는 길", 7]],
      blocks: [
        { kind: "hero", kicker: "스스로 배우고 함께 자라는 학교", title: "질문이 있는 곳에\n배움이 있습니다", text: `${school}는 학생이 배울 것을 고르고, 친구와 만들고, 세상에 내놓는 학교입니다.`, go: "학교 알아보기", more: "입학 안내" },
        { kind: "figures", items: [{ value: "00명", label: "함께 배우는 학생" }, { value: "1:0", label: "교사 한 명과 학생" }, { value: "00개", label: "학생이 연 동아리" }] },
        { kind: "cards", kicker: "교육", title: "세 가지 배움이 엮입니다", items: [{ title: "기초를 단단하게", text: "국어·수학·영어를 저마다의 속도에 맞게 배웁니다." }, { title: "실제 문제로", text: "여러 교과를 엮은 프로젝트로 쓰이는 결과물을 만듭니다." }, { title: "몸과 살림으로", text: "밥을 짓고 텃밭을 가꾸며 하루를 스스로 꾸립니다." }] },
        { kind: "story", kicker: "프로젝트", title: "교실 밖에서 끝나는 수업", text: ["학생들은 동네 어른을 만나고, 물을 재고, 지도를 그립니다. 발표 자리에는 이웃이 앉아 있습니다.", "평가는 점수보다 먼저 글로 전합니다. 무엇을 해냈고 다음에 무엇을 해 볼지 함께 적습니다."], photo: "수업 사진" },
        { kind: "steps", kicker: "하루", title: "학교의 하루", items: [{ when: "08:40", title: "아침 모임", text: "둘러앉아 하루를 열고 10분 동안 책을 읽습니다." }, { when: "09:00", title: "기초 교과", text: "작은 반에서 수준에 맞게 배웁니다." }, { when: "13:30", title: "프로젝트와 동아리", text: "작업실, 마당, 동네로 나갑니다." }, { when: "16:00", title: "하루 돌아보기", text: "배운 것 하나와 내일 할 일 하나를 적습니다." }] },
        { kind: "gallery", kicker: "이야기", title: "요즘 학교에서는", items: [{ title: "텃밭 첫 수확", text: "상추와 시금치를 점심에 나누었습니다." }, { title: "물길 지도 발표회", text: "이웃 어른들 앞에서 지도를 폈습니다." }, { title: "학생회 토론", text: "휴대전화 규칙을 스스로 고쳤습니다." }] },
        { kind: "quote", text: "“여기서는 틀려도 괜찮다는 걸\n먼저 배웠어요.”", by: "○○○, 졸업생" },
        { kind: "facts", kicker: "오시는 길", title: "언제든 들러 주세요", rows: [["주소", "○○시 ○○구 ○○로 ○○"], ["대중교통", "○○역 ○번 출구에서 걸어서 10분"], ["전화", "○○○-○○○○ (평일 09:00 ~ 17:00)"]] },
        { kind: "call", title: "학교를 직접 보고 싶으신가요?", text: "달마다 한 번 학교를 여는 날이 있습니다.", go: "방문 신청하기" },
      ],
      foot: `${school}\n© ${year}`,
    }),
  },
  {
    id: "site-admission",
    mode: "site",
    group: "school",
    make: ({ school, year, day }) => ({
      name: `${school} 입학`,
      menu: [["설명회", 1], ["전형 일정", 3], ["제출 서류", 4], ["자주 묻는 것", 5]],
      blocks: [
        { kind: "hero", kicker: `${year + 1}학년도 신입생 모집`, title: "너의 속도로\n시작해도 좋아", text: "성적보다 궁금해하는 마음을 봅니다. 원서를 쓰기 전에 학교에 먼저 와 보세요.", go: "설명회 신청", more: "모집 요강 보기" },
        { kind: "facts", kicker: "입학 설명회", title: "먼저 만나는 자리", rows: [["언제", `${day(14).full} 14:00 ~ 16:00`], ["어디서", `${school} 강당`], ["내용", "교육과정 소개, 재학생 이야기, 학교 둘러보기, 물음과 답"], ["신청", `${day(12).short}까지 전화 ○○○-○○○○`]] },
        { kind: "cards", kicker: "우리가 바라는 학생", title: "이런 학생과 함께하고 싶어요", items: [{ title: "궁금한 것이 있는", text: "잘하는 것이 없어도 좋습니다. 알고 싶은 것 하나면 됩니다." }, { title: "함께 살 줄 아는", text: "다른 생각을 듣고, 맡은 일을 끝까지 합니다." }, { title: "스스로 해 보려는", text: "실패해도 다시 해 보려는 마음을 소중히 여깁니다." }] },
        { kind: "steps", kicker: "전형 일정", title: "입학까지 네 걸음", items: [{ when: `~ ${day(28).short}`, title: "원서 내기", text: "입학 원서와 자기 이야기 글을 냅니다." }, { when: day(35).short, title: "만나서 이야기하기", text: "학생과 보호자를 따로, 또 함께 만납니다." }, { when: `${day(42).short}부터 3일`, title: "함께 지내 보기", text: "수업과 식사, 모임을 재학생과 똑같이 겪습니다." }, { when: day(56).short, title: "결과 알림", text: "전화와 글로 한 분씩 알려 드립니다." }] },
        { kind: "facts", kicker: "제출 서류", title: "준비할 것", rows: [["학생", "입학 원서, 자기 이야기 글 (A4 2쪽 안팎)"], ["보호자", "우리 아이를 소개하는 글 (A4 1쪽)"], ["학교 서류", "학교생활기록부 사본, 재학(졸업) 증명서"]] },
        { kind: "faq", kicker: "자주 묻는 것", title: "궁금해하시는 것들", items: [{ q: "성적이 낮아도 지원할 수 있나요?", a: "네. 성적으로 뽑지 않습니다. 면담과 함께 지낸 시간에서 배우려는 마음을 봅니다." }, { q: "학력이 인정되나요?", a: "이 칸에 우리 학교의 학력 인정 여부와 졸업 뒤의 길을 적어 주세요." }, { q: "학비는 얼마인가요?", a: "이 칸에 입학금, 수업료, 기숙사비와 장학 제도를 적어 주세요." }, { q: "학기 중간에도 들어갈 수 있나요?", a: "자리가 나면 편입을 받습니다. 입학 담당에게 먼저 전화해 주세요." }] },
        { kind: "call", title: "먼저 이야기 나누고 싶다면", text: "입학 담당 ○○○  ·  ○○○-○○○○", go: "상담 신청하기" },
      ],
      foot: `${school} 입학 담당`,
    }),
  },
  {
    id: "site-festival",
    mode: "site",
    group: "work",
    make: ({ school, day }) => ({
      name: "우리들의 하루",
      menu: [["무대", 2], ["체험", 3], ["안내", 4]],
      blocks: [
        { kind: "hero", kicker: `${day(28).full} 13:00`, title: "학교 축제\n우리들의 하루", text: "우리가 기획하고, 우리가 만들고, 모두가 즐기는 날. 누구든 오세요.", go: "시간표 보기" },
        { kind: "figures", items: [{ value: "4", label: "무대" }, { value: "12", label: "체험 부스" }, { value: "0원", label: "입장료" }] },
        { kind: "steps", kicker: "무대", title: "그날의 시간표", items: [{ when: "13:00", title: "여는 마당", text: "풍물패와 함께 운동장에서" }, { when: "14:00", title: "연극 「○○○」", text: "강당, 40분. 문은 10분 전에 엽니다." }, { when: "15:30", title: "합창과 밴드", text: "강당, 60분" }, { when: "17:00", title: "닫는 마당", text: "학생회가 드리는 상과 불빛 걷기" }] },
        { kind: "gallery", kicker: "체험", title: "손으로 해 보는 것들", items: [{ title: "나무 숟가락 깎기", text: "본관 1층 목공실, 30분" }, { title: "실크 스크린", text: "내 티셔츠를 가져오면 찍어 드려요" }, { title: "헌책 나눔", text: "한 권 두고 한 권 가져가기" }] },
        { kind: "facts", kicker: "안내", title: "오시기 전에", rows: [["곳", `${school} 운동장, 강당, 본관 1층`], ["주차", "자리가 적습니다. ○○역에서 걸어서 10분입니다."], ["챙길 것", "물컵과 장바구니. 일회용품을 쓰지 않습니다."], ["비가 오면", "모든 무대를 강당으로 옮깁니다."]] },
        { kind: "call", title: "그날 만나요", text: "가족과 이웃에게도 알려 주세요.", go: "처음으로" },
      ],
      foot: `${school} 학생회`,
    }),
  },
  {
    id: "site-class",
    mode: "site",
    group: "class",
    make: ({ school, year, day }) => ({
      name: "○학년 ○반",
      menu: [["소식", 1], ["이번 주", 2], ["약속", 4]],
      blocks: [
        { kind: "hero", kicker: `${school} · ${year}학년도`, title: "서로의 이름을\n불러 주는 반", text: "우리 반의 소식과 준비물, 함께 정한 약속을 모아 둡니다." },
        { kind: "cards", kicker: "소식", title: "알려 드립니다", items: [{ title: "과학관 나들이", text: `${day(9).short}\n도시락과 물을 챙겨 주세요.` }, { title: "상담 신청", text: `${day(7).short}까지\n알림장의 신청서를 보내 주세요.` }, { title: "학급 발표회", text: `${day(24).short} 14:00\n교실로 오시면 됩니다.` }] },
        { kind: "steps", kicker: "이번 주", title: "준비물과 할 일", items: [{ when: "월", title: "수학 단원 확인", text: "자, 각도기" }, { when: "수", title: "미술", text: "모아 둔 상자와 가위" }, { when: "금", title: "학급 회의", text: "이야기하고 싶은 주제 하나" }] },
        { kind: "story", kicker: "교실 이야기", title: "처음으로 우리가 이끈 회의", text: ["사회자도 기록도 모두 학생이 맡았습니다. 의견이 갈릴 때는 까닭을 한 번 더 물었습니다.", "“내 의견이 규칙이 되니까 기분이 좋았어요.”"], photo: "교실 사진", flip: true },
        { kind: "faq", kicker: "약속", title: "함께 정한 약속", items: [{ q: "말하는 사람을 바라봅니다", a: "듣고 있다는 것을 몸으로 보여 줍니다." }, { q: "빌린 물건은 제자리에 둡니다", a: "다음 사람이 바로 쓸 수 있게 합니다." }, { q: "싫다고 하면 멈춥니다", a: "장난도 한 사람이 싫으면 그만둡니다." }] },
      ],
      foot: `담임 ○○○\n학교 전화 ○○○-○○○○`,
    }),
  },
  {
    id: "site-portfolio",
    mode: "site",
    group: "lesson",
    make: ({ school, year }) => ({
      name: "○○○의 배움",
      menu: [["나", 1], ["작업", 2], ["걸어온 길", 3], ["쓴 글", 4]],
      blocks: [
        { kind: "hero", kicker: `${year}학년도 배움 모음`, title: "만들면서\n알게 된 것들", text: "안녕하세요, ○○○입니다. 한 해 동안 만들고 쓰고 실패한 것을 모았습니다." },
        { kind: "story", kicker: "나", title: "물건이 어떻게 움직이는지 늘 궁금했어요", text: ["고장 난 라디오를 뜯어 본 뒤로 손으로 만드는 일이 좋아졌습니다. 혼자보다 여럿이 만들 때 더 멀리 간다는 것도 알게 되었습니다.", "요즘은 우리 동네의 물길에 관심이 있습니다."], photo: "내 사진" },
        { kind: "gallery", kicker: "작업", title: "올해의 작업", items: [{ title: "물길 지도", text: "네 명이 12주 동안 만든 동네 지도. 나는 자료 조사와 그리기를 맡았다." }, { title: "나무 의자", text: "세 번 무너지고 네 번째에 앉을 수 있었다." }, { title: "짧은 영화 「○○」", text: "대본과 편집을 맡았다. 6분." }] },
        { kind: "steps", kicker: "걸어온 길", title: "한 해 돌아보기", items: [{ when: "봄", title: "처음 해 본 발표", text: "목소리가 떨렸지만 끝까지 했다." }, { when: "여름", title: "실패한 의자", text: "치수를 재는 일이 왜 중요한지 알았다." }, { when: "가을", title: "모둠의 이끎이", text: "말하기보다 듣는 것이 어려웠다." }, { when: "겨울", title: "전시", text: "모르는 사람에게 내 작업을 설명했다." }] },
        { kind: "quote", text: "“잘하는 것보다\n다시 하는 것이 나를 키웠다.”", by: "돌아보기 글에서" },
      ],
      foot: `${school} ○학년 ○○○`,
    }),
  },
  {
    id: "site-club",
    mode: "site",
    group: "class",
    make: ({ school, day }) => ({
      name: "동아리 ○○",
      menu: [["하는 일", 1], ["일 년", 2], ["들어오기", 3]],
      blocks: [
        { kind: "hero", kicker: "새 친구를 찾습니다", title: "같이\n만들래?", text: `해 본 적 없어도 괜찮아요. ${day(14).short}까지 신청하면 바로 함께할 수 있습니다.`, go: "신청하기" },
        { kind: "cards", kicker: "하는 일", title: "우리는 이렇게 모여요", items: [{ title: "언제", text: "매주 수요일\n방과 후 두 시간" }, { title: "어디서", text: "본관 1층\n작업실" }, { title: "무엇을", text: "각자 하고 싶은 것 하나,\n모두 함께 하나" }] },
        { kind: "steps", kicker: "일 년", title: "한 해 동안 하는 것", items: [{ when: "3월", title: "서로 가르치기", text: "아는 것을 10분씩 나눕니다." }, { when: "5월", title: "작은 전시", text: "복도에 첫 작업을 겁니다." }, { when: "10월", title: "축제 부스", text: "직접 만든 체험을 엽니다." }] },
        { kind: "faq", kicker: "들어오기", title: "이게 궁금하죠?", items: [{ q: "처음인데 괜찮나요?", a: "지금 있는 사람도 모두 처음이었습니다." }, { q: "돈이 드나요?", a: "재료는 학교 동아리 예산으로 삽니다." }, { q: "중간에 그만둬도 되나요?", a: "네. 이야기만 해 주세요." }] },
        { kind: "call", title: "한 번 와서 보고 정해도 돼요", text: `열린 모임: ${day(7).short} 16:30, 본관 1층 작업실`, go: "구경하러 가기" },
      ],
      foot: `${school} 동아리 ○○\n이끎이 ○○○, 도움 선생님 ○○○`,
    }),
  },
];
