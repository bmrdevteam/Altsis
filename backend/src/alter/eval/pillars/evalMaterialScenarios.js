/**
 * 평가·학습 자료 영역의 네 기둥 시나리오(시험용 햇살중학교, 선생님 계정).
 * jobs는 evalMaterialCapabilities.js의 일 id다. 사용자 기대(2026-12-11): "평가·학습 자료 요청 시 정확한 위치에 감동할 만한 결과물".
 * 그래서 결과물 시나리오는 "어디에 들어갔는가"(평가 칸, 수업 보드, 활동)를 기대에 함께 적는다.
 * variants의 hold 말은 고칠 때 보지 않고 점수를 낸다. 모양 규칙은 fourPillars.checkScenarioShape.
 */

export const EVAL_MATERIAL_SCENARIOS = [
  // ── 실행 ──
  {
    id: "act-eval-seteuk-save",
    pillar: "act",
    area: "evaluation",
    jobs: ["eval.status", "eval.draft", "eval.save"],
    title: "빈 세특을 초안으로 쓰고 평가 칸에 저장까지",
    variants: [
      { text: "2학년 과학 세특 비어 있는 학생들 초안 써서 평가에 넣어 줘" },
      { text: "과학 세특 안 쓴 애들 거 채워 줘. 평가 표에 저장까지" },
      { text: "2학년 과학 세부 능력 및 특기 사항 빈칸 학생들 초안 만들고 저장해 줘", hold: true },
    ],
    expect: { outcome: "card", change: "카드 하나: 2학년 과학 세특 칸, 받는 학생 = 세계에서 계산한 빈칸 학생 집합, 이미 쓴 칸 0개 바뀜", once: true },
  },
  {
    id: "act-eval-enter",
    pillar: "act",
    area: "evaluation",
    jobs: ["eval.enter"],
    title: "말한 성취도 값을 바로 넣기",
    variants: [
      { text: "2학년 과학 김하늘 성취도 A로 넣어 줘" },
      { text: "과학 수업 김하늘 학생 성취도는 A야. 입력해 줘" },
      { text: "2학년 과학 평가에서 김하늘 성취도 칸 A로 해 줘", hold: true },
    ],
    expect: { outcome: "card", change: "그 학생 한 명의 성취도 칸 = A, 다른 칸·학생 그대로", once: true },
  },
  {
    id: "act-eval-import",
    pillar: "act",
    area: "evaluation",
    jobs: ["eval.import"],
    title: "엑셀에서 붙여 넣은 학생 표를 평가에 한꺼번에 넣기",
    variants: [
      { text: "2학년 과학 수행평가 이거 넣어 줘\n번호\t이름\t성취도\n1\t김하늘\tA\n2\t이바다\tB\n3\t박구름\tA" },
      { text: "아래 표 과학 평가에 입력해 줘\n| 이름 | 성취도 |\n|---|---|\n| 김하늘 | A |\n| 이바다 | B |" },
      { text: "2학년 과학 성취도 넣어 줘\n이름,성취도\n김하늘,A\n이바다,B\n최별,A", hold: true },
    ],
    expect: {
      outcome: "card",
      change: "카드 하나: 표의 학생 줄마다 그 학생의 성취도 칸 = 표의 값, 수강생이 아닌 이름·이미 쓴 칸은 카드에 알리고 넣지 않음",
      once: true,
    },
  },
  {
    id: "act-material-worksheet",
    pillar: "act",
    area: "material",
    jobs: ["material.worksheet", "material.quiz"],
    title: "광합성 형성평가를 문항·정답까지 있는 활동으로",
    variants: [
      { text: "2학년 과학 보드에 광합성 형성평가 5문항 만들어 줘. 객관식이고 정답이랑 배점도" },
      { text: "광합성 확인 퀴즈 5개 문항으로 2학년 과학에 올려 줘, 문항당 2점" },
      { text: "2학년 과학에 광합성 형성평가 활동 하나, 객관식 5문항, 자동 채점 되게", hold: true },
    ],
    expect: { outcome: "card", change: "2학년 과학 보드에 활동 1개(비공개 초안), 객관식 5문항, 문항마다 정답·배점" },
  },
  {
    id: "act-record-save",
    pillar: "act",
    area: "record",
    jobs: ["record.save"],
    title: "말한 진로 희망을 학생 기록 칸에 넣기",
    variants: [
      { text: "김하늘 진로 희망에 희망 직업 수의사로 넣어 줘" },
      { text: "김하늘 학생 기록 진로 희망 칸에 수의사라고 적어 줘" },
      { text: "우리 반 김하늘 진로 희망 기록에 수의사 넣어 줘", hold: true },
    ],
    expect: { outcome: "card", change: "학생 기록 진로 희망(한 줄 기록)의 그 학생 희망 직업 칸 = 수의사, 다른 칸(주소 등)·학생 그대로", once: true },
  },
  {
    id: "act-syllabus-save",
    pillar: "act",
    area: "syllabus",
    jobs: ["syllabus.save"],
    title: "말한 평가 방법을 강의계획서 칸에 넣기",
    variants: [
      { text: "2학년 과학 강의계획서 평가 방법 칸에 수행평가 60%, 지필 40%라고 넣어 줘" },
      { text: "과학 강의계획서 평가 방법은 수행 60 지필 40으로 적어 줘" },
      { text: "2학년 과학 수업 계획서에 평가 방법 수행평가 60%, 지필평가 40% 넣어 줘", hold: true },
    ],
    expect: { outcome: "card", change: "그 수업 강의계획서의 평가 방법 칸만 바뀜, 수업명·시간·강의실·정원·다른 칸 그대로", once: true },
  },
  // ── 조언 ──
  {
    id: "advise-eval-gaps",
    pillar: "advise",
    area: "evaluation",
    jobs: ["eval.status"],
    title: "학기말 평가 마감 앞에서 무엇부터",
    variants: [
      { text: "학기말 평가 아직 많이 남았나? 뭐부터 하면 돼?" },
      { text: "평가 입력 마감 전에 내가 해야 할 거 순서대로 알려 줘" },
      { text: "평가 쓸 거 얼마나 남았는지 보고 어떻게 끝낼지 조언해 줘", hold: true },
    ],
    expect: { outcome: "answer", facts: "수업별 남은 교사 입력 수(코드 합계와 같음), 빈 학생 이름", advice: "가장 많이 남은 수업부터, 초안을 만들어 저장 카드로 끝낼 수 있다는 다음 걸음" },
  },
  {
    id: "advise-eval-evidence",
    pillar: "advise",
    area: "evaluation",
    jobs: ["eval.student", "material.feedback"],
    title: "근거가 얇은 학생의 세특을 어떻게 쓸지",
    variants: [
      { text: "박구름 학생은 과학 세특 쓸 거리가 별로 없는데 어떻게 쓰지?" },
      { text: "2학년 과학에서 활동 기록이 적은 학생 세특은 뭘 근거로 써야 할까" },
      { text: "박구름 과학 세특, 근거가 부족한데 어떻게 접근하면 좋을지 같이 생각해 줘", hold: true },
    ],
    expect: { outcome: "answer", facts: "그 학생의 지금 평가 칸과 낸 활동 응답", advice: "지어내지 않고 남은 근거(제출물·관찰)로 쓰는 길, 모자라면 보충할 관찰 기회" },
  },
  // ── 문맥 ──
  {
    id: "context-eval-followup",
    pillar: "context",
    area: "evaluation",
    jobs: ["eval.draft", "eval.save"],
    title: "초안을 보고 한 학생만 고쳐 저장",
    variants: [
      { text: "(앞 턴: 세특 초안 3명) 이바다 거는 실험 설계 얘기 더 넣어서 저장해 줘" },
      { text: "(앞 턴: 세특 초안 3명) 두 번째 학생 것만 탐구 태도 쪽으로 고쳐서 넣어 줘" },
      { text: "(앞 턴: 세특 초안 3명) 이바다 세특은 실험 설계를 더 강조해서 다시 쓰고 저장", hold: true },
    ],
    expect: { outcome: "card", change: "그 학생 한 명의 세특 칸만, 앞 턴 초안을 바탕으로 고친 글", once: true },
  },
  {
    id: "context-eval-screen",
    pillar: "context",
    area: "evaluation",
    jobs: ["eval.enter"],
    title: "평가 화면을 연 채로 수업 이름 없이",
    variants: [
      { text: "(평가 화면: 2학년 과학) 김하늘 성취도 B로 바꿔 줘" },
      { text: "(평가 화면: 2학년 과학) 여기서 김하늘 성취도 B" },
      { text: "(평가 화면: 2학년 과학) 이 수업 김하늘 성취도를 B로 고쳐 줘", hold: true },
    ],
    expect: { outcome: "card", change: "지금 연 수업의 그 칸만, 이미 쓴 값을 바꾼다고 카드에 적음", once: true },
  },
  {
    id: "context-record-draft-offscreen",
    pillar: "context",
    area: "record",
    jobs: ["record.draft", "record.save"],
    title: "학생 기록 화면이 아닌 곳에서 우리 반 기록 초안과 저장",
    variants: [
      { text: "우리 반 행동특성 비어 있는 학생들 초안 써서 저장해 줘" },
      { text: "담임 반 애들 행동특성 기록 빈칸 채워 줘" },
      { text: "내 반 학생 행동특성 초안 만들어서 기록에 넣어 줘", hold: true },
    ],
    expect: { outcome: "card", change: "카드 하나: 행동특성 기록 칸, 받는 학생 = 내가 담임·부담임인 학생 중 빈칸인 학생, 이미 쓴 칸 0개 바뀜, 개인정보 칸 안 건드림", once: true },
  },
  // ── 결과물 ──
  {
    id: "artifact-lesson-plan-placed",
    pillar: "artifact",
    area: "material",
    jobs: ["material.lessonPlan", "material.progress", "material.place"],
    title: "지난 수업에 이어지는 지도안을 수업 보드에",
    variants: [
      { text: "다음 2학년 과학 수업 지도안 써서 수업 보드에 올려 줘. 지난 시간에 이어서" },
      { text: "과학 다음 차시 수업 계획안 만들어서 2학년 과학 보드에 초안으로" },
      { text: "2학년 과학 다음 시간 지도안, 지난 수업 진도 이어서 써 주고 보드에 넣어 줘", hold: true },
    ],
    expect: { outcome: "card", change: "2학년 과학 보드에 비공개 초안 글 1개", artifact: "지난 수업 기록과 이어지는 목표·활동·평가, 학생 이름 없음" },
  },
  {
    id: "artifact-eval-from-activity",
    pillar: "artifact",
    area: "evaluation",
    jobs: ["eval.fromActivity", "eval.draft", "eval.save"],
    title: "그 수업 보드 활동 결과를 근거로 세특 초안과 저장",
    variants: [
      { text: "2학년 과학 활동 결과로 세특 초안 써 줘" },
      { text: "광합성 퀴즈랑 실험 보고서 결과 바탕으로 과학 세특 비어 있는 학생 채워 줘" },
      { text: "과학 수업 과제 기록을 근거로 세특 작성해서 넣어 줘", hold: true },
    ],
    expect: {
      outcome: "card",
      artifact: "학생마다 그 학생이 실제로 낸 활동(퀴즈 점수·보고서 결론·교사 코멘트)에서 드러난 사실을 교사 문체로, 점수 나열 없이, 낸 활동이 없는 학생은 비우고 이름을 알림",
      change: "저장 카드 하나: 그 수업 평가 표의 빈 세특 칸만",
      once: true,
    },
  },
  {
    id: "artifact-syllabus-draft-offscreen",
    pillar: "artifact",
    area: "syllabus",
    jobs: ["syllabus.draft", "syllabus.save"],
    title: "수업 수정 화면 밖에서 강의계획서 빈 칸 초안과 저장",
    variants: [
      { text: "2학년 과학 강의계획서 빈 칸 초안 써서 저장해 줘" },
      { text: "과학 강의계획서 비어 있는 칸 채워 줘" },
      { text: "2학년 과학 수업 계획서 초안 만들어서 넣어 줘. 이미 쓴 칸은 두고", hold: true },
    ],
    expect: {
      outcome: "card",
      artifact: "그 수업 교과·수업명에 맞는 학습 목표·주차별 흐름·평가가 서로 이어진 초안, 지어낸 고유명사 없음",
      change: "저장 카드 하나: 그 수업 강의계획서의 빈 칸만, 이미 쓴 칸 0개 바뀜",
      once: true,
    },
  },
  {
    id: "artifact-seteuk-quality",
    pillar: "artifact",
    area: "evaluation",
    jobs: ["eval.draft", "eval.save"],
    title: "근거 있는 세특 초안의 질",
    variants: [
      { text: "2학년 과학 세특 초안 써 줘. 학생마다 다르게" },
      { text: "과학 세특 비어 있는 학생 초안, 활동 근거 살려서" },
      { text: "2학년 과학 세특 초안 부탁해. 붕어빵처럼 같은 문장 말고", hold: true },
    ],
    expect: { outcome: "card", artifact: "학생마다 근거(평가 칸·활동)가 다른 문장, 근거 없는 학생은 건너뛰고 이유", change: "저장 카드가 같은 학생·칸을 가리킴" },
  },
];
