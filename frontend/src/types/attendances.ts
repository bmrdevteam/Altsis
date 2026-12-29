/** 수업 출석 상태. 출석·지각·조퇴·결석 */
export type TAttendanceStatus = "present" | "late" | "early" | "absent";

/** 출석이 아닐 때 사유. 질병·미인정·기타 */
export type TAttendanceReason = "" | "sick" | "unexcused" | "other";

/** 수업·날짜·학생마다 한 줄 */
export type TAttendance = {
  _id: string;
  student: string;
  date: string;
  status: TAttendanceStatus;
  reason: TAttendanceReason;
  memo: string;
  updatedAt?: string;
};

export type TAttendanceBook = {
  /** 출석을 입력할 수 있는지(담당 교사·학교 관리자) */
  canEdit: boolean;
  /** 시간표와 학기 기간으로 만든 수업 날짜 "YYYY-MM-DD" */
  sessions: string[];
  /** 학기 기간(날짜 고르기의 처음·끝, #2556). 예전 서버는 주지 않는다. */
  period?: { start: string; end: string } | null;
  records: TAttendance[];
};

/** 출석부에 보일 수강생 한 명(수강 정보에서 뽑음) */
export type TAttendanceStudent = {
  student: string;
  studentName?: string;
  studentId?: string;
  studentGrade?: string;
};
