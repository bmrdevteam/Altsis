/**
 * @file 외부 공유 링크 API(backend services/share). 보드 문서와 드라이브 파일이 함께 쓴다.
 * 화면 밖에서도 쓰는 DriveAPI처럼 훅이 아닌 객체로 내보낸다.
 */
import axios from "axios";
import type { TFileMode } from "components/drive/driveKinds";

export type TShareKind = "post" | "file";
export type TShareLink = {
  /** 주소에서 /share/ 뒤에 오는 글 */
  path: string;
  /** 열리는 마지막 날(YYYY-MM-DD). null이면 기한 없음 */
  until: string | null;
  download: boolean;
};
export type TShare = {
  link: TShareLink | null;
  /** 화면에서 볼 수 없는 파일이라 내려받기를 끌 수 없다 */
  needsDownload: boolean;
};

export type TSharedFile = { index: number; name: string; size?: number; /** 바깥 주소면 */ url?: string };
export type TShared = {
  school: { name: string; logo: string | null };
  title: string;
  /** 화면에 그리는 방법. null이면 그릴 수 없는 파일이다 */
  mode: TFileMode | "pdf" | "image" | null;
  download: boolean;
  /** 글로 쓴 문서의 본문 */
  content?: string;
  size?: number;
  /** pdf·그림을 보는 잠깐 쓰는 주소 */
  viewUrl?: string;
  attachments: TSharedFile[];
};

type TTarget = { kind: TShareKind; id: string; /** 내 드라이브의 파일이 어느 학교의 것으로 보일지 */ school?: string };

async function call<T>(method: "GET" | "PUT" | "DELETE", path: string, options: { params?: object; data?: object; isFile?: boolean } = {}): Promise<T> {
  const { isFile, ...rest } = options;
  const { data } = await axios.request<T>({
    method,
    url: `${process.env.REACT_APP_SERVER_URL}/api/shares/${path}`,
    withCredentials: true,
    ...(isFile ? { responseType: "arraybuffer" } : {}),
    ...rest,
  });
  return data;
}

const openPath = (academyId: string, secret: string) => `open/${encodeURIComponent(academyId)}/${encodeURIComponent(secret)}`;

export const ShareAPI = {
  RShare: ({ kind, id, school }: TTarget) => call<TShare>("GET", `${kind}/${id}`, { params: { school } }),
  UShare: ({ kind, id, school }: TTarget, change: Partial<Pick<TShareLink, "until" | "download">> = {}) =>
    call<TShare>("PUT", `${kind}/${id}`, { data: { ...change, school } }),
  DShare: ({ kind, id, school }: TTarget) => call<TShare>("DELETE", `${kind}/${id}`, { params: { school } }),
  /** 아래는 로그인 없이 연다 */
  RShared: (academyId: string, secret: string) => call<TShared>("GET", openPath(academyId, secret)),
  RSharedBody: (academyId: string, secret: string) => call<ArrayBuffer>("GET", `${openPath(academyId, secret)}/body`, { isFile: true }),
  /** 내려받는 잠깐 쓰는 주소. index가 없으면 문서·파일 자체 */
  RSharedFile: async (academyId: string, secret: string, index?: number) =>
    (await call<{ url: string }>("GET", `${openPath(academyId, secret)}/file${index === undefined ? "" : `/${index}`}`)).url,
};
