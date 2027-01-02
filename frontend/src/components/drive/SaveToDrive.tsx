/** 다른 화면에서 만든 것을 내 자료의 맨 위에 새 파일로 둔다. 같은 이름이 있으면 (2)를 붙인다. 자료를 켜지 않은 학원에는 보이지 않는다. */
import { useState } from "react";
import i18n from "i18n";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import { DriveAPI } from "hooks/useDriveAPI";
import { TDriveItem } from "types/drive";
import { itemPath, MY_SPACE } from "./driveView";
import useDriveEnabled from "./useDriveEnabled";

export const saveToMine = async (file: File): Promise<TDriveItem> =>
  (await DriveAPI.CFile({ space: MY_SPACE, parent: null }, file, { keepBoth: true })).item;

type Props = { make: () => Promise<File>; className?: string; onSaved?: (item: TDriveItem) => void };

const SaveButton = ({ make, className, onSaved }: Props) => {
  const navigate = useAppNavigate();
  const [saved, setSaved] = useState<TDriveItem | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const item = await saveToMine(await make());
      setSaved(item);
      onSaved?.(item);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };
  return saved ? (
    <button type="button" className={className} title={saved.name} onClick={() => navigate(itemPath(saved.id))}>
      {i18n.t("boards:drive.save.open")}
    </button>
  ) : (
    <button type="button" className={className} disabled={busy} onClick={() => void save()}>
      {i18n.t(busy ? "boards:drive.save.saving" : "boards:drive.save.go")}
    </button>
  );
};

const SaveToDrive = (props: Props) => (useDriveEnabled() ? <SaveButton {...props} /> : null);

export default SaveToDrive;
