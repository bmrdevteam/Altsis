import { useMemo } from "react";
import axios from "axios";

/** 공유 링크의 지금 모습. 켜져 있지 않으면 token이 null이다. */
export type TPublicLink = {
  token: string | null;
  academyId: string;
  /** 짧은 주소의 이름. 정하지 않았으면 빈 글자 */
  name: string;
  /** 학원의 대표 홈페이지 */
  main: boolean;
  searchable: boolean;
  /** 이 사람이 정할 수 있는 것 */
  may: { searchable: boolean; main: boolean };
  /** 지금 대표인 다른 글의 제목 */
  mainTitle: string | null;
};
export type TLinkChange = Partial<Pick<TPublicLink, "name" | "main" | "searchable">>;

const request = async (method: "get" | "post" | "patch" | "delete", postId: string, change?: TLinkChange): Promise<TPublicLink> => {
  const { data } = await axios({
    method,
    url: `${process.env.REACT_APP_SERVER_URL}/api/posts/${postId}/public-link`,
    data: change,
    withCredentials: true,
  });
  return data;
};

const api = {
  RPostLink: (postId: string) => request("get", postId),
  CPostLink: (postId: string) => request("post", postId),
  UPostLink: (postId: string, change: TLinkChange) => request("patch", postId, change),
  DPostLink: (postId: string) => request("delete", postId),
};

export default function usePostLinkAPI() {
  return useMemo(() => api, []);
}

/** 다른 사람에게 건넬 주소. 대표나 이름을 정했으면 짧은 주소, 아니면 짐작할 수 없는 긴 주소 */
export const linkAddress = ({ token, academyId, name, main }: TPublicLink): string => {
  if (!token) return "";
  const { origin } = window.location;
  if (main) return `${origin}/sites/${academyId}`;
  return name ? `${origin}/sites/${academyId}/${name}` : `${origin}/share/${token}`;
};
