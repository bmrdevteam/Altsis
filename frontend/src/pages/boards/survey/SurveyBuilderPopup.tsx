import Popup from "components/popup/Popup";
import Button from "components/button/Button";
import SurveyBuilder from "./SurveyBuilder";
import { useTranslation } from "react-i18next";
import { TSurvey } from "types/survey";

type Props = {
  setState: (state: boolean) => void;
  survey: TSurvey | null;
  onChange: (survey: TSurvey | null) => void;
  postId?: string;
};

const SurveyBuilderPopup = ({
  setState,
  survey,
  onChange,
  postId,
}: Props) => {
  const { t } = useTranslation("boards");
  return (
    <Popup
      setState={setState}
      title={t("survey.settingsTitle")}
      closeBtn
      contentScroll
      style={{ maxWidth: "720px", width: "100%" }}
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Button type="ghost" onClick={() => setState(false)}>
            {t("survey.done")}
          </Button>
        </div>
      }
    >
      <SurveyBuilder
        survey={survey}
        onChange={onChange}
        postId={postId}
        hideToggle
      />
    </Popup>
  );
};

export default SurveyBuilderPopup;
