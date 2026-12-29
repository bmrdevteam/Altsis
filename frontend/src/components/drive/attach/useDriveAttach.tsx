/**
 * 「자료에서 첨부」 창을 여는 일. 학원이 자료 드라이브를 켜지 않았으면 open이 null이다.
 * 고른 파일은 그 화면이 원래 쓰던 업로드로 넘기므로, 받는 형식·크기·권한은 그 화면의 것 그대로다.
 */
import { lazy, ReactNode, useState } from "react";
import useDriveEnabled from "../useDriveEnabled";
import type { TAttachWish } from "./AttachDialog";
import DriveLayer from "./DriveLayer";

const AttachDialog = lazy(() => import("./AttachDialog"));

/** 보드 화면(/boards/:id) 안이면 그 보드. 문서·홈페이지 편집기처럼 보드를 모르는 칸에서도 그 보드의 자료를 먼저 보인다. */
const boardOfPath = () => /\/boards\/([0-9a-f]{24})(?:\/|$)/.exec(window.location.pathname)?.[1];

const useDriveAttach = ({ boardId, ...wish }: TAttachWish): { open: (() => void) | null; layer: ReactNode } => {
  const enabled = useDriveEnabled();
  const [isOpen, setOpen] = useState(false);
  const layer = enabled && isOpen && (
    <DriveLayer>
      <AttachDialog {...wish} boardId={boardId ?? boardOfPath()} onClose={() => setOpen(false)} />
    </DriveLayer>
  );
  return { open: enabled ? () => setOpen(true) : null, layer };
};

export default useDriveAttach;
