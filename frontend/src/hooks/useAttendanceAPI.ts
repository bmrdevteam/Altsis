/**
 * @file 수업 출석부 API.
 * useAPIv2가 너무 커서(큰 파일 래칫) 따로 둔다.
 */
import useDatabase from "hooks/useDatabase";
import {
  TAttendance,
  TAttendanceBook,
  TAttendanceReason,
  TAttendanceStatus,
} from "types/attendances";

export default function useAttendanceAPI() {
  const database = useDatabase();

  /** 출석부. 교사는 모든 학생, 수강생은 자기 출석만 받는다. */
  async function RAttendanceBook(syllabus: string) {
    const data = await database.R({
      location: `attendances?syllabus=${encodeURIComponent(syllabus)}`,
    });
    return {
      canEdit: !!data?.canEdit,
      sessions: Array.isArray(data?.sessions) ? data.sessions : [],
      records: Array.isArray(data?.records) ? data.records : [],
      // 학기 기간: 날짜 고르기의 min·max와 학기 밖 날짜 막기에 쓴다(#2556 재확인: 서버가 보내도 여기서 버렸다)
      period: data?.period?.start && data?.period?.end ? { start: String(data.period.start), end: String(data.period.end) } : null,
    } as TAttendanceBook;
  }

  /** 한 칸 저장. status가 null이면 그 칸을 지운다. */
  async function UAttendance(data: {
    syllabus: string;
    student: string;
    date: string;
    status: TAttendanceStatus | null;
    reason?: TAttendanceReason;
    memo?: string;
  }) {
    const result = await database.U({ location: "attendances", data });
    return (result?.attendance ?? null) as TAttendance | null;
  }

  /** 모두 출석. 그날 아직 적지 않은 학생만 출석으로 채우고, 그날 기록 전체를 돌려준다. */
  async function CMarkAllPresent(data: { syllabus: string; date: string }) {
    const result = await database.C({ location: "attendances/mark-all", data });
    return (Array.isArray(result?.records) ? result.records : []) as TAttendance[];
  }

  return { RAttendanceBook, UAttendance, CMarkAllPresent };
}
