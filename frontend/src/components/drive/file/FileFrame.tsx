/** 화면 가득 연 파일의 틀: 위에 이름과 단추, 아래에 내용. 뒤의 목록은 그대로 있어 닫으면 있던 자리다. */
import { ReactNode, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { TDriveItem } from "types/drive";
import DriveIcon from "../DriveIcon";
import FileTitle from "./FileTitle";
import style from "./driveFile.module.scss";

type Props = {
  item: Pick<TDriveItem, "name" | "kind" | "fileType" | "ext"> | null;
  /** 이름을 바꿀 수 있는 사람에게만 준다 */
  onRename?: (name: string) => Promise<void>;
  /** 이름 옆의 표시(함께 편집, 옛 버전) */
  badge?: ReactNode;
  /** 저장했는지 등의 상태 */
  status?: string;
  actions?: ReactNode;
  onBack: () => void;
  children: ReactNode;
};

const FileFrame = ({ item, onRename, badge, status, actions, onBack, children }: Props) => {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    back.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, []);

  return createPortal(
    <section className={style.screen} aria-label={item?.name ?? i18n.t("boards:drive.loading")}>
      <header className={style.head}>
        <button ref={back} type="button" className={style.back} aria-label={i18n.t("boards:drive.file.back")} onClick={onBack}>
          <Svg type="chevronLeft" width="22px" height="22px" />
        </button>
        {item && (
          <>
            <DriveIcon item={item} size={32} />
            <div className={style.name}>
              <FileTitle name={item.name} ext={item.ext} onRename={onRename} />
              {badge}
            </div>
          </>
        )}
        <span className={style.status} role="status">
          {status}
        </span>
        <div className={style.actions}>{actions}</div>
      </header>
      <div className={style.body}>{children}</div>
    </section>,
    document.body,
  );
};

export const HeadButton = ({ icon, label, main, pressed, disabled, onClick }: {
  icon: string;
  label: string;
  main?: boolean;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) => (
  <button type="button" className={`${style.button} ${main ? style.buttonMain : ""}`} aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
    <Svg type={icon} width="18px" height="18px" />
    <span>{label}</span>
  </button>
);

export default FileFrame;
