/** 승인된 응답 위의 「기록에 넣기」. 고칠 수 있는 학생 기록이 없거나 아직 결재 중이면 보이지 않는다 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import { useAuth } from "contexts/authContext";
import { canEditArchiveItem } from "pages/archive/archiveAccess";
import type { TAltForm } from "types/altForm";
import type { TAltSheetRow } from "types/altSheet";
import { isSchoolManager } from "utils/schoolManager";
import RecordPopup from "./RecordPopup";
import { isSettled } from "./recordRows";

type Props = {
  form: TAltForm;
  row: TAltSheetRow;
  /** 지금 목록에 보이는 응답을 본문까지 읽는다 */
  loadAll: () => Promise<TAltSheetRow[] | null>;
};

const RecordButton = ({ form, row, loadAll }: Props) => {
  const { t } = useTranslation("forms");
  const { currentUser, currentSchool, currentRegistration } = useAuth();
  const [open, setOpen] = useState(false);
  const isManager = isSchoolManager(currentUser, currentSchool?._id);
  const isTeacher = currentRegistration?.role === "teacher";
  const items = useMemo(
    () =>
      isManager || isTeacher
        ? (currentSchool?.formArchive ?? []).filter(
            (item) =>
              item.dataType === "array" && canEditArchiveItem(item, isManager),
          )
        : [],
    [currentSchool, isManager, isTeacher],
  );
  if (!items.length || !isSettled(form, row)) return null;
  return (
    <>
      <Button
        type="ghost"
        onClick={() => setOpen(true)}
        style={{ padding: "2px 8px", fontSize: "12px" }}
      >
        {t("record.open")}
      </Button>
      {open && (
        <RecordPopup
          form={form}
          row={row}
          items={items}
          loadAll={loadAll}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
};

export default RecordButton;
