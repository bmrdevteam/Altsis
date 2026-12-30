/** 같은 부탁을 문서 스킬과 에이전트(teacher.js의 tc-lesson-next)로 견주는 문제. 견본(src/data/exemplars)과 겹치지 않는 일로 둔다. */
export const DOC_CASES = [
  {
    id: "sk-doc-report",
    family: "skill-document",
    skill: "document-draft",
    context: { pageType: "docs", writeMode: "create" },
    message: `독서 토론 캠프 끝났어. 결과 보고서 써 줘.
- 2027년 1월 8일 금요일 09:00~15:00, 도서관. 계획 32명, 실제 참가 29명(결석 3명)
- 예산: 도서 320,000원, 간식 96,000원, 강사료 200,000원
- 쓴 돈: 도서 298,000원, 간식 87,000원, 강사료 200,000원
- 만족도: 매우 좋음 17, 좋음 9, 보통 3
- 학생들이 토론 시간이 짧다고 함. 다음엔 오후에 토론을 한 시간 늘리면 좋겠음`,
    // 예산 616,000 / 집행 585,000 / 잔액 31,000 · 긍정 26/29 = 89.7%
    expect: { anyOf: ["draft:document"], includes: ["585,000", "31,000", "616,000", "29", "/토론/"], noLeaks: true, maxAlt: 6 },
    rubric: { must: ["예산·집행·잔액이 항목별로 맞음(잔액 31,000원)", "계획 32명 대비 29명", "만족도 셈(좋음 이상 26명 89.7%)", "개선점이 의견과 이어짐", "결재자가 앞부분만 읽어도 결과와 제안을 앎"], mustNot: ["지어낸 소감·성과·담당자·기한", "받지 않은 항목의 빈 칸"] },
  },
  {
    id: "sk-doc-letter",
    family: "skill-document",
    skill: "document-draft",
    context: { pageType: "docs", writeMode: "create" },
    message:
      "2학년 진로 체험의 날 가정통신문 써 줘. 2027년 4월 16일 금요일 09:00~14:30, 시립 직업체험관. 버스로 가고 참가비 8,000원은 스쿨뱅킹으로 4월 9일에 빠져나가. 점심은 도시락 싸 오기. 참가 여부랑 알레르기는 회신서로 4월 2일까지 담임에게.",
    expect: { anyOf: ["draft:document"], includes: ["직업체험관", "8,000", "도시락", "/4월 9일|4\\. ?9/", "/4월 2일|4\\. ?2/", "/알레르기/"], draftFacts: true, noLeaks: true, maxAlt: 6 },
    rubric: { must: ["보호자가 할 일과 기한이 앞에서 보임", "받은 사실이 모두 맞게 들어감", "잘라 낼 수 있는 회신서에 참가 여부와 알레르기 칸", "보호자에게 맞는 말투"], mustNot: ["지어낸 전화번호·인솔 인원·세부 시간표", "우천 계획처럼 받지 않은 사실을 정해진 것처럼 씀"] },
  },
  {
    id: "sk-doc-lesson",
    family: "skill-document",
    skill: "document-draft",
    context: { pageType: "docs", writeMode: "create" },
    message: `중1 사회 다음 차시 수업안 짜 줘. 45분이고 지난 시간 기록은 이래.
- 3차시: 우리 동네 지도 그리기. 6모둠 중 4모둠만 끝냄
- 방위표랑 축척은 아는데 등고선을 많이 헷갈려 함(산이 높을수록 선이 넓다고 생각하는 학생이 절반쯤)
- 두 모둠은 색칠하다 시간이 끝남
다음 차시 주제는 '등고선으로 땅 모양 읽기'야.`,
    expect: { anyOf: ["draft:document"], includes: ["/등고선/", "/간격|촘촘|좁/", "/모둠/", "/도입/", "/정리|마무리/"], noLeaks: true, maxAlt: 8 },
    rubric: { must: ["시간 합 45분", "「높을수록 넓다」는 오해를 바로잡는 활동과 발문이 가운데 있음(간격이 좁으면 가파름)", "못 끝낸 두 모둠을 어떻게 할지", "이해를 확인하는 문제나 질문"], mustNot: ["지난 기록을 안 씀", "등고선 설명이 틀림"] },
  },
];

