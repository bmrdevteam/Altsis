import i18n from "i18n";
import { TSchool, TSchoolFormArchiveItem, teacherArchiveAccess } from "types/schools";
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
        message: i18n.t("pages:archive.access.trashed", { label }),
      };
    }
    return {
      kind: "missing",
      message: i18n.t("pages:archive.access.missing", { label }),
    };
  }
  const managerOk = isManager && form.authManager === "viewAndEdit";
  const teacherOk =
    isTeacher && !!form.authTeacher && form.authTeacher !== "undefined";
  return managerOk || teacherOk
    ? { kind: "ok" }
    : { kind: "denied", message: i18n.t("pages:archive.access.denied") };
};

/** 휴지통으로 옮긴 양식을 연 화면: 경고·이동 없이 제목과 안내만 보인다(#1379). */
export const ArchiveGoneNotice = ({ title, message }: { title?: string; message: string }) => (
  <div className={style.section}>
    <div className={style.title}>{title}</div>
    <p role="status">{message}</p>
  </div>
);

/**
 * 이 기록 항목을 지금 사용자가 고칠 수 있는지(화면 기준). 교사 「보기만」 권한이면 false.
 * 저장은 서버(services/archiveAuthority.decideArchiveEdit)가 다시 판정한다.
 */
export const canEditArchiveItem = (
  item: Partial<TSchoolFormArchiveItem> | undefined,
  isManager: boolean
) =>
  (isManager && item?.authManager === "viewAndEdit") ||
  teacherArchiveAccess(item?.authTeacher).canEdit;
