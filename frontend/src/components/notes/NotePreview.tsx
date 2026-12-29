/** 메모지에 붙인 파일을 크게 본다. */
import { createPortal } from "react-dom";
import { DriveAPI } from "hooks/useDriveAPI";
import FilePreviewModal from "pages/boards/altBoard/FilePreviewModal";
import { TDriveItem } from "types/drive";

const NotePreview = ({ item, onClose }: { item: TDriveItem; onClose: () => void }) =>
  createPortal(
    <FilePreviewModal file={{ originalName: item.name, key: item.id, size: item.size }} signUrl={(view) => DriveAPI.RSignedUrl(item.id, view)} onClose={onClose} />,
    document.body,
  );

export default NotePreview;
