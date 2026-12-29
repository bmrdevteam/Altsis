import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import { TSchoolFormArchiveField } from "types/schools";
import ArchiveToolbar from "pages/archive/ArchiveToolbar";
import { ArchiveBulkLockBanner, useArchiveBulkLockStatus } from "pages/archive/useArchiveBulkLock";
import useArchiveRecords, { ArchiveKind } from "pages/archive/useArchiveRecords";

export type MyArchiveProps = {
  editable?: boolean;
  /** 볼 학생의 등록 _id. 없으면 내 등록(본인 기록). 학부모가 자녀 기록을 볼 때 넘긴다 */
  registrationId?: string;
  /** 제목 줄의 단추 자리 */
  toolbarSlot?: HTMLElement | null;
};

const NO_FIELDS: TSchoolFormArchiveField[] = [];

/** 한 사람의 기록 화면(본인·자녀)이 함께 쓰는 것. 다른 사람의 이름과 이력은 보이지 않는다. */
export default function useMyArchive({ editable = false, registrationId, toolbarSlot }: MyArchiveProps, kind: ArchiveKind) {
  const { pid = "" } = useParams(); // archive label ex) 인적 사항
  const { currentSchool, currentRegistration } = useAuth();
  const id = registrationId ?? currentRegistration?._id;
  const registrationList = useMemo(() => (id ? [{ _id: String(id) }] : []), [id]);
  const fields = currentSchool.formArchive?.find((one) => one.label === pid)?.fields ?? NO_FIELDS;
  const records = useArchiveRecords({ pid, kind, fields, registrationList });
  const bulkStatus = useArchiveBulkLockStatus(currentSchool?._id, pid);

  const top = (
    <>
      {editable && !records.isLoading && <ArchiveToolbar slot={toolbarSlot} records={records} />}
      <ArchiveBulkLockBanner blocked={bulkStatus.blocked} holderName={bulkStatus.holderName} />
    </>
  );
  return { label: pid, fields, records, editable, top };
}
