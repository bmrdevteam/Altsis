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
  TDriveVersion,
} from "types/drive";

type TQuery = Record<string, string | null | undefined>;
type TOptions = {
  query?: TQuery;
  data?: unknown;
  signal?: AbortSignal;
  onSent?: (bytes: number) => void;
  /** 답이 파일이면 */
  isFile?: boolean;
};

async function call<T>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  { query = {}, data, signal, onSent, isFile }: TOptions = {},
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
    ...(isFile ? { responseType: "arraybuffer" } : {}),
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
  RSignedUrl: (id: string, view = false, version?: string) =>
    call<{ preSignedUrl: string }>("GET", `/items/${id}/signed`, {
      query: { view: view ? "true" : undefined, version },
    }).then(({ preSignedUrl }) => preSignedUrl),
  RContent: (id: string, version?: string) =>
    call<ArrayBuffer>("GET", `/items/${id}/content`, { query: { version }, isFile: true }),
  /** 편집기가 열지 못하는 파일에서 뽑은 글 */
  RText: (id: string) => call<{ text: string; cut: boolean }>("GET", `/items/${id}/text`),
  /** 워드 파일을 HTML로. 남이 만든 글이라 그대로 화면에 넣지 않는다 */
  RHtml: (id: string) => call<{ html: string }>("GET", `/items/${id}/html`).then(({ html }) => html),
  RVersions: (id: string) =>
    call<{ versions: TDriveVersion[] }>("GET", `/items/${id}/versions`).then(({ versions }) => versions),
  RThumbs: ({ space, parent }: TDriveTarget, ids: string[]) =>
    call<{ thumbs: Record<string, string> }>("GET", "/thumbs", {
      query: { space, parent, ids: ids.join(",") },
    }).then(({ thumbs }) => thumbs),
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

  /** reuse: 같은 이름의 폴더가 있으면 그것을 받는다(폴더째 업로드) */
  CFolder: (to: TDriveTarget, name: string, reuse = false) =>
    call<{ item: TDriveItem }>("POST", "/folders", { data: { ...to, name, reuse } }).then(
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
  /** 받은 파일의 내용(글·채팅·양식에 다시 붙일 때) */
  RReceivedContent: (id: string) =>
    call<ArrayBuffer>("GET", "/received/content", { query: { id }, isFile: true }),
  /** 받은 파일(글 첨부·채팅 파일)의 사본을 내 자료에 둔다 */
  CImport: (id: string) =>
    call<{ item: TDriveItem }>("POST", "/import", { data: { id } }),

  /** 편집기에서 저장한다. base는 연 버전, lost는 편집기가 저장하지 못해 빠진 것 */
  /** over: 먼저 저장된 것을 덮는다. 같은 사람이 조금 전에 저장한 것이어도 버전 하나로 합치지 않는다. */
  UContent: (id: string, file: File, { base, lost, over }: { base: string; lost: string[]; over?: boolean }) =>
    call<{ item: TDriveItem }>("PUT", `/items/${id}/content`, {
      query: { base, lost: lost.join(","), ...(over ? { over: "1" } : {}) },
      data: file,
    }).then(({ item }) => item),
  UThumb: (id: string, version: string, picture: Blob) =>
    call<object>("PUT", `/items/${id}/thumb`, { query: { version }, data: picture }),
  CRestore: (id: string, version: string) =>
    call<{ item: TDriveItem }>("POST", `/items/${id}/versions/${version}/restore`).then(({ item }) => item),
  UCoEdit: (id: string, coEdit: boolean) =>
    call<{ item: TDriveItem }>("PATCH", `/items/${id}`, { data: { coEdit } }).then(({ item }) => item),

  /** keepBoth면 같은 이름이 있을 때 「(2)」를 붙인다 */
  UName: (id: string, name: string, { keepBoth }: { keepBoth?: boolean } = {}) =>
    call<{ item: TDriveItem }>("PATCH", `/items/${id}`, { data: { name, keepBoth } }),
  UMove: each("move"),
  CCopy: each("copy"),
  UTrash: each("trash"),
  URestore: each("restore"),
  DItem: (id: string) => call<object>("DELETE", `/items/${id}`),
};
