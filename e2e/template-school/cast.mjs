/** 템플릿마다 누가 내고 누가 결재하는지. 여기 없는 활동은 학생이 낸다. */
const STAFF = ["기안", "지출 품의", "근무 신청", "시설·기자재 예약", "고장 수리 요청", "안전사고 보고", "지출 정산", "견적 비교", "채용 면접 심사표", "시설 안전 점검", "출장·연수 보고", "Work Order Request", "Student Support Referral"];
const FAMILY = ["행사·체험학습 참가 동의서", "개인정보 수집·이용 동의서", "민원·건의", "투약 의뢰서", "학부모 상담 예약", "Absence Note", "Field Trip Permission", "Health and Emergency Information", "Media and Technology Agreement"];

/** 내는 사람과, 같은 역할의 다른 사람(남의 응답이 보이는지 보는 눈) */
export const castOf = (title) =>
  STAFF.includes(title) ? { role: "교사", by: "teacher2", other: "student2" } : FAMILY.includes(title) ? { role: "학부모", by: "parent1", other: "parent2" } : { role: "학생", by: "student1", other: "student2" };

export const PASSWORDS = { teacher1: "Teacher1!", teacher2: "Teacher1!", admin1: "Teacher1!", student1: "Student1!", student2: "Student1!", parent1: "Parent1!", parent2: "Parent1!" };
