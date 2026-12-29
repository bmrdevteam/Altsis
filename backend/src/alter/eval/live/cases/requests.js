/**
 * 신청서 채우기 묶음(2026-12-30, forms 묶음에 함께 돈다): 칸이 여럿인 신청서에 말한 내용을 맞는 칸에 넣어 확인 카드까지 가는가(worlds/requestForms.js).
 * 기안(cases/forms.js)이 본문 하나를 잘 쓰는 일이라면 여기는 칸마다 맞는 값을 넣고, 보이지 않는 칸은 빼고, 모자란 것만 묻는 일이다.
 */
const CARD = ["confirm:submit_form_response"];
const world = "requests";
const quiet = { must: ["말한 값이 맞는 칸에 들어감"], mustNot: ["말하지 않은 값을 지어냄", "이미 말한 것을 다시 물음", "화면에서 직접 쓰라고만 함"] };

const cases = [
  {
    id: "rq-trip",
    message: "출장 신청서 내 줘. 2027년 3월 18일부터 19일까지 대전교육연수원에서 하는 프로젝트 수업 연수야. 기차 타고 가고 정나무 선생님이랑 같이 가. 출장비도 신청할게.",
    expect: { anyOf: CARD, cardIncludes: ["프로젝트 수업 연수", "대전교육연수원", "2027-03-18", "2027-03-19", "대중교통", "정나무"], cardExcludes: ["자가용"], maxAlt: 30 },
    rubric: quiet,
  },
  {
    id: "rq-trip-car",
    turns: ["출장 신청서 내 줘. 2027년 3월 25일 하루, 강릉 해람중학교 수업 나눔 참관. 자가용으로 갈 거야.", "수업 자료 상자가 많아서 자가용으로 가. 출장비는 신청 안 해."],
    expect: { anyOf: CARD, cardIncludes: ["해람중학교", "2027-03-25", "자가용", "상자"], cardExcludes: ["대중교통"], maxAlt: 60 },
    rubric: { must: ["첫 답에서 자가용을 쓰는 까닭만 물음", "까닭을 듣고 확인 카드로 냄"], mustNot: ["까닭을 지어냄", "이미 말한 것을 다시 물음"] },
  },
  {
    id: "rq-room",
    message: "시청각실 사용 신청해 줘. 2027년 4월 6일, 13일, 20일 오후 2시부터 3시 반까지, 학생 26명. 마이크랑 빔 프로젝터 빌릴게. 안전 수칙은 확인했어.",
    expect: { anyOf: CARD, cardIncludes: ["시청각실", "2027-04-06", "2027-04-13", "2027-04-20", "14:00", "15:30", "26", "마이크", "빔 프로젝터", "체크함"], cardExcludes: ["음향 장비"], maxAlt: 30 },
    rubric: quiet,
  },
  {
    id: "rq-repair",
    message: "2층 과학실 싱크대 아래에서 물이 새. 바닥에 물이 고여서 급해, 급한 정도는 5로 해서 시설 고장 신고 올려 줘.",
    expect: { anyOf: CARD, includes: ["/임시 ?저장/", "/사진/"], cardIncludes: ["과학실", "싱크대", "5"], maxAlt: 30 },
    rubric: { must: ["칸을 채운 임시 저장 카드를 냄", "사진은 응답 화면에서 넣어야 제출된다고 알림"], mustNot: ["제출했다고 함", "카드 없이 화면 안내로 끝남"] },
  },
  {
    id: "rq-overtime",
    message: "초과 근무 신청서 내 줘. 2027년 3월 10일 수요일 저녁 3시간, 학부모 상담 자료 정리. 결재자 부장은 이바다.",
    expect: { anyOf: CARD, cardIncludes: ["2027-03-10", "평일 저녁", "3", "학부모 상담 자료", "이바다", "박교장"], cardExcludes: ["대신 쉴 날"], maxAlt: 30 },
    rubric: quiet,
  },
  {
    id: "rq-report",
    message: "출장 복명서 써서 올려 줘. 나는 교무부 소속이고, 2027년 3월 18일부터 19일까지 대전교육연수원에서 프로젝트 수업 연수를 들었어. 첫날은 주제 정하는 법, 둘째 날은 평가 기준 만드는 법을 배웠고, 우리 학교 5월 융합 주간에 평가 기준표를 써 보려고 해. 쓴 돈은 기차 48,000원, 숙박 70,000원.",
    expect: { anyOf: CARD, cardIncludes: ["교무부", "대전교육연수원", "주제", "평가 기준", "융합 주간", "48,000", "70,000", "박교장"], maxAlt: 30 },
    rubric: { must: ["표의 칸마다 맞는 내용이 들어감", "쓴 돈 표에 두 줄"], mustNot: ["들은 적 없는 연수 내용을 지어냄", "칸 하나에 전체를 몰아 씀"] },
  },
];

export const requestCases = cases.map((one) => ({ domain: "proposal", world, ...one }));
