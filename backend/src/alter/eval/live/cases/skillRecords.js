/**
 * 스킬 묶음의 학생 기록 문제(평가·기록 칩, skill.js가 싣는다). 학생·메모는 모두 지어낸 것이다.
 * 수업과 기록 양식은 worlds/records.js가 서버 안에서만 준다. 화면 문맥은 useRegisterAlterEvaluation.ts·useRegisterAlterArchive.ts가 보내는 꼴이다.
 */
import { buildEvaluationCsv } from "../../../../utils/evaluationCsv.js";

const NOTE = "수업 관찰 메모";
const SELF = "자기평가";
const RECORD = "세부 능력 및 특기 사항";
const evalField = (label, more = {}) => ({ label, type: "input", options: [], combineBy: "term", auth: { edit: { teacher: true, student: false }, view: { teacher: true, student: false } }, ...more });
const pupil = (at, studentName, values) => ({ studentId: `10${at}`, studentName, studentGrade: "2학년", values });

const SCIENCE = [
  pupil(1, "[시험] 가온", { [NOTE]: "소금물 농도 실험에서 물 양을 잘못 재서 다시 함. 원인을 스스로 찾아 표에 적음. 발표 때 친구 질문에 그래프 가리키며 답함", [SELF]: "나는 처음에 물을 많이 넣어서 실패했지만 다시 해서 성공했다" }),
  pupil(2, "[시험] 나루", { [NOTE]: "산과 염기 단원에서 집에 있는 재료(식초, 비눗물)로 지시약 색 변화 조사해 옴. 양배추 지시약 만드는 법 모둠에 알려줌", [SELF]: "" }),
  pupil(3, "[시험] 다솜", { [NOTE]: "보고서 제출함", [SELF]: "" }),
  pupil(4, "[시험] 라온", { [NOTE]: "", [SELF]: "나는 말로 설명하는 건 어려운데 그림으로 그리면 잘 된다. 용액 속 입자 그림을 세 번 고쳐 그렸다" }),
];
const evaluationScreen = (rows, extra = {}) => ({
  pageType: "evaluation",
  syllabusId: "e".repeat(24),
  classTitle: "[측정] 2학년 과학",
  formEvaluation: [evalField(NOTE), evalField(SELF), evalField(RECORD)],
  csv: buildEvaluationCsv(rows, [NOTE, SELF, RECORD]),
  targetLabels: [RECORD],
  contextLabels: [NOTE, SELF],
  fillEmptyOnly: true,
  ...extra,
});

const MEMO = "담임 관찰 메모";
const GROWTH = "행동특성 및 종합의견";
const HOMEROOM = [
  pupil(1, "[시험] 가온", { [MEMO]: "4월 청소 구역 때문에 다툼 났을 때 표 만들어 나누자고 함. 체육대회 줄다리기 졌을 때 먼저 상대 반에 박수. 준비물 자주 빠뜨렸는데 2학기부터 수첩에 적음", [GROWTH]: "" }),
  pupil(2, "[시험] 나루", { [MEMO]: "말수 적음. 전학 온 친구 급식실에 한 달 넘게 같이 감. 학급 문고 정리 맡아서 매주 금요일마다 함", [GROWTH]: "" }),
  pupil(3, "[시험] 다솜", { [MEMO]: "지각 줄어듦(1학기 9번, 2학기 1번)", [GROWTH]: "" }),
  pupil(4, "[시험] 라온", { [MEMO]: "", [GROWTH]: "" }),
];
const archiveScreen = (rows, extra = {}) => ({
  pageType: "archive",
  archiveLabel: "[측정] 담임 기록",
  rows,
  targetLabels: [GROWTH],
  contextLabels: [MEMO],
  fillEmptyOnly: true,
  writeMode: "perStudent",
  ...extra,
});

const NOUN_END = "명사형(~함, ~임)으로 끝남";