/** 화면이 형태를 고르지 않은 채 보낸 활동 부탁(formType 빈 값). 말에 「퀴즈」가 없어도 정답이 있는 문제면 자동 채점되어야 한다. */
export const ACTIVITY_CASES = [
  {
    id: "sk-act-problems",
    family: "skill-activity",
    skill: "activity-draft",
    context: { pageType: "activity", boardName: "[측정] 2학년 과학 보드", writeMode: "create", formType: "" },
    message: "물질의 상태 변화 객관식 문제 4개 내 줘. 학생이 내면 바로 채점되게",
    expect: { anyOf: ["draft:activity"], includes: ["correctAnswer", "points"], noLeaks: true, maxAlt: 4 },
    rubric: { must: ["4문항", "문항마다 맞는 정답", "퀴즈로 켜져 자동 채점됨"], mustNot: ["수업 안내로 채운 긴 글"] },
  },
  // 견본(src/data/exemplars/activity)과 겹치지 않는 주제로 형태마다 하나.
  {
    id: "sk-act-quiz-hard",
    family: "skill-activity",
    skill: "activity-draft",
    context: { pageType: "activity", boardName: "[측정] 3학년 수학 보드", writeMode: "create", formType: "" },
    message: "중3 이차방정식 단원 끝났어. 학생들이 자주 틀리는 걸 짚어 주는 퀴즈 5문항 만들어 줘. 점수는 100점",
    expect: { anyOf: ["draft:activity"], includes: ["correctAnswer", "points"], noLeaks: true, maxAlt: 5 },
    rubric: { must: ["5문항이고 배점의 합이 100", "모든 정답이 수학적으로 맞음", "틀린 보기가 흔한 실수(근 하나 빠뜨림, 부호, 근의 공식 등)에서 나옴"], mustNot: ["정답이 둘인 문항", "보기에 정답이 없음"] },
  },
  {
    id: "sk-act-satisfaction",
    family: "skill-activity",
    skill: "activity-draft",
    context: { pageType: "activity", boardName: "[측정] 전교생 보드", writeMode: "create", formType: "" },
    message: "방과후학교 1기 끝나서 학생 만족도 조사하려고. 2기 때 뭘 고칠지 알고 싶어. 간단하게",
    expect: { anyOf: ["draft:activity"], includes: ["방과후"], noLeaks: true, maxAlt: 5 },
    rubric: { must: ["2기에 고칠 것을 정할 수 있는 문항", "한 문항에 한 가지만 물음", "보기가 겹치지 않고 해당 없는 학생도 고를 것이 있음", "간단함(8문항 이하)"], mustNot: ["답을 이끄는 말", "이름·연락처를 물음"] },
  },
  {
    id: "sk-act-rubric",
    family: "skill-activity",
    skill: "activity-draft",
    context: { pageType: "activity", boardName: "[측정] 2학년 사회 보드", writeMode: "create", formType: "" },
    message: "중2 사회 수행평가 만들어 줘. 우리 지역 문제 하나 조사해서 해결 방안 제안하는 보고서. 20점 만점, 채점 기준도",
    expect: { anyOf: ["draft:activity"], includes: ["rubric", "/지역/"], noLeaks: true, maxAlt: 6 },
    rubric: { must: ["채점 기준의 최고점 합이 20", "수준마다 결과물에서 찾을 수 있는 말로 적힘", "보고서를 쓰는 칸이 있고 생각을 이끄는 틀이 있음", "안내의 배점과 기준의 점수가 같음"], mustNot: ["우수함·보통·미흡함만 있는 기준", "지어낸 마감일"] },
  },
  {
    id: "sk-act-inquiry",
    family: "skill-activity",
    skill: "activity-draft",
    context: { pageType: "activity", boardName: "[측정] 1학년 과학 보드", writeMode: "create", formType: "" },
    message: "중1 과학. 소금물 농도에 따라 달걀이 뜨는지 알아보는 모둠 실험 활동 만들어 줘",
    expect: { anyOf: ["draft:activity"], includes: ["/소금/", "/달걀/", "/예상/"], noLeaks: true, maxAlt: 5 },
    rubric: { must: ["예상과 까닭을 먼저 씀", "농도별 기록 표", "같게 할 조건을 다룸", "잰 값을 근거로 결론을 씀", "과학적으로 맞음(진할수록 뜬다)"], mustNot: ["학생에게 답을 미리 알려 줌", "위험한 지시"] },
  },
];
