import { useMemo } from "react";
import axios from "axios";

const request = (location: string) =>
  axios.get<ArrayBuffer>(`${process.env.REACT_APP_SERVER_URL}/api/${location}`, { responseType: "arraybuffer", withCredentials: true });

/** 원본 파일의 내용을 받는 요청. 서명 주소는 다른 도메인이라 화면이 내용을 읽지 못해 서버를 거친다. */
const readFile = async (location: string): Promise<ArrayBuffer> => (await request(location)).data;

export type TAcademySite = { html: string; searchable: boolean };

/** 고른 워드 파일은 HTML로, 한글 파일은 글자만 받는다. 서버는 읽기만 하고 저장하지 않는다. */
export const readDocumentFile = async (file: File): Promise<{ html: string } | { text: string }> => {
  const data = new FormData();
  data.append("file", file);
  const answer = await axios.post(`${process.env.REACT_APP_SERVER_URL}/api/files/document-read`, data, { withCredentials: true });
  return answer.data;
};

const academySitePath = (academyId: string, name: string) => `sites/${encodeURIComponent(academyId)}/page/${encodeURIComponent(name)}`;
/** 그 홈페이지의 문서가 바로 열리는 서버 주소. 검색에는 이 주소가 나온다. */
export const academySiteUrl = (academyId: string, name = "") => `${process.env.REACT_APP_SERVER_URL}/api/${academySitePath(academyId, name)}`;

const api = {
  /** 파일이 원본인 글의 원본. 글을 읽을 수 있는 사람만 받는다. */
  RPostSource: (postId: string) => readFile(`posts/${postId}/source`),
  /** 공유 링크로 여는 홈페이지. 로그인 없이 받는다. */
  RSharedSite: (token: string) => readFile(`posts/public/${encodeURIComponent(token)}`),
  /** 짧은 주소로 여는 홈페이지. 이름이 없으면 학원의 대표 홈페이지. 로그인 없이 받는다. */
  RAcademySite: async (academyId: string, name = ""): Promise<TAcademySite> => {
    const { data, headers } = await request(academySitePath(academyId, name));
    return { html: new TextDecoder().decode(data), searchable: !headers["x-robots-tag"] };
  },
  /** 활동 양식에 붙은 파일(시작 템플릿·에디터로 낸 답) */
  RFormFile: (key: string) => readFile(`files/document/body?key=${encodeURIComponent(key)}`),
};

export default function useSourceFileAPI() {
  return useMemo(() => api, []);
}
