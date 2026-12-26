import { TMaterialFileType } from "types/material";

/** 자료 드라이브(backend services/drive). 자리 id는 내 자료면 "me", 보드 자료면 보드 id다. */
export type TDriveSpace = {
  id: string;
  type: "user" | "board";
  /** 보드 이름. 내 자료면 빈 글 */
  name: string;
  canWrite: boolean;
  canManage: boolean;
  /** 보드 색(보드 자료만). 정하지 않았으면 빈 글 */
  color?: string;
};

export type TDriveSpaceDetail = TDriveSpace & {
  used: number;
  /** 한도가 없으면(보드 자료) null */
  limit: number | null;
  /** 보드를 보는 사람 수. 내 자료면 null */
  readers: number | null;
};

export type TDriveStep = { id: string; name: string };

export type TDriveItem = {
  id: string;
  space: string;
  parent: string | null;
  kind: "folder" | "file";
  name: string;
  createdAt: string;
  createdByName: string;
  modifiedAt: string;
  modifiedByName: string;
  /** change: 이름 바꾸기·이동·휴지통·새 버전 */
  can: { change: boolean };
  /* 파일만 */
  ext?: string;
  fileType?: TMaterialFileType;
  size?: number;
  viewable?: boolean;
  /** 폴더만: 바로 안에 든 수 */
  count?: number;
};

export type TDriveItemDetail = TDriveItem & { versions: number; totalBytes: number };
export type TDriveFound = TDriveItem & { spaceName: string; path: TDriveStep[] };
export type TDriveTrashed = Omit<TDriveItem, "can"> & {
  spaceName: string;
  trashedAt: string;
  purgeAt: string;
  can: { restore: boolean; purge: boolean };
};

export type TDriveSort = "modified" | "name" | "size";
export type TDriveOrder = "asc" | "desc";

/** 넣을 곳 */
export type TDriveTarget = { space: string; parent: string | null };

/** 여러 개를 다룬 결과. 막힌 것은 message에 오류 코드가 있다. */
export type TDriveResult = { id: string; ok: boolean; message?: string; item?: TDriveItem; toTop?: boolean };

/** 올리려는 이름과 같은 것이 이미 있다 */
export type TDriveSameName = { name: string; id: string; canVersion: boolean };

export type TDriveUsage = {
  limits: { teacher: number; student: number };
  totalBytes: number;
  people: { userId: string; userName: string; bytes: number }[];
};
