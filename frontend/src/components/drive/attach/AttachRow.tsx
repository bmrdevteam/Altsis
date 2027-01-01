/** 첨부할 파일 한 줄. 너무 크거나 받지 않는 형식이면 고를 수 없다. */
import i18n from "i18n";
import { TMaterialFileType } from "types/material";
import DriveIcon from "../DriveIcon";
import { sizeText } from "../driveView";
import style from "../drive.module.scss";
import { ATTACH_LIMIT_BYTES, TAttachPick } from "./attachFiles";

export type TPicking = {
  q: string;
  isOn: (id: string) => boolean;
  canPick: (pick: TAttachPick) => boolean;
  onToggle: (pick: TAttachPick) => void;
};

type Props = { pick: TAttachPick; fileType?: TMaterialFileType; /** 이름 아래에 적을 것(있는 곳) */ sub?: string; picking: TPicking };

const AttachRow = ({ pick, fileType, sub, picking }: Props) => {
  const on = picking.isOn(pick.id);
  const tooBig = (pick.size ?? 0) > ATTACH_LIMIT_BYTES;
  const disabled = !on && (tooBig || !picking.canPick(pick));
  return (
    <li className={`${style.item} ${on ? style.itemOn : ""}`}>
      <label className={`${style.attachRow} ${disabled ? style.attachOff : ""}`}>
        <input type="checkbox" className={style.itemCheck} checked={on} disabled={disabled} onChange={() => picking.onToggle(pick)} />
        <DriveIcon item={{ kind: "file", fileType, ext: pick.name.split(".").pop()?.toLowerCase() }} size={30} />
        <span className={style.itemText}>
          <span className={style.itemName}>
            <span>{pick.name}</span>
          </span>
          {sub && <span className={style.itemPlace}>{sub}</span>}
        </span>
        <span>{tooBig ? i18n.t("boards:drive.attach.tooBig") : pick.size != null && sizeText(pick.size)}</span>
      </label>
    </li>
  );
};

export default AttachRow;
