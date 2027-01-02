/** 템플릿마다 누가 내고 누가 결재하는지. 여기 없는 활동은 학생이 낸다. */
const STAFF = ["기안", "지출 품의", "근무 신청", "시설·기자재 예약", "고장 수리 요청", "안전사고 보고", "지출 정산", "견적 비교", "채용 면접 심사표", "시설 안전 점검", "출장·연수 보고", "상장 추천", "예산 요구서", "수업 나눔 기록", "상담 기록", "보건실 방문 기록", "학교운영위원회 심의 결과", "안전교육 실시 기록", "체험학습 사전답사 보고", "회의록", "행사 결과 보고", "상장", "강사 수당 청구", "Work Order Request", "Student Support Referral", "Incident Report", "Expense Reimbursement", "Staff Leave Request"];
const FAMILY = ["행사·체험학습 참가 동의서", "개인정보 수집·이용 동의서", "민원·건의", "입학 설명회 신청", "학교 방문 신청", "입학 원서", "입학 등록 확인서", "Application for Admission", "투약 의뢰서", "학부모 상담 예약", "Absence Note", "Field Trip Permission", "Health and Emergency Information", "Media and Technology Agreement", "통학 차량 신청", "교육비 지원 신청", "학교 교육 만족도 조사", "Medication Authorization", "Conference Sign-Up", "Family Volunteer Sign-Up"];

/** 내는 사람과, 같은 역할의 다른 사람(남의 응답이 보이는지 보는 눈) */
export const castOf = (title) =>
  STAFF.includes(title) ? { role: "교사", by: "teacher2", other: "student2" } : FAMILY.includes(title) ? { role: "학부모", by: "parent1", other: "parent2" } : { role: "학생", by: "student1", other: "student2" };

export const PASSWORDS = { teacher1: "Teacher1!", teacher2: "Teacher1!", admin1: "Teacher1!", student1: "Student1!", student2: "Student1!", parent1: "Parent1!", parent2: "Parent1!" };
