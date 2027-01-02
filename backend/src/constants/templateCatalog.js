/** 활동지(activity-worksheet-…). 학교급과 과목 차례대로 보인다 */
const WORKSHEETS = [
  ...["elementary", "middle", "high"].flatMap((level) => ["korean", "english", "math", "social", "science", "blank"].map((subject) => `${level}-${subject}`)),
  ...["story-map", "arrays", "water-cycle", "show-dont-tell", "ratios", "food-web", "argument", "slope", "balancing"].map((name) => `en-${name}`),
].map((name) => `activity-worksheet-${name}`);

/**
 * 소개 페이지의 「템플릿」(카탈로그)이 기본 템플릿을 나누는 갈래. 이름은 저장소 파일의 이름(backend/seed/templates/<이름>.json)이다.
 * 활동은 적지 않는다: 그 활동이 든 보드의 갈래로 간다(여러 보드에 들었으면 담긴 것이 가장 적은 보드, services/templateCatalog.js).
 * 보드에 들지 않은 활동과 문서·양식·양식 세트만 items에 적는다. 빠진 것이 있으면 templateCatalog.test.js가 알린다.
 */
export const CATALOG_CHAPTERS = [
  { key: "worksheet", boards: [], items: WORKSHEETS },
  { key: "class", boards: ["boards-class", "boards-club"], items: ["doc-parent-letter", "activity-en-counselor"] },
  { key: "family", boards: ["boards-family", "boards-consent", "boards-en-family"], items: ["doc-en-newsletter"] },
  { key: "lesson", boards: ["boards-lesson", "boards-project"], items: ["doc-lesson-plan", "doc-assessment-plan", "syllabus-semester", "timetable-5day-8period", "activity-en-exit-ticket"] },
  { key: "office", boards: ["boards-staff", "boards-en-staff", "boards-budget"], items: ["doc-event-plan", "doc-handover", "doc-en-meeting-notes"] },
  { key: "safety", boards: ["boards-safety"], items: [] },
  { key: "admission", boards: ["boards-admission", "boards-instructor"], items: ["activity-en-admission"] },
  {
    key: "record",
    boards: [],
    items: [
      "pack-certificates",
      "pack-school-record-standard-high",
      "pack-school-record-middle",
      "pack-school-record-elementary",
      "pack-project-school-high",
      "pack-university-transcript",
      "pack-us-high-school",
      "pack-us-middle-school",
      "pack-us-elementary",
    ],
  },
];
