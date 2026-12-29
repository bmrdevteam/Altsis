/** 편집기 위에 띄우는 자료 창의 바탕. 이 창에서 치고 누른 것이 편집기의 입력으로 올라가지 않게 한다. */
import { ReactNode, Suspense, SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import style from "./driveAttach.module.scss";

const stop = (event: SyntheticEvent) => event.stopPropagation();
/** 창을 닫는 Escape는 Popup이 window에서 듣는다. */
const stopKey = (event: React.KeyboardEvent) => event.key !== "Escape" && event.stopPropagation();

const DriveLayer = ({ children }: { children: ReactNode }) =>
  createPortal(
    <div className={style.layer} onInput={stop} onChange={stop} onKeyDown={stopKey} onKeyUp={stop} onClick={stop} onMouseDown={stop} onPaste={stop}>
      <Suspense fallback={null}>{children}</Suspense>
    </div>,
    document.body,
  );

export default DriveLayer;
