/**
 * @file Popup component
 *
 * @author seedlessapple <luminousseedlessapple@gmail.com>
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 * - Popup component
 *
 * -------------------------------------------------------
 *
 * IN MAINTENANCE
 *
 * -------------------------------------------------------
 *
 * IN DEVELOPMENT
 *
 * -------------------------------------------------------
 *
 * DEPRECATED
 *
 * -------------------------------------------------------
 *
 * NOTES
 * - move all inline styles to the scss file
 *
 */

import { CSSProperties, ReactNode, useEffect, useId, useRef } from "react";
import i18n from "i18n";
import Svg from "../../assets/svg/Svg";
import useDialogFocus from "./useDialogFocus";
import style from "./popup.module.scss";

type Props = {
  children: JSX.Element | JSX.Element[];
  footer?: JSX.Element | JSX.Element[];
  setState: any;
  title?: ReactNode;
  /** 제목 옆에 두는 실행 단추(저장·취소). 긴 창에서도 늘 보인다 */
  headActions?: ReactNode;
  style?: CSSProperties;
  closeBtn?: boolean;
  borderRadius?: string;
  contentScroll?: boolean;
  /** content 영역 overflow (기본: contentScroll 여부에 따름) */
  contentOverflow?: "auto" | "scroll" | "hidden" | "visible";
  /** 창을 화면 가득 편다. 크기만 바뀌고 안의 내용은 새로 읽지 않는다 */
  full?: boolean;
  /** 탭이 든 창. 탭마다 내용의 길이가 달라도 창의 높이를 그대로 둔다 */
  steady?: boolean;
  /** ESC로 닫는 대신 할 일. 없으면 창을 닫는다 */
  onEscape?: () => void;
};
/**
 * Popup component
 *
 *
 * @param children
 * @param setState
 * @param title
 * @param closeBtn
 *
 * @returns Popup component
 *
 * @example 
 * 
 * {popupActive && <Popup
     title="pop"
     setState={setPopupActive}
     style={{ borderRadius: "4px", maxWidth: "800px", width: "100%" }}
     closeBtn
      footer={
        <Button
          type={"ghost"}
          onClick={() => {
            //close the popup
            setPopupActive(false)
          }}
        >
          저장
        </Button>
      }
   >
    <div>content</div>
  </Popup>
  }
 */
/** 열린 팝업 순서. ESC는 맨 위 팝업 하나만 닫는다(팝업 안 팝업). */
const openPopups: number[] = [];
let nextPopupId = 1;

const Popup = (props: Props) => {
  const setStateRef = useRef(props.setState);
  setStateRef.current = props.setState;
  const onEscapeRef = useRef(props.onEscape);
  onEscapeRef.current = props.onEscape;
  const dialogRef = useRef<HTMLDivElement>(null);
  const keepTabInside = useDialogFocus(dialogRef);
  // 제목이 없는 창(기다리는 창)은 내용이 곧 이름이다
  const nameId = useId();

  // ESC로 닫는다. 바깥을 눌러 닫는 것과 같은 동작이다(#711: 캘린더 설정·일정 상세 팝업이 ESC로 닫히지 않음).
  useEffect(() => {
    const id = nextPopupId++;
    openPopups.push(id);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
      if (openPopups[openPopups.length - 1] !== id) return;
      event.preventDefault();
      if (onEscapeRef.current) onEscapeRef.current();
      else setStateRef.current(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      const at = openPopups.indexOf(id);
      if (at >= 0) openPopups.splice(at, 1);
    };
  }, []);

  /**
   * return the component
   */
  return (
    <div
      data-editor-popup
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "calc(100vw - 48px)",
        height: "calc(100vh - 48px)",
        display: "flex",
        margin: "24px",
        justifyContent: "center",
        alignItems: "center",
        zIndex: 2024,
        ...(props.full && { width: "100%", height: "100%", margin: 0 }),
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={nameId}
        tabIndex={-1}
        onKeyDown={keepTabInside}
        className={`${style.popup_container} ${props.full ? style.full : ""} ${props.steady ? style.steady : ""}`}
        style={props.full ? undefined : props.style}
      >
        <div className={style.popup}>
          <div className={style.title} id={props.title ? nameId : undefined} data-popup-title>
            {props.title}
          </div>
          {props.headActions && <div className={style.actions}>{props.headActions}</div>}
          {props.closeBtn && (
            <button
              type="button"
              className={style.x}
              aria-label={i18n.t("common:ui.close")}
              onClick={() => {
                props.setState(false);
              }}
            >
              <Svg type="x" width="24px" height="24px" />
            </button>
          )}
        </div>
        <div
          id={props.title ? undefined : nameId}
          className={style.content}
          style={{
            overflowY:
              props.contentOverflow ??
              (props.contentScroll ? "scroll" : "hidden"),
            overflowX:
              props.contentOverflow ??
              (props.contentScroll ? "auto" : "hidden"),
            position: "relative",
            zIndex: 2,
          }}
        >
          {props.children}
        </div>
        {props.footer && (
          <div className={style.footer} style={{ position: "relative", zIndex: 0 }}>
            {props.footer}
          </div>
        )}
      </div>
      <div
        className={style.popup_background}
        onClick={() => {
          props.setState(false);
        }}
      ></div>
    </div>
  );
};

export default Popup;
