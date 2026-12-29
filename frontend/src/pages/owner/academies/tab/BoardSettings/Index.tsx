/** 소유자의 보드 화면: 보드와 드라이브 켜고 끄기, 게시글을 그리는 방식 */
import { useTranslation } from "react-i18next";
import FeatureSwitches from "components/featureSwitches/FeatureSwitches";
import Panel, { PanelRow, Segmented } from "components/panel/Panel";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDatabase from "hooks/useDatabase";
import useAcademyFeatures from "../../useAcademyFeatures";

type Props = {
  academyData: any;
  setAcademyData: React.Dispatch<any>;
};

const BoardSettings = ({ academyData, setAcademyData }: Props) => {
  const { t } = useTranslation("owner");
  const database = useDatabase();
  const { board, drive } = useAcademyFeatures({ academyData, setAcademyData });

  const changeViewer = async (viewer: "editor" | "legacy") => {
    try {
      const { academy } = await database.U({
        location: `academies/${academyData.academyId}/legacy-document-viewer`,
        data: { legacyDocumentViewer: viewer === "legacy" },
      });
      setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return (
    <>
      <FeatureSwitches features={[board, drive]} />
      <Panel>
        <PanelRow label={t("docViewer.title")}>
          <Segmented
            label={t("docViewer.title")}
            value={academyData.legacyDocumentViewer === true ? "legacy" : "editor"}
            options={[
              { value: "editor", label: t("docViewer.editor") },
              { value: "legacy", label: t("docViewer.legacy") },
            ]}
            onChange={changeViewer}
          />
        </PanelRow>
      </Panel>
    </>
  );
};

export default BoardSettings;
