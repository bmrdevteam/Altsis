import i18n from "i18n";
import { useEffect, useState } from "react";
import useAPIv2 from "hooks/useAPIv2";
import useDocIssueAPI from "hooks/useDocIssueAPI";
import {
  getArchiveIdFromDbData,
  getIssueIdFromDbData,
  parseArchiveImageLocation,
  TArchiveFileValue,
} from "../../functions/archiveImage";
import { isImageFileCellItem } from "../../functions/fileCell";

type Props = {
  file: TArchiveFileValue;
  location: string;
  dbData?: any;
};

const ArchiveImage = ({ file, location, dbData }: Props) => {
  const { FileAPI } = useAPIv2();
  const { RDocIssueFileUrl } = useDocIssueAPI();
  const [url, setUrl] = useState("");
  const parsed = parseArchiveImageLocation(location);
  const archiveId = parsed
    ? getArchiveIdFromDbData(dbData, parsed.schoolId)
    : undefined;
  const issueId = parsed
    ? getIssueIdFromDbData(dbData, parsed.schoolId)
    : undefined;
  const isImage = isImageFileCellItem(file);
  const alt = file.originalName || i18n.t("editor:form.photo");

  useEffect(() => {
    if (!parsed || (!archiveId && !issueId) || !file.key || !isImage) {
      setUrl("");
      return;
    }

    let cancelled = false;
    const signed = issueId
      ? RDocIssueFileUrl(issueId, file.key)
      : FileAPI.RSignedUrlArchive({
          query: {
            key: file.key,
            archive: archiveId as string,
            label: parsed.label,
            fieldLabel: parsed.fieldLabel,
            fileName: file.originalName,
          },
        }).then(({ preSignedUrl }) => preSignedUrl);
    signed
      .then((preSignedUrl) => {
        if (!cancelled) setUrl(preSignedUrl || "");
      })
      .catch(() => {
        if (!cancelled) setUrl("");
      });

    return () => {
      cancelled = true;
    };
    // FileAPI is recreated each render; primitive inputs are the fetch key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location, archiveId, issueId, file.key, file.originalName, isImage]);

  // 사진이 아닌 파일은 문서에 이름만 적는다.
  if (!url || !isImage) {
    return <span>{alt}</span>;
  }

  return (
    <div style={{ margin: "auto" }}>
      <img src={url} alt={alt} />
    </div>
  );
};

export default ArchiveImage;
