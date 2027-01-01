import i18n from "i18n";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import style from "../../../editor.module.scss";
import { FILE_CELL_MAX_LIMIT, resolveFileCellMax } from "../../../functions/fileCell";
import { CellData } from "../../../types";

type Props = {
  cell: CellData;
  onChange: (patch: Partial<CellData>) => void;
};

/** 표 셀 설정 가운데 파일셀의 칸들 */
const FileCellSettings = ({ cell, onChange }: Props) => (
  <>
    <div className={style.grid_item}>
      <label>{i18n.t("editor:cell.displayName")}</label>
      <input
        type="text"
        value={cell.name ?? ""}
        placeholder={i18n.t("editor:cell.optional")}
        onChange={(e) => onChange({ name: e.target.value })}
      />
    </div>
    <div className={style.grid_item}>
      <label>{i18n.t("editor:cell.accept")}</label>
      <select
        value={cell.fileAccept ?? "any"}
        style={{
          height: "28px",
          fontSize: "12px",
          backgroundColor: "var(--background-color)",
          border: "none",
          borderRadius: "6px",
          padding: "0 8px",
          color: "var(--accent-1)",
        }}
        onChange={(e) =>
          onChange({
            fileAccept: e.target.value as "any" | "image",
          })
        }
      >
        <option value="any">{i18n.t("editor:cell.anyFile")}</option>
        <option value="image">{i18n.t("editor:cell.imageOnly")}</option>
      </select>
    </div>
    <div className={style.grid_item}>
      <label>{i18n.t("editor:cell.maxCount")}</label>
      <input
        type="number"
        min={1}
        max={FILE_CELL_MAX_LIMIT}
        value={resolveFileCellMax(cell.maxFiles)}
        onChange={(e) =>
          onChange({
            maxFiles: resolveFileCellMax(e.target.value),
          })
        }
      />
    </div>
    <div className={style.grid_item}>
      <label>{i18n.t("editor:panel.required")}</label>
      <ToggleSwitch ariaLabel={i18n.t("editor:panel.required")}
        checked={!!cell.required}
        onChange={(e: boolean) => onChange({ required: e })}
      />
    </div>
  </>
);

export default FileCellSettings;
