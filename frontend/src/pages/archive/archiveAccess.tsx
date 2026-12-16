import { TSchool } from "types/schools";
import style from "style/pages/archive.module.scss";

export type ArchiveAccess =
  | { kind: "ok" }
  | { kind: "trashed" | "denied" | "missing"; message: string };

type Props = {
  school?: Pick<TSchool, "formArchive" | "deletedFormArchive"> | null;
  label?: string;
  isManager: boolean;
  isTeacher: boolean;
};

/**
 * 기록 화면을 열 수 있는지 판단한다.
 * 휴지통으로 옮긴 양식은 화면에 머문 채 그렇게 알린다(#1379). 예전에는 「찾지 못했습니다」 경고 뒤 캘린더로 보내
 * Alter가 휴지통으로 옮긴 직후 성공한 일이 실패처럼 보이고 대화도 닫혔다.
 */
export const archiveAccess = ({
  school,
  label,
  isManager,
  isTeacher,
}: Props): ArchiveAccess => {
  const form = school?.formArchive?.find((item) => item.label === label);
  if (!form) {
    if (school?.deletedFormArchive?.some((item) => item.label === label)) {
      return {
        kind: "trashed",
        message: `기록 양식 「${label}」은(는) 휴지통에 있습니다. 학교 관리 「기록」 탭의 휴지통에서 복원하거나 완전히 삭제할 수 있습니다.`,
      };
    }
    return {
      kind: "missing",
      message: `기록 양식 「${label}」을(를) 찾지 못했습니다. 학교 관리 「기록」 탭에서 이름을 확인해 주세요.`,
    };
  }
  const managerOk = isManager && form.authManager === "viewAndEdit";
  const teacherOk =
    isTeacher && !!form.authTeacher && form.authTeacher !== "undefined";
  return managerOk || teacherOk
    ? { kind: "ok" }
    : { kind: "denied", message: "접근 권한이 없습니다." };
};

/** 휴지통으로 옮긴 양식을 연 화면: 경고·이동 없이 제목과 안내만 보인다(#1379). */
export const ArchiveGoneNotice = ({ title, message }: { title?: string; message: string }) => (
  <div className={style.section}>
    <div className={style.title}>{title}</div>
    <p role="status">{message}</p>
  </div>
);
