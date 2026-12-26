/**
 * @file 자료 드라이브 API.
 * useAPIv2가 너무 커서(큰 파일 래칫) 여기 따로 둔다. 화면 밖에서도 도는 업로드 줄(components/drive/uploadQueue.ts)이
 * 같은 함수를 쓰도록 훅이 아닌 객체로 내보낸다.
 */
import axios from "axios";
import {
  TDriveFound,
  TDriveItem,
  TDriveItemDetail,
  TDriveOrder,
  TDriveResult,
  TDriveSameName,
  TDriveSort,
  TDriveSpace,
  TDriveSpaceDetail,
  TDriveStep,
  TDriveTarget,
  TDriveTrashed,
  TDriveUsage,
} from "types/drive";

type TQuery = Record<string, string | null | undefined>;
type TOptions = {
  query?: TQuery;
  data?: unknown;
  signal?: AbortSignal;
  onSent?: (bytes: number) => void;
};

async function call<T>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  { query = {}, data, signal, onSent }: TOptions = {},
): Promise<T> {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  const { data: body } = await axios.request<T>({
    method,
    url: `${process.env.REACT_APP_SERVER_URL}/api/drive${path}`,
    params,
    data,
    signal,
    withCredentials: true,
    // 파일은 여러 조각(multipart)으로 싸지 않고 본문 그대로 보낸다.
    ...(data instanceof Blob
      ? { headers: { "Content-Type": "application/octet-stream" } }
      : {}),
    ...(onSent
      ? { onUploadProgress: (event: { loaded: number }) => onSent(event.loaded) }
      : {}),
  });
  return body;
}

export type TSchoolScope = { school?: string; season?: string };
type TSend = { signal?: AbortSignal; onSent?: (bytes: number) => void };

const each = (path: string) => (ids: string[], to?: TDriveTarget) =>
  call<{ results: TDriveResult[] }>("POST", `/items/${path}`, {
    data: { ids, ...to },
  }).then(({ results }) => results);

export const DriveAPI = {
  RSpaces: (scope: TSchoolScope) =>
    call<{ me: TDriveSpace | null; boards: TDriveSpace[] }>("GET", "/spaces", {
      query: scope,
    }),
  RSpace: (space: string, season?: string) =>
    call<TDriveSpaceDetail>("GET", `/spaces/${encodeURIComponent(space)}`, {
      query: { season },
    }),
  RItems: (
    query: TDriveTarget & {
      sort?: TDriveSort;
      order?: TDriveOrder;
      cursor?: string;
    },
  ) =>
    call<{
      space: TDriveSpace;
      path: TDriveStep[];
      items: TDriveItem[];
      nextCursor: string | null;
    }>("GET", "/items", { query }),
  RItem: (id: string) =>
    call<{ space: TDriveSpace; path: TDriveStep[]; item: TDriveItemDetail }>(
      "GET",
      `/items/${encodeURIComponent(id)}`,
    ),
  /** view면 브라우저에서 여는 주소, 아니면 내려받는 주소 */
  RSignedUrl: (id: string, view = false) =>
    call<{ preSignedUrl: string }>("GET", `/items/${id}/signed`, {
      query: { view: view ? "true" : undefined },
    }).then(({ preSignedUrl }) => preSignedUrl),
  RSearch: (query: TSchoolScope & { q: string; space?: string }) =>
    call<{ items: TDriveFound[]; more: boolean }>("GET", "/search", { query }),
  RTrash: (scope: TSchoolScope) =>
    call<{ items: TDriveTrashed[] }>("GET", "/trash", { query: scope }).then(
      ({ items }) => items,
    ),
  RUsage: (school: string) =>
    call<TDriveUsage>("GET", "/usage", { query: { school } }),
  ULimits: (data: { school: string; teacher: number; student: number }) =>
    call<{ limits: TDriveUsage["limits"] }>("PUT", "/limits", { data }),

  CFolder: (to: TDriveTarget, name: string) =>
    call<{ item: TDriveItem }>("POST", "/folders", { data: { ...to, name } }).then(
      ({ item }) => item,
    ),
  CSameNames: (to: TDriveTarget, names: string[]) =>
    call<{ same: TDriveSameName[] }>("POST", "/files/check", {
      data: { ...to, names },
    }).then(({ same }) => same),
  CFile: (
    to: TDriveTarget,
    file: File,
    { keepBoth, ...send }: TSend & { keepBoth: boolean },
  ) =>
    call<{ item: TDriveItem }>("POST", "/files", {
      query: { ...to, name: file.name, keepBoth: keepBoth ? "true" : undefined },
      data: file,
      ...send,
    }),
  CVersion: (id: string, file: File, send: TSend) =>
    call<{ item: TDriveItem }>("POST", `/items/${id}/versions`, {
      query: { name: file.name },
      data: file,
      ...send,
    }),
  /** 받은 파일(글 첨부·채팅 파일)의 사본을 내 자료에 둔다 */
  CImport: (id: string) =>
    call<{ item: TDriveItem }>("POST", "/import", { data: { id } }),

  UName: (id: string, name: string) =>
    call<{ item: TDriveItem }>("PATCH", `/items/${id}`, { data: { name } }),
  UMove: each("move"),
  CCopy: each("copy"),
  UTrash: each("trash"),
  URestore: each("restore"),
  DItem: (id: string) => call<object>("DELETE", `/items/${id}`),
};
