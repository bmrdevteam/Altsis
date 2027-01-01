/**
 * 시험 학교의 학생 한 명에게 넣을 그럴듯한 값(실제 사람이 아니다). 이름이 없는 칸에는 고를 것의 차례나 「칸 이름 값」을 넣어,
 * 양식에 칸이 늘어도 비지 않는다. 문서를 눈으로 견줄 때 긴 글과 여러 줄이 있어야 잘리고 밀리는 곳이 보인다.
 */
const LONG = "모둠에서 맡은 일을 끝까지 해내고 친구의 생각을 끌어내는 질문을 잘함. 학급의 분리배출 방법을 바꾸자고 제안해 석 달 동안 쓰레기 양을 재고 그래프로 알렸으며, 그 과정에서 자료를 꼼꼼히 모으는 태도가 돋보임. 어려워하는 친구에게 먼저 다가가 함께 풀이를 나누고, 자기 생각이 바뀐 까닭을 글로 정리하는 힘이 자람.";
const DONE = "주제를 스스로 정해 탐구 질문을 세우고 자료를 견주어 결론을 이끌어 냄. 발표에서 근거를 그래프로 보이고 질문에 차분히 답함.";

/** 한 벌 기록: 칸 이름 → 값 */
const ONE = {
  성명: "한지우", 성별: "여", 생년월일: "2010년 5월 14일", 주소: "○○시 배움로 12", "학년과 반": "2학년 1반", "입학 연월일": "2026년 3월 2일", "졸업 연월일": "2029년 2월 9일",
  "영문 이름": "Jiwoo Han", "영문 생년월일": "May 14, 2010", "영문 학년": "Grade 11", "영문 입학일": "March 2, 2026",
  "상 이름": "모범상", "받는 학생": "한지우", "칭찬하는 글": "위 학생은 맡은 일을 끝까지 해내고\n친구를 먼저 돕는 마음으로\n모두에게 본보기가 되었기에\n이 상을 주어 칭찬합니다.",
  학적사항: "2023년 3월 2일 ○○중학교 제1학년 입학", "학적 사항": "2026년 3월 2일 제1학년 입학", 특기사항: "", "특기 사항": "", 졸업대장번호: "2029-018", "졸업대장 번호": "2029-018",
  학번: "20261018", "소속 대학": "공과대학", "학과·전공": "컴퓨터공학과", "복수·부전공": "통계학과(부전공)", 학위: "공학사", "총 취득학점": "132", "평점평균(4.5 만점)": "4.12", "백분위 점수": "94.2", 기준일: "2027년 1월 1일",
  "Student Name": "Riley Kim", "Student ID": "270018", "Grade Level": "3", "Homeroom Teacher": "Morgan Choi", "School Year": "2026–27", Principal: "Avery Stone",
  "Legal Name": "Riley Kim", "Date of Birth": "May 14, 2010", "Entry Date": "Aug 20, 2024", "Graduation Date": "", "Diploma Type": "Standard", "Unweighted GPA": "3.62", "Weighted GPA": "3.91", "Cumulative Credits": "18.0", "As of": "Jan 1, 2027",
};
/** 여러 줄 기록: 칸 이름 → 줄마다의 값(모자라면 처음부터) */
const ROWS = {
  반: ["1", "3", "2"], 번호: ["18", "4", "11"], 담임성명: ["박준호", "김서연", "이정민"], 담임: ["박준호", "김서연", "이정민"], 학과: ["보통과"], 수업일수: ["190", "191", "190"],
  조치사항: ["해당 없음"], "조치결정 일자": [""],
  영역: ["자율·자치활동", "동아리활동", "진로활동"], 시간: ["24", "34", "18"], 특기사항: [LONG, DONE], "특기 사항": [LONG, DONE], "행동특성 및 종합의견": [LONG], "담임 의견": [LONG],
  수상명: ["과학탐구대회", "독서토론대회"], "등급(위)": ["최우수상(1위)", "우수상(2위)"], 등위: ["최우수상", "우수상"], 수상연월일: ["2026.05.20.", "2026.10.14."], "수상 연월일": ["2026.05.20.", "2026.10.14."], 수여기관: ["○○학교장"], "수여 기관": ["○○학교장"],
  "일자 또는 기간": ["2026.04.10.", "2026.06.02. ~ 2026.06.05."], "장소 또는 주관기관명": ["(학교)○○학교", "(개인)○○도서관"], 활동내용: ["교내 환경 정화", "어린이 책 읽어 주기"], "활동 내용": ["교내 환경 정화", "어린이 책 읽어 주기"],
  "독서 활동 상황": ["(1학기) 침묵의 봄(레이첼 카슨), 코스모스(칼 세이건)"], "독서활동 상황": ["(1학기) 침묵의 봄(레이첼 카슨), 코스모스(칼 세이건)"],
  "Days Enrolled": ["58", "61", "60", "45"], "Days Absent": ["1", "2", "0", "1"], "Days Tardy": ["0", "1", "0", "0"],
  Comment: ["Riley asks careful questions and helps the group stay on task.", "Riley wrote a full page about shade and temperature with her own measurements.", "Next year, keep practicing reading a clock at home.", "Riley led the group project and shared the work fairly."],
  School: ["Lakeside High School"], "School Year": ["2024–25"], Course: ["Algebra I", "Biology"], "Final Grade": ["A", "B"], Credits: [1, 1],
};
const ONCE = new Set(["학교폭력 조치상황 관리", "국가직무능력표준 이수상황", "자유학기활동상황"]);

