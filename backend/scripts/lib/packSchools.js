/** 양식 세트마다 시험할 학교: 세트가 읽는 학기 이름과 교과 머리를 그대로 쓴다. 과목은 표가 갈라지는 자리를 모두 밟게 고른다. */
export const PACK_SCHOOLS = Object.freeze([
  { schoolId: "trialelem", name: "시험초등학교", pack: "초등학교 생활기록부", terms: ["1학기", "2학기"], heads: ["교과"], courses: [["국어"], ["수학"], ["음악"]], grade: "6", years: 3 },
  { schoolId: "trialmiddle", name: "시험중학교", pack: "중학교 생활기록부", terms: ["1학기", "2학기"], heads: ["교과", "과목"], courses: [["국어", "국어"], ["수학", "수학"], ["체육", "체육"]], grade: "3", years: 3 },
  { schoolId: "trialuniv", name: "시험대학교", pack: "대학교 성적증명서", terms: ["1학기", "2학기"], heads: ["영역", "교과목"], courses: [["전공", "자료구조"], ["교양", "글쓰기"], ["전공", "선형대수"]], grade: "2", years: 2 },
  { schoolId: "trialusel", name: "Trial Elementary", pack: "U.S. Elementary Report Card", terms: ["Trimester 1", "Trimester 2", "Trimester 3"], heads: ["Subject", "Standard"], courses: [["Reading", "Finds the main idea"], ["Math", "Adds fractions"], ["Science", "Plans a fair test"]], grade: "3" },
  { schoolId: "trialusms", name: "Trial Middle School", pack: "U.S. Middle School Report Card", terms: ["Quarter 1", "Quarter 2", "Quarter 3", "Quarter 4"], heads: ["Subject", "Course"], courses: [["English", "English 7"], ["Math", "Pre-Algebra"], ["Science", "Life Science"]], grade: "7" },
  { schoolId: "trialcert", name: "증명서학교", pack: "증명서와 상장", terms: ["1학기"], heads: ["교과"], courses: [["국어"]], grade: "2" },
  { schoolId: "trialhigh", name: "시험고등학교", pack: "학교생활기록부 표준 (고등)", terms: ["1학기", "2학기"], heads: ["교과", "과목"], courses: [["국어", "문학"], ["수학", "미적분"], ["과학", "물리학"], ["체육", "운동과 건강"]], grade: "3", years: 3 },
  { schoolId: "trialproject", name: "시험프로젝트학교", pack: "프로젝트 학교 방식 (고등)", terms: ["1학기", "2학기"], heads: ["교과"], courses: [["국어"], ["수학"], ["프로젝트"]], grade: "3", years: 3 },
  { schoolId: "trialushs", name: "Trial High School", pack: "U.S. High School", terms: ["Semester 1", "Semester 2"], heads: ["Subject", "Course"], courses: [["English", "English III"], ["Math", "Algebra II"], ["Science", "Chemistry"], ["Arts", "Studio Art"]], grade: "11", years: 3, yearOf: (year) => `${year}–${(year % 100) + 1}` },
]);
