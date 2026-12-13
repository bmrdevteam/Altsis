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

import { CSSProperties, ReactNode, useEffect, useRef } from "react";
import { useAlterOptional } from "contexts/alterContext";
import { useAlterAvailable } from "layout/navbar/useAlterAvailable";
import Svg from "../../assets/svg/Svg";
import style from "./popup.module.scss";

type Props = {
  children: JSX.Element | JSX.Element[];
  footer?: JSX.Element | JSX.Element[];
  setState: any;
  title?: ReactNode;
  style?: CSSProperties;
  closeBtn?: boolean;
  borderRadius?: string;
  contentScroll?: boolean;
  /** content 영역 overflow (기본: contentScroll 여부에 따름) */
  contentOverflow?: "auto" | "scroll" | "hidden" | "visible";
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
  // 팝업 배경이 상단바의 Alter 버튼을 덮으므로 팝업 머리에도 여는 버튼을 둔다(#965).
  const alter = useAlterOptional();
  const canOpenAlter = useAlterAvailable();
  const setStateRef = useRef(props.setState);
  setStateRef.current = props.setState;

  // ESC로 닫는다. 바깥을 눌러 닫는 것과 같은 동작이다(#711: 캘린더 설정·일정 상세 팝업이 ESC로 닫히지 않음).
  useEffect(() => {
    const id = nextPopupId++;
    openPopups.push(id);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
      if (openPopups[openPopups.length - 1] !== id) return;
      event.preventDefault();
      setStateRef.current(false);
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
        // Alter 옆 패널이 열려 있으면 그 자리를 비운다(global.scss --alter-dock-width, #965).
        width: "calc(100vw - 48px - var(--alter-dock-width, 0px))",
        height: "calc(100vh - 48px)",
        display: "flex",
        margin: "24px",
        justifyContent: "center",
        alignItems: "center",
        zIndex: 2024,
      }}
    >
      <div className={style.popup_container} style={props.style}>
        <div className={style.popup}>
          <div className={style.title} data-popup-title>
            {props.title}
          </div>
          {alter && canOpenAlter && !alter.isOpen && (
            <button
              type="button"
              className={style.alterBtn}
              data-alter-skip
              onClick={alter.toggle}
              aria-label="Alter 열기"
              title="Alter 열기"
            >
              Alter
            </button>
          )}
          {props.closeBtn && (
            <div
              className={style.x}
              onClick={() => {
                props.setState(false);
              }}
            >
              <Svg type="x" width="24px" height="24px" />
            </div>
          )}
        </div>
        <div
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
