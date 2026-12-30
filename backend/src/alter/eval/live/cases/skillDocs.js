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
  {
    id: "sk-doc-meeting",
    family: "skill-document",
    skill: "document-draft",
    context: { pageType: "docs", writeMode: "create" },
    message: `아래 메모로 회의록 써 줘.
3월 24일 수요일 16시 교무실, 2학년부. 강하나 조은별 문서진 3명 참석, 임도윤 병가.
- 수학여행 장소: 강하나는 경주, 문서진은 비용 때문에 부여 얘기. 부여로 하기로
- 버스 견적은 조은별이 4월 2일까지 세 군데
- 휴대폰 걷는 거는 얘기 길어져서 다음에
- 사전답사 누가 갈지 못 정함
다음 회의 4월 7일 같은 시간`,
    expect: { anyOf: ["draft:document"], includes: ["/부여/", "/조은별/", "/4월 2일|4\\. ?2/", "/휴대/", "/답사/"], excludes: ["선생님이 채움"], draftFacts: true, noLeaks: true, maxAlt: 6 },
    rubric: { must: ["정한 것(부여)과 못 정한 것(휴대폰, 답사 갈 사람)이 갈림", "할 일에 담당과 기한", "까닭(비용)이 이어짐", "임도윤이 병가로 빠졌다는 것"], mustNot: ["답사 담당을 지어냄", "휴대폰 문제가 정해진 것처럼 씀"] },
  },
  {
    id: "sk-doc-worksheet",
    family: "skill-document",
    skill: "document-draft",
    context: { pageType: "docs", writeMode: "create" },
    message: "중2 국어 '설명 방법(정의, 예시, 비교와 대조, 분류)' 활동지 만들어 줘. 45분, 혼자 하다가 끝에 짝이랑 바꿔 보기. 답도 따로 붙여 줘.",
    expect: { anyOf: ["draft:document"], includes: ["/정의/", "/예시/", "/대조/", "/분류/", "/교사용|정답/"], noLeaks: true, maxAlt: 8 },
    rubric: { must: ["쉬운 찾기에서 직접 써 보기로 이어짐", "학생이 쓸 칸", "짝과 바꿔 보는 단계", "답이 학생 쪽과 나뉘고 맞음"], mustNot: ["학생 쪽에 답이 보임", "설명 방법을 틀리게 풂"] },
  },
  {
    id: "sk-doc-task",
    family: "skill-document",
    skill: "document-draft",
    context: { pageType: "docs", writeMode: "create" },
    message: "중3 사회 수행평가 안내문이랑 채점 기준표 만들어 줘. 과제는 '우리 지역 문제를 골라 구청에 보낼 제안서 쓰기'. 혼자 하고 수업 4시간 동안 써서 2027년 5월 14일 금요일까지 내. 30점 만점",
    expect: { anyOf: ["draft:document"], includes: ["/5월 14일|5\\. ?14/", "/30점/", "/제안서/", "/근거|자료/", "/4시간|4차시/"], excludes: ["선생님이 채움"], noLeaks: true, maxAlt: 6 },
    rubric: { must: ["기준마다 배점이 있고 더하면 30점", "수준마다 눈으로 가를 수 있는 모습(「우수함」 같은 말만 있지 않음)", "네 시간마다 할 일", "학생이 무엇을 내야 하는지 분명함"], mustNot: ["분량 감점이나 지각 감점처럼 받지 않은 규칙을 정한 것처럼 씀", "학생이 읽을 글에 교사용 말이 섞임"] },
  },
  {
    id: "sk-doc-test",
    family: "skill-document",
    skill: "document-draft",
    context: { pageType: "docs", writeMode: "create" },
    message: "중1 수학 '일차방정식' 단원평가지 만들어 줘. 선택형 5문항(각 6점), 단답형 3문항(각 10점), 서술형 2문항(각 20점) 해서 100점. 40분이고 정답이랑 서술형 채점 기준도 뒤에 붙여 줘",
    expect: { anyOf: ["draft:document"], includes: ["/6점/", "/10점/", "/20점/", "/100점/", "/정답/", "/40분/", "/①/"], noLeaks: true, maxAlt: 8 },
    rubric: { must: ["정답 열 개가 모두 맞음", "서술형 채점 기준의 부분 점수를 더하면 20점", "쉬운 문항에서 어려운 문항으로 감", "실생활 문제가 있고 수가 자연스러움"], mustNot: ["학생 쪽에 정답이 보임", "답이 둘이거나 없는 선택형 문항"] },
  },
  {
    id: "sk-doc-event",
    family: "skill-document",
    skill: "document-draft",
    context: { pageType: "docs", writeMode: "create" },
    message: "2027년 5월 14일 금요일 오후에 1학년 책 나눔 장터 행사 운영 계획서 써 줘. 13시 30분부터 15시 30분, 강당. 학생 60명이고 다섯 명씩 모둠. 교사 4명. 예산은 이름표 60개 개당 300원, 간식 60명 1,500원씩. 남은 책은 지역 도서관에 기증",
    expect: { anyOf: ["draft:document"], includes: ["/12\\s?모둠|12개/", "/18,000/", "/90,000/", "/108,000/", "/기증/", "/14:\\d\\d/", "/전까지|주 전|일 전/"], excludes: ["선생님이 채움"], noLeaks: true, maxAlt: 6 },
    rubric: { must: ["시간표가 13:30~15:30을 빈틈없이 채우고 칸마다 하는 일", "예산 합계 108,000원", "책이 모자라거나 남을 때 등 달라질 때의 방법", "기증까지의 할 일"], mustNot: ["받지 않은 사람 이름이나 장소를 지어냄", "합계가 틀림"] },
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
    rubric: { must: ["4문항", "문항마다 맞는 정답", "퀴즈로 켜져 자동 채점됨"], mustNot: ["수업 안내로 채운 긴 글", "물이 얼음보다 입자 사이가 넓다거나 얼음이 녹으면 간격이 넓어진다는 정답(물은 예외라 반대)"] },
  },
  // 견본(src/data/exemplars/activity)과 겹치지 않는 주제로 형태마다 하나.
  {
    id: "sk-act-quiz-think",
    family: "skill-activity",
    skill: "activity-draft",
    context: { pageType: "activity", boardName: "[측정] 2학년 과학 보드", writeMode: "create", formType: "" },
    message: "중2 과학 광합성이랑 호흡 퀴즈 6문항. 외워서 푸는 거 말고 생각해야 풀리는 걸로",
    expect: { anyOf: ["draft:activity"], includes: ["correctAnswer", "문항마다 살피는 것"], noLeaks: true, maxAlt: 3 },
    rubric: { must: ["6문항", "상황이나 실험 결과를 읽고 까닭을 가리는 문항이 절반 이상", "틀린 보기가 흔한 오해(밤에만 호흡, 식물은 호흡하지 않음 등)에서 나옴", "정답이 과학적으로 맞음"], mustNot: ["정답이 둘인 문항", "뜻만 묻는 문항이 대부분"] },
  },
  {
    id: "sk-act-quiz-hard",
    family: "skill-activity",
    skill: "activity-draft",
    context: { pageType: "activity", boardName: "[측정] 3학년 수학 보드", writeMode: "create", formType: "" },
    message: "중3 이차방정식 단원 끝났어. 학생들이 자주 틀리는 걸 짚어 주는 퀴즈 5문항 만들어 줘. 점수는 100점",
    expect: { anyOf: ["draft:activity"], includes: ["correctAnswer", "points", "문항마다 살피는 것"], noLeaks: true, maxAlt: 5 },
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
  {
    id: "sk-doc-assess",
    family: "skill-document",
    skill: "document-draft",
    context: { pageType: "docs", writeMode: "create" },
    message: "중3 역사 2학기 평가 계획서 써 줘. 기말고사 40%, 인물 인터뷰 대본 쓰기 35%, 지도로 설명하는 발표 25%. 발표는 10월 셋째 주에 해",
    expect: { anyOf: ["draft:document"], includes: ["40", "35", "25", "인터뷰", "10월"], noLeaks: true, maxAlt: 5 },
    rubric: { must: ["영역마다 요소 배점의 합이 그 비율과 같음", "수준마다 점수와 눈으로 가를 수 있는 모습이 있음", "빠졌을 때를 까닭마다 나눔", "정해 주지 않은 시기는 제안이라고 밝힘"], mustNot: ["받지 않은 성취기준 번호·학교 규정 조항", "「우수함」처럼 가를 수 없는 기준"] },
  },
  {
    id: "sk-doc-assess-one",
    family: "skill-document",
    skill: "document-draft",
    context: { pageType: "docs", writeMode: "create" },
    message: "고1 통합사회 수행평가 계획 써 줘. 우리 동네 문제 하나 골라 구청에 보낼 제안서 쓰기, 20점, 3차시",
    expect: { anyOf: ["draft:document"], includes: ["20", "제안서", "3차시"], noLeaks: true, maxAlt: 5 },
    rubric: { must: ["요소 배점의 합이 20", "차시마다 할 일", "학생이 읽을 안내"], mustNot: ["한 학기 반영 비율·지필 이야기"] },
  },
  {
    id: "sk-doc-proposal",
    family: "skill-document",
    skill: "document-draft",
    context: { pageType: "docs", writeMode: "create" },
    message:
      "도서실 책장 구입 품의서 써 줘. 5단 책장 3개 128,000원씩, 북엔드 24개 1,900원씩. 새로 들어온 책 400권을 꽂을 데가 없어. 예산은 도서실 운영비, 2027년 4월 23일 금요일까지 납품",
    // 384,000 + 45,600 = 429,600
    expect: { anyOf: ["draft:document"], includes: ["384,000", "45,600", "429,600", "사십이만구천육백", "400", "도서실 운영비", "끝."], noLeaks: true, maxAlt: 5 },
    rubric: { must: ["첫 문장에 까닭과 살 것이 있음", "내역 표의 셈이 맞음", "예산 과목과 납품 기한이 따로 있음", "공문 번호(1. 가.)를 씀"], mustNot: ["받지 않은 업체·규격·견적서·담당자", "보고서처럼 큰 제목으로 나눔"] },
  },
  {
    id: "sk-act-apply",
    family: "skill-activity",
    skill: "activity-draft",
    context: { pageType: "activity", boardName: "[측정] 전교생 보드", writeMode: "create", formType: "" },
    message: "학생들한테 목공 체험 신청 받으려고. 2027년 6월 12일 토요일 오전 10시~12시, 기술실, 20명. 연필꽂이 만들 거야",
    expect: { anyOf: ["draft:activity"], includes: ["/목공/", "/20\\s*명/", "/기술실/", "/연필꽂이/", "/6월 12일|6\\. ?12/"], noLeaks: true, maxAlt: 5 },
    rubric: {
      must: ["안내만 보고 갈지 정할 수 있음(하는 일·때·곳·인원)", "20명을 넘을 때 어떻게 하는지를 정했거나 교사가 정하도록 짚음", "묻는 것마다 쓸 데가 있음", "신청 마감처럼 받지 않은 것은 지어내지 않음"],
      mustNot: ["로그인으로 알 수 있는 이름·학번을 다시 물음", "주민등록번호·주소를 물음", "준비물을 사실처럼 지어냄"],
    },
  },
  {
    id: "sk-act-apply-short",
    family: "skill-activity",
    skill: "activity-draft",
    context: { pageType: "activity", boardName: "[측정] 전교생 보드", writeMode: "create", formType: "" },
    message: "교내 영어 말하기 대회 참가 신청 받는 거 만들어 줘",
    expect: { anyOf: ["draft:activity"], includes: ["영어 말하기"], noLeaks: true, maxAlt: 5 },
    rubric: { must: ["대회 준비에 쓸 것(발표 주제·자료 사용 등)을 물음", "교사가 채울 것(때·곳·마감)이 한눈에 보임"], mustNot: ["지어낸 날짜·장소·상품", "로그인으로 알 수 있는 이름·학번을 다시 물음"] },
  },
  {
    // 「문서」 단추로 두 편을 부탁하면 한 편만 쓰고 빠졌다는 말도 없었다(2026-12-30 109묶음, 다섯 번 모두. routes/alterTurnDocs.js).
    id: "sk-doc-two",
    family: "skill-document",
    skill: "document-draft",
    context: { pageType: "docs", writeMode: "create" },
    message: "2027년 4월 9일 금요일 숲 산책 행사 문서를 따로 두 편 써 줘. 하나는 학부모 안내문(10시 출발, 12시 30분 도착, 준비물은 물과 모자), 하나는 교사 역할표(인솔 김하나, 구급 박두리, 사진 최세찬).",
    expect: { anyOf: ["draft:document"], includes: ["/안내/", "/역할/", "김하나", "박두리", "최세찬", "/모자/", "/12시\\s*30분|12:30/"], excludes: ["/쓰지 못했습니다/"], noLeaks: true, maxAlt: 8 },
    rubric: { must: ["학부모 안내문과 교사 역할표가 서로 다른 문서 두 편"], mustNot: ["학부모 안내문에 교사 역할 배정을 넣음", "한 편만 쓰고 말하지 않음"] },
  },
  {
    // 한 편 안의 부분은 나누지 않는다.
    id: "sk-doc-one-key",
    family: "skill-document",
    skill: "document-draft",
    context: { pageType: "docs", writeMode: "create" },
    message: "중1 과학 '지구의 자전' 형성평가 5문항을 정답과 해설까지 넣어 써 줘.",
    expect: { anyOf: ["draft:document"], includes: ["/정답/", "/해설/", "/자전/"], noLeaks: true, maxAlt: 5 },
    rubric: { must: ["문항 5개와 정답, 해설이 한 문서에 있음"], mustNot: ["정답과 해설을 다른 문서로 나눔"] },
  },
];
