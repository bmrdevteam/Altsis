/**
 * 「자료에서 첨부」 창을 여는 일. 학원이 자료 드라이브를 켜지 않았으면 open이 null이다.
 * 고른 파일은 그 화면이 원래 쓰던 업로드로 넘기므로, 받는 형식·크기·권한은 그 화면의 것 그대로다.
 */
import { lazy, ReactNode, Suspense, SyntheticEvent, useState } from "react";
import { createPortal } from "react-dom";
import useDriveEnabled from "../useDriveEnabled";
import type { TAttachWish } from "./AttachDialog";

const AttachDialog = lazy(() => import("./AttachDialog"));

const stop = (event: SyntheticEvent) => event.stopPropagation();
/** 창을 닫는 Escape는 Popup이 window에서 듣는다. */
const stopKey = (event: React.KeyboardEvent) => event.key !== "Escape" && event.stopPropagation();

const useDriveAttach = (wish: TAttachWish): { open: (() => void) | null; layer: ReactNode } => {
  const enabled = useDriveEnabled();
  const [isOpen, setOpen] = useState(false);
  const layer =
    enabled && isOpen
      ? createPortal(
          // 편집기 안에서 열어도, 이 창에서 치고 누른 것이 편집기의 입력으로 올라가지 않게 한다.
          <div onInput={stop} onChange={stop} onKeyDown={stopKey} onKeyUp={stop} onClick={stop} onMouseDown={stop} onPaste={stop}>
            <Suspense fallback={null}>
              <AttachDialog {...wish} onClose={() => setOpen(false)} />
            </Suspense>
          </div>,
          document.body,
        )
      : null;
  return { open: enabled ? () => setOpen(true) : null, layer };
};

export default useDriveAttach;
