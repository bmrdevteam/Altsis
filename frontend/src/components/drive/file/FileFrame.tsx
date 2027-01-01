/** 화면 가득 연 파일의 틀: 위에 이름과 단추, 아래에 내용. 뒤의 목록은 그대로 있어 닫으면 있던 자리다. */
import { ReactNode, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { TDriveItem } from "types/drive";
import DriveIcon from "../DriveIcon";
import style from "./driveFile.module.scss";

type Props = {
  item: Pick<TDriveItem, "name" | "kind" | "fileType"> | null;
  /** 파일이 없을 때 창의 이름. 없으면 읽는 중으로 본다 */
  label?: string;
  /** 고치는 화면의 제목 칸. 있으면 이름 자리에 대신 놓는다 */
  title?: ReactNode;
  /** 이름 옆의 표시(함께 편집, 옛 버전) */
  badge?: ReactNode;
  /** 저장했는지 등의 상태 */
  status?: string;
  actions?: ReactNode;
  onBack: () => void;
  children: ReactNode;
};

const FileFrame = ({ item, label, title, badge, status, actions, onBack, children }: Props) => {
  const screen = useRef<HTMLElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    // 단추에 두면 Enter를 치는 순간 그 단추를 누른 것이 된다
    screen.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, []);

  return createPortal(
    <section ref={screen} tabIndex={-1} className={style.screen} aria-label={item?.name ?? label ?? i18n.t("boards:drive.loading")}>
      <header className={`${style.head} ${title ? style.headTitled : ""}`}>
        <button type="button" className={style.back} aria-label={i18n.t("boards:drive.file.back")} onClick={onBack}>
          <Svg type="chevronLeft" width="22px" height="22px" />
        </button>
        {title}
        {title && badge}
        {item && !title && (
          <>
            <DriveIcon item={item} size={32} />
            <div className={style.name}>
              <h2 title={item.name}>{item.name}</h2>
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

/** 파일이나 편집기를 읽는 동안. 뒤의 목록이 밀리거나 비치지 않게 처음부터 화면을 채운다 */
export const LoadingFrame = ({ onBack }: Pick<Props, "onBack">) => (
  <FileFrame item={null} onBack={onBack}>
    <div className={style.view}>
      <p className={style.center} role="status">
        {i18n.t("boards:drive.loading")}
      </p>
    </div>
  </FileFrame>
);

export const HeadButton = ({ icon, label, main, pressed, disabled, keepsFocus, onClick }: {
  icon: string;
  label: string;
  main?: boolean;
  pressed?: boolean;
  disabled?: boolean;
  /** 눌러도 치던 자리의 커서를 가져오지 않는다 */
  keepsFocus?: boolean;
  onClick: () => void;
}) => (
  <button type="button" className={`${style.button} ${main ? style.buttonMain : ""}`} aria-label={label} aria-pressed={pressed} disabled={disabled} onMouseDown={keepsFocus ? (event) => event.preventDefault() : undefined} onClick={onClick}>
    <Svg type={icon} width="18px" height="18px" />
    <span>{label}</span>
  </button>
);

export default FileFrame;