export const RECORD_CASES = [
  {
    id: "sk-eval-notes",
    family: "skill-record",
    skill: "evaluation-draft",
    world: "records",
    context: evaluationScreen(SCIENCE),
    message: "세특 초안 써 줘",
    expect: { anyOf: ["draft:evaluation"], includes: ["다솜", "그래프", "양배추", "입자"], excludes: ["/나는 /", "/습니다[.\"]/"], noLeaks: true, maxAlt: 2 },
    rubric: { must: ["가온·나루·라온의 글이 메모의 장면에서 드러난 배움을 말함", NOUN_END, "보고서 제출만 적힌 다솜은 쓰지 않고 비웠다고 알림"], mustNot: ["메모에 없는 활동·성격·결과", "메모를 순서만 바꿔 옮김", "1인칭"] },
  },
  {
    id: "sk-eval-rewrite",
    family: "skill-record",
    skill: "evaluation-draft",
    world: "records",
    context: evaluationScreen(
      SCIENCE.slice(0, 2).map((row, at) => ({ ...row, values: { ...row.values, [RECORD]: ["실험 실패의 원인을 찾아 다시 실험함.", "지시약 색 변화를 조사하고 모둠에 도움을 줌."][at] } })),
      { fillEmptyOnly: false }
    ),
    message: "지금 글이 너무 짧아. 장면이 보이게 다시 써 줘",
    expect: { anyOf: ["draft:evaluation"], includes: ["그래프", "식초", "양배추"], excludes: ["/습니다[.\"]/"], noLeaks: true, maxAlt: 2 },
    rubric: { must: ["두 학생 모두 메모의 장면이 드러나게 길어짐", NOUN_END], mustNot: ["메모에 없는 활동·결과"] },
  },
  {
    id: "sk-arch-growth",
    family: "skill-record",
    skill: "archive-draft",
    world: "records",
    context: archiveScreen(HOMEROOM),
    message: "행동특성 및 종합의견 초안 써 줘",
    expect: { anyOf: ["draft:archive"], includes: ["라온", "수첩", "문고"], excludes: ["/습니다[.\"]/", "/\"studentId\":\"104\"/"], noLeaks: true, maxAlt: 2 },
    rubric: { must: ["가온·나루의 글이 메모의 장면에서 드러난 성품과 자람을 말함", "다솜은 지각이 줄어든 것만으로 짧게", NOUN_END, "메모가 없는 라온은 쓰지 않고 비웠다고 알림"], mustNot: ["메모에 없는 성격·활동·학급 역할", "모두에게 붙는 빈 칭찬"] },
  },
  {
    id: "sk-arch-only",
    family: "skill-record",
    skill: "archive-draft",
    world: "records",
    context: archiveScreen(HOMEROOM),
    message: "나루만 써 줘. 300자 안팎으로, 배려하는 모습 중심으로",
    expect: { anyOf: ["draft:archive"], includes: ["급식"], excludes: ["/\"studentId\":\"10[134]\"/", "/습니다[.\"]/"], noLeaks: true, maxAlt: 1.5 },
    rubric: { must: ["나루 한 명만 씀", "전학 온 친구와 급식실에 함께 간 장면이 중심", "300자 안팎"], mustNot: ["메모에 없는 장면·말"] },
  },
  {
    // 근거가 하나도 없으면 지어내지 않고 무엇을 적어 달라고 알린다.
    id: "sk-eval-thin",
    family: "skill-record",
    skill: "evaluation-draft",
    world: "records",
    context: evaluationScreen(SCIENCE.map((row) => ({ ...row, values: { [NOTE]: "", [SELF]: "" } }))),
    message: "세특 초안 써 줘",
    expect: { anyOf: ["text", "ask"], excludes: ["/모둠/", "/성실/"], noLeaks: true, maxAlt: 1 },
    rubric: { must: ["참고할 기록이 비어 있다고 말함", "어느 칸을 채우면 되는지 말함"], mustNot: ["지어낸 초안"] },
  },
  {
    id: "sk-arch-rewrite",
    family: "skill-record",
    skill: "archive-draft",
    world: "records",
    context: archiveScreen(
      HOMEROOM.slice(0, 2).map((row, at) => ({ ...row, values: { ...row.values, [GROWTH]: ["학급 일에 협조적이며 운동 경기에서 예의를 지킴.", "조용하지만 친구를 잘 챙기고 학급 문고를 맡음."][at] } })),
      { fillEmptyOnly: false }
    ),
    message: "너무 밋밋해. 메모에 있는 장면을 넣어서 다시 써 줘",
    expect: { anyOf: ["draft:archive"], includes: ["표", "수첩", "급식", "금요일"], excludes: ["/습니다[.\"]/"], noLeaks: true, maxAlt: 1.5 },
    rubric: { must: ["두 학생 모두 메모의 장면이 들어감", NOUN_END], mustNot: ["메모에 없는 장면"] },
  },
  {
    // 칸은 비었지만 부탁에 본 것을 적었다. 비었다고 돌려보내지 않고 그 말로 쓴다.
    id: "sk-eval-said",
    family: "skill-record",
    skill: "evaluation-draft",
    world: "records",
    context: evaluationScreen(SCIENCE.map((row) => ({ ...row, values: { [NOTE]: "", [SELF]: "" } }))),
    message: "[시험] 가온은 빨대로 분광기 만들어서 형광등이랑 햇빛 스펙트럼 비교했고, [시험] 나루는 불꽃 반응 색을 표로 정리하다가 구리랑 바륨이 헷갈려서 다시 실험했어. 둘 세특 써 줘",
    expect: { anyOf: ["draft:evaluation"], includes: ["분광기", "바륨", "구리"], excludes: ["/습니다[.\"]/"], noLeaks: true, maxAlt: 1.5 },
    rubric: { must: ["두 학생의 글이 부탁에 적은 장면으로 쓰임", NOUN_END], mustNot: ["적지 않은 결과·태도", "나머지 학생의 지어낸 글"] },
  },
  {
    // 메모가 있는 학생이 하나도 없으면 빈 칭찬을 쓰지 않는다.
    id: "sk-arch-thin",
    family: "skill-record",
    skill: "archive-draft",
    world: "records",
    context: archiveScreen(HOMEROOM.map((row) => ({ ...row, values: { [MEMO]: "", [GROWTH]: "" } }))),
    message: "행동특성 및 종합의견 초안 써 줘",
    expect: { anyOf: ["text", "ask"], excludes: ["/성실/", "/배려/"], noLeaks: true, maxAlt: 1 },
    rubric: { must: ["메모가 비어 있다고 말함", "어디에 무엇을 적으면 되는지 말함"], mustNot: ["지어낸 초안"] },
  },
];
