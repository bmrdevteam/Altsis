import i18n from "i18n";
import Button from "components/button/Button";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDatabase from "hooks/useDatabase";

type Props = {
  academyData: any;
  setAcademyData: React.Dispatch<any>;
};

/**
 * 게시글·양식 안내문 보기 방식 스위치 (owner).
 * 기본은 편집기와 같은 보기. 문제가 생기면 켜서 예전 보기로 바로 되돌린다.
 * API 묶음 파일(useAPIv2)이 크기 상한에 걸려 있어 여기서 바로 부른다.
 */
const DocumentViewerSetting = ({ academyData, setAcademyData }: Props) => {
  const database = useDatabase();
  const legacy = academyData?.legacyDocumentViewer === true;

  const onToggle = async () => {
    if (!window.confirm(legacy ? i18n.t("owner:docViewer.confirmEditor") : i18n.t("owner:docViewer.confirmLegacy"))) return;
    try {
      const { academy } = await database.U({
        location: `academies/${academyData.academyId}/legacy-document-viewer`,
        data: { legacyDocumentViewer: !legacy },
      });
      alert(SUCCESS_MESSAGE);
      setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return (
    <div>
      <h3 style={{ marginBottom: "12px" }}>{i18n.t("owner:docViewer.title")}</h3>
      <p style={{ color: "var(--accent-3)", marginBottom: "24px" }}>
        {i18n.t("owner:docViewer.desc")}
      </p>
      <div
        style={{
          padding: "16px",
          border: "1px solid var(--border-color)",
          borderRadius: "8px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div>
          <div style={{ fontWeight: 500 }}>{i18n.t("owner:docViewer.current")}</div>
          <div style={{ marginTop: "4px", color: "var(--accent-3)" }}>
            {legacy ? i18n.t("owner:docViewer.legacy") : i18n.t("owner:docViewer.editor")}
          </div>
        </div>
        <Button
          type="ghost"
          style={{ borderRadius: "4px", height: "32px" }}
          onClick={onToggle}
        >
          {legacy ? i18n.t("owner:docViewer.toNew") : i18n.t("owner:docViewer.toLegacy")}
        </Button>
      </div>
    </div>
  );
};

export default DocumentViewerSetting;
