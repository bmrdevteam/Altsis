import i18n from "i18n";
import Popup from "components/popup/Popup";
import Progress from "components/progress/Progress";
import Callout from "components/callout/Callout";

export type ArchiveSaveState = {
  running: boolean;
  ratio: number;
  saved: number;
  /** 저장하지 못한 학생 */
  failed: string[];
};

/** 여러 학생을 저장하는 동안의 진행과, 저장하지 못한 학생 */
const ArchiveSavePopup = ({ state, onClose }: { state: ArchiveSaveState; onClose: () => void }) => (
  <Popup setState={onClose} contentScroll closeBtn>
    <div>
      <p>
        {state.running
          ? i18n.t("pages:archive.saving")
          : i18n.t("pages:archive.savedCount", { ok: state.saved, fail: state.failed.length })}
      </p>
      <Progress
        value={state.ratio}
        style={{ margin: "12px 0px" }}
        showIconSuccess={!state.running && state.failed.length === 0}
        showIconError={!state.running && state.failed.length > 0}
      />
      {state.failed.length > 0 && (
        <Callout
          type="error"
          style={{ whiteSpace: "pre" }}
          title={i18n.t("pages:archive.unsaved")}
          description={state.failed.join("\n")}
        />
      )}
    </div>
  </Popup>
);

export default ArchiveSavePopup;
