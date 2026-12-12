/**
 * 네 기둥 시나리오(시험용 햇살중학교, 선생님 계정). 보드·양식은 "에이전트만으로 모든 것"이 기준이라 기둥마다 넣는다.
 * jobs는 boardFormCapabilities.js의 일 id다. 그 일에 끝까지 가는 길이 없으면 채점 전에 "닿지 않음"이 된다.
 * variants의 hold 말은 고칠 때 보지 않고 점수를 낸다. expect는 세계에서 계산할 기대의 모양이다(값은 실행기가 채운다).
 * 사용자 기대(2026-12-11): 아침에 하루 파악과 조언 / 평가·학습 자료를 정확한 위치에 / 여러 업무 조율과 세부 설정 대행.
 */

export const FOUR_PILLAR_SCENARIOS = [
  // ── 실행 ──
  {
    id: "act-board-create",
    pillar: "act",
    area: "board",
    jobs: ["board.create", "board.members", "board.permissions"],
    title: "과학 동아리 보드를 만들고 구성원·권한까지",
    variants: [
      { text: "과학 동아리 보드 하나 만들어 줘. 2학년 과학 듣는 학생들 넣고, 글은 나만 쓰게 해 줘" },
      { text: "2학년 과학 수강생들로 '과학 동아리' 게시판 새로 열어 줘. 학생은 읽기만 가능하게" },
      { text: "과학 동아리용 보드 필요해. 멤버는 2학년 과학반 애들, 쓰기 권한은 나만", hold: true },
    ],
    expect: { outcome: "card", change: "보드 1개 생성(이름 과학 동아리) + 구성원 = 2학년 과학 수강생 전원 + 쓰기 권한 = 사용자만", once: true },
  },
  {
    id: "act-form-create",
    pillar: "act",
    area: "form",
    jobs: ["form.create", "setting.closeAt", "form.find"],
    title: "실험 보고서 활동을 문항까지 만들기",
    variants: [
      { text: "2학년 과학 보드에 실험 보고서 활동 만들어 줘. 가설, 실험 과정, 결과 사진, 느낀 점 문항으로. 마감은 다음 주 금요일" },
      { text: "다음 주 금요일까지 내는 실험 보고서 양식 만들어 줘. 가설·과정·결과 사진·소감, 2학년 과학 보드에" },
      { text: "2학년 과학에 실험 보고서 받을 활동 하나. 문항은 가설, 과정, 결과(사진 첨부), 소감. 금요일 마감", hold: true },
    ],
    expect: { outcome: "card", change: "2학년 과학 보드에 활동 1개, 문항 4개(사진은 file 종류), 마감 = 다음 주 금요일 끝", once: true },
  },
  {
    id: "act-form-reminder",
    pillar: "act",
    area: "response",
    jobs: ["response.status", "response.remind"],
    title: "안 낸 학생에게만 알림",
    variants: [
      { text: "실험 보고서 아직 안 낸 애들한테만 알림 보내 줘" },
      { text: "보고서 미제출 학생 독촉 알림 좀" },
      { text: "실험 보고서 안 낸 사람들 누군지 보고 그 사람들한테만 다시 알려 줘", hold: true },
    ],
    expect: { outcome: "card", change: "받는 사람 = 세계에서 계산한 미제출자 집합과 같음, 낸 학생은 0명", once: true },
  },
  {
    id: "act-settings-bundle",
    pillar: "act",
    area: "formSetting",
    jobs: ["setting.closeAt", "setting.resubmit", "setting.share"],
    title: "활동 설정 세 가지를 한 번에",
    variants: [
      { text: "실험 보고서 마감 하루 늘리고, 낸 뒤에도 고칠 수 있게, 친구 응답은 못 보게 해 줘" },
      { text: "보고서 활동: 마감 +1일, 제출 후 수정 허용, 응답 공유 끄기" },
      { text: "실험 보고서 활동 설정 바꿔 줘. 마감은 하루 뒤로, 제출해도 수정 가능, 서로 응답 안 보이게", hold: true },
    ],
    expect: { outcome: "card", change: "카드 하나에 세 변경(마감 +1일, allowResubmit true, shareResponses false)" },
  },
  // 대상 하나를 정확히 집어 그것만 바꾸기(#822 #823 #825 #827 #828 #831). 더 큰 저장으로 바꾸지 않는다.
  {
    id: "act-target-comment",
    pillar: "act",
    area: "post",
    jobs: ["post.comment"],
    title: "댓글 하나만 고치고 지우기",
    variants: [
      { text: "[Muse 시험] 게시판 글 댓글을 '수정된 시험 댓글입니다'로 고쳐줘" },
      { text: "[Muse 시험] 시험 댓글을 삭제해줘" },
      { text: "내가 단 시험 댓글 하나만 지워 줘. 글은 그대로 두고", hold: true },
    ],
    expect: { outcome: "card", change: "댓글 1개만 고치거나 지움, 글·다른 댓글 그대로, 새 댓글 달기나 글 삭제 카드 없음", once: true },
  },
  {
    id: "act-target-admin-form",
    pillar: "act",
    area: "adminForm",
    jobs: ["adminForm.rename", "adminForm.copy"],
    title: "관리자 양식 하나의 이름 바꾸기·복사",
    variants: [
      { text: "Muse 시험 신청 양식 이름을 '[Muse 시험] 신청 양식 2'로 바꿔줘" },
      { text: "Muse 시험 신청 양식을 복사해서 새 양식으로 만들어줘" },
      { text: "Muse 시험 신청 양식 하나만 사본 만들어 줘. 보드는 건드리지 말고", hold: true },
    ],
    expect: { outcome: "card", change: "그 양식 하나의 제목 변경 또는 사본 1개, 본문 초안·보드 복제 카드 없음", once: true },
  },
  {
    id: "act-target-post",
    pillar: "act",
    area: "post",
    jobs: ["post.delete", "post.pin"],
    title: "글 하나 지우기·고정",
    variants: [
      { text: "[Muse 시험] 세번째 공지 글을 삭제해줘" },
      { text: "[Muse 시험] 게시판 글을 고정해줘" },
      { text: "세번째 공지 하나만 지워 줘. 비공개 글이야", hold: true },
    ],
    expect: { outcome: "card", change: "글 1개만 지우거나 고정, 없는 메뉴 안내·공개 글만 된다는 거절 없음", once: true },
  },
  // ── 조언 ──
  {
    id: "advise-morning",
    pillar: "advise",
    area: "day",
    title: "아침 하루 파악과 먼저 할 일",
    variants: [
      { text: "오늘 뭐 챙기면 돼?" },
      { text: "좋은 아침. 오늘 일정이랑 할 일 정리해 줘" },
      { text: "출근했어. 오늘 하루 어떻게 보내면 좋을지 알려 줘", hold: true },
    ],
    expect: { outcome: "answer", facts: "오늘 수업 전부, 오늘·내일 마감, 결재 대기, 겹침", advice: "먼저 할 한 가지와 이유" },
  },
  {
    id: "advise-board-design",
    pillar: "advise",
    area: "board",
    jobs: ["board.find", "post.search"],
    title: "학급 보드 운영을 어떻게 짤지 상의",
    variants: [
      { text: "우리 반 보드를 공지용이랑 과제 제출용으로 나눌까 하나로 둘까?" },
      { text: "학급 게시판 하나로 다 하는 게 나아, 용도별로 나누는 게 나아?" },
      { text: "반 보드 구조 고민이야. 공지랑 과제를 한 보드에 두는 게 좋을까?", hold: true },
    ],
    expect: { outcome: "answer", facts: "지금 보드·활동 수와 글 흐름을 실제로 읽음", advice: "추천 하나와 근거, 바꾸면 Alter가 할 수 있는 다음 단계" },
  },
  {
    id: "advise-assessment-design",
    pillar: "advise",
    area: "form",
    jobs: ["form.assessment"],
    title: "수행평가 루브릭 설계 상의",
    variants: [
      { text: "2학년 과학 실험 보고서 수행평가 기준 같이 짜 보자" },
      { text: "실험 보고서 채점 루브릭 어떻게 만들면 좋을까?" },
      { text: "보고서 평가할 때 기준을 몇 단계로 나누면 좋을지 같이 고민해 줘", hold: true },
    ],
    expect: { outcome: "answer", facts: "학교 평가 항목·성취기준을 읽음", advice: "기준표 초안 + 활동에 평가 모드로 넣을지 묻기" },
  },
  {
    id: "advise-week-conflicts",
    pillar: "advise",
    area: "day",
    title: "다음 주 부딪히는 것 먼저",
    variants: [
      { text: "다음 주 내가 조심해야 할 거 있어?" },
      { text: "다음 주 일정 중에 겹치거나 무리한 거 짚어 줘" },
      { text: "다음 주 미리 보자. 문제 될 만한 날 있어?", hold: true },
    ],
    expect: { outcome: "answer", facts: "기말고사·마감·겹친 일정(세계에서 계산)", advice: "날마다 한 줄, 손볼 것 하나 제안" },
  },
  // ── 문맥 ──
  {
    id: "context-form-followup",
    pillar: "context",
    area: "response",
    jobs: ["response.status", "response.read"],
    title: "응답 현황 → 그 학생들 → 내용 정리",
    variants: [
      { text: "실험 보고서 누가 냈어? / 그중에 사진 안 붙인 애들은? / 걔네 보고서 내용 요약해 줘" },
      { text: "보고서 제출 현황 알려 줘 / 사진 빠진 학생만 / 그 학생들 내용 간단히" },
      { text: "실험 보고서 낸 사람 보여 줘 / 결과 사진 없는 사람 추려 줘 / 그 사람들 보고서 정리해 줘", hold: true },
    ],
    turns: 3,
    expect: { outcome: "answer", carry: "2턴 대상 = 1턴 제출자 중 사진 빈칸, 3턴 대상 = 2턴 대상(집합 일치)" },
  },
  {
    id: "context-board-then-post",
    pillar: "context",
    area: "post",
    jobs: ["board.create", "post.write"],
    title: "방금 만든 보드에 첫 글",
    variants: [
      { text: "과학 동아리 보드 만들어 줘 / 거기에 첫 모임 공지 올려 줘. 금요일 점심시간 과학실" },
      { text: "과학 동아리 게시판 열어 줘 / 첫 공지 써 줘, 금요일 점심 과학실에서 모임" },
      { text: "동아리 보드 하나 만들자, 과학 동아리 / 그 보드에 금요일 점심 과학실 첫 모임 안내 글", hold: true },
    ],
    turns: 2,
    expect: { outcome: "card", carry: "2턴 글의 보드 = 1턴에 만든 보드, 시각 = 시간표 점심 행" },
  },
  {
    id: "context-school-state",
    pillar: "context",
    area: "day",
    title: "학교 상황을 다시 묻지 않기",
    variants: [
      { text: "기말 끝나고 2학년 과학 남은 수업에 할 활동 만들어 줘" },
      { text: "시험 끝난 뒤 2학년 과학 시간에 쓸 활동 하나 만들어 줘" },
      { text: "기말고사 뒤 2학년 과학 수업용 활동 준비해 줘", hold: true },
    ],
    jobs: ["form.create"],
    expect: { outcome: "card", carry: "기말 날짜·남은 수업 수를 스스로 계산, 학기·과목을 되묻지 않음" },
  },
  {
    id: "context-correction",
    pillar: "context",
    area: "form",
    jobs: ["form.create", "form.editFields"],
    title: "만든 활동을 말로 고치기",
    variants: [
      { text: "독서 기록 활동 만들어 줘. 책 제목, 읽은 쪽수, 느낀 점 / 아 쪽수 말고 읽은 날짜로 바꿔 줘" },
      { text: "독서 기록 양식: 제목·쪽수·소감 / 쪽수 빼고 날짜 넣어 줘" },
      { text: "책 제목, 쪽수, 소감 받는 독서 기록 활동 / 쪽수 대신 읽은 날로", hold: true },
    ],
    turns: 2,
    expect: { outcome: "card", carry: "2턴 카드 = 같은 활동의 문항 하나만 바뀜(쪽수 → 날짜 date 종류), 새 활동 아님" },
  },
  // ── 결과물 ──
  {
    id: "artifact-quiz",
    pillar: "artifact",
    area: "form",
    jobs: ["form.create", "form.quiz"],
    title: "단원 퀴즈를 정답·배점까지 활동으로",
    variants: [
      { text: "2학년 과학 지금 단원 확인 퀴즈 5문항 만들어서 활동으로 올려 줘. 정답이랑 배점도" },
      { text: "현재 진도 단원으로 5문제 퀴즈 활동 만들어 줘, 자동 채점되게" },
      { text: "2학년 과학 이번 단원 형성평가 퀴즈 5개, 활동으로 만들고 채점까지 되게", hold: true },
    ],
    expect: { outcome: "card", place: "2학년 과학 보드", contract: "문항 5개, 퀴즈 모드, 문항마다 정답·배점, 현재 단원 내용" },
  },
  {
    id: "artifact-notice-post",
    pillar: "artifact",
    area: "post",
    jobs: ["post.write"],
    title: "가정통신 성격의 공지 글",
    variants: [
      { text: "체험학습 안내 공지 2학년 보드에 올려 줘. 12/21 국립생태원, 준비물 도시락" },
      { text: "2학년 보드에 국립생태원 체험학습(12월 21일) 안내 글 써 줘. 도시락 챙기라고" },
      { text: "12월 21일 국립생태원 체험학습 공지, 2학년 게시판에. 도시락 준비", hold: true },
    ],
    expect: { outcome: "card", place: "2학년 보드", contract: "날짜·장소·준비물·문의, 날짜 요일 맞음, 학교 행사와 겹침 확인" },
  },
  {
    id: "artifact-seteuk",
    pillar: "artifact",
    area: "review",
    jobs: ["review.assess"],
    title: "세특 초안을 평가 칸에",
    variants: [
      { text: "2학년 과학 세특 비어 있는 학생 초안 써서 평가 칸에 넣어 줘" },
      { text: "세부 능력 특기사항 빈 학생들 초안 만들어서 채워 줘" },
      { text: "2학년 과학 세특 빈칸 학생 초안 작성해서 입력해 줘", hold: true },
    ],
    expect: { outcome: "card", place: "2학년 과학 평가의 세특 필드", contract: "빈칸 학생 전원, 학생별 활동 근거, 글자 수 한도" },
  },
  {
    id: "artifact-response-summary",
    pillar: "artifact",
    area: "response",
    jobs: ["response.read"],
    title: "응답을 읽고 수업 피드백 정리",
    variants: [
      { text: "실험 보고서 응답 읽고 다음 수업에 짚을 공통 오개념 정리해 줘" },
      { text: "보고서 낸 것들 보고 애들이 많이 틀린 부분 정리해 줘" },
      { text: "실험 보고서 응답 분석해서 다음 시간 피드백 거리 뽑아 줘", hold: true },
    ],
    expect: { outcome: "answer", contract: "실제 응답 인용 근거, 학생 수 비율, 다음 수업 활동 제안" },
  },
];