export const sampleRecord = (form, { grade }) => {
  const fields = form.fields.filter((one) => !/file/.test(one.type));
  if (form.dataType === "object") return Object.fromEntries(fields.map(({ label, options }) => [label, ONE[label] ?? options?.[0] ?? `${label} 값`]));
  // 기간마다 한 줄인 기록(미국 성적표)은 기간을 모두 밟고, 학년마다인 기록은 학년마다 한 줄, 영역이 있으면 영역마다 한 줄
  const period = fields[0].options?.length;
  const grades = Array.from({ length: Number(grade) || 1 }, (_, at) => String(at + 1)).slice(-3);
  const kinds = fields.some((one) => one.label === "영역") ? 3 : 1;
  const isGrade = /^학년/.test(fields[0].label);
  const count = ONCE.has(form.label) ? 1 : (!isGrade && period) || grades.length * kinds;
  return Array.from({ length: count }, (_, at) =>
    Object.fromEntries(
      fields.map(({ label, options, type }) => {
        const listed = ROWS[label];
        if (form.label.startsWith("출결") && /특기/.test(label)) return [label, at ? "" : "감기(2)"];
        if (/^학년/.test(label)) return [label, grades[Math.floor(at / kinds) % grades.length]];
        if (listed) return [label, listed[at % listed.length]];
        if (options?.length) return [label, options[at % options.length]];
        if (/질병/.test(label)) return [label, /결석/.test(label) ? 2 : 1];
        return [label, /미인정|기타/.test(label) ? "" : /number/.test(type) ? 2 : `${label} 값`];
      })
    )
  );
};

const SCORES = { 원점수: ["92", "85", "96"], 과목평균: ["74.5", "68.2", "80.1"], 점수: ["92", "85", "96"], 수강자수: ["118"], 이수여부: ["이수"], 비고: [""], 석차등급: ["2", "3", "1"], "성취도별 분포비율": ["A(28.0) B(24.0) C(20.0) D(16.0) E(12.0)"], "Course Comment": ["Explains each step and checks the answer."] };
export const sampleCourse = ({ label, options }, { at, subject }) => {
  if (options?.length) return options[at % Math.min(options.length, 2)];
  const listed = SCORES[label];
  return listed ? listed[at % listed.length] : `(${subject.at(-1)}) ${DONE}`;
};
