/** 새 메모지를 펴는 단추. 메모지 판의 머리 줄에 둔다. */
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import style from "./notes.module.scss";

type Props = {
  onClick: () => void;
  /** 「+」만(좁은 일정 패널) */
  isIcon?: boolean;
};

const NoteWriteButton = ({ onClick, isIcon = false }: Props) => {
  const name = i18n.t("common:note.write");
  const size = isIcon ? "20px" : "14px";
  return (
    <button type="button" className={style.write} onClick={onClick} {...(isIcon ? { title: name, "aria-label": name } : {})}>
      <Svg type="plus" width={size} height={size} />
      {!isIcon && name}
    </button>
  );
};

export default NoteWriteButton;
