import { useMemo } from "react";
import axios from "axios";

/** 홈페이지 글의 공유 링크. 켜져 있지 않으면 null이다. */
const request = async (method: "get" | "post" | "delete", postId: string): Promise<string | null> => {
  const { data } = await axios({
    method,
    url: `${process.env.REACT_APP_SERVER_URL}/api/posts/${postId}/public-link`,
    withCredentials: true,
  });
  return data.token;
};

const api = {
  RPostLink: (postId: string) => request("get", postId),
  CPostLink: (postId: string) => request("post", postId),
  DPostLink: (postId: string) => request("delete", postId),
};

export default function usePostLinkAPI() {
  return useMemo(() => api, []);
}
