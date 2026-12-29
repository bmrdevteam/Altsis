/**
 * @file 자료 모아보기 API(#2386).
 * useAPIv2가 너무 커서(큰 파일 래칫) 여기 따로 둔다.
 */
import useDatabase from "hooks/useDatabase";
import {
  TMaterial,
  TMaterialQuery,
  TMyResponse,
  TMyResponseQuery,
} from "types/material";

const queryString = (query: Record<string, string | number | undefined>) => {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== "") params.set(key, String(value));
  });
  return `?${params.toString()}`;
};

export default function useMaterialAPI() {
  const database = useDatabase();

  /** 자료 목록 한 쪽. nextBefore가 null이면 마지막 쪽 */
  async function RMaterials(props: { query: TMaterialQuery }) {
    const { items, nextBefore } = await database.R({
      location: `materials${queryString(props.query)}`,
    });
    return {
      items: (items || []) as TMaterial[],
      nextBefore: (nextBefore ?? null) as string | null,
    };
  }

  /** 자료 파일 링크. view가 "true"면 브라우저에서 바로 여는 주소(미리보기), 아니면 내려받는 주소 */
  async function RMaterialFileSignedUrl(props: {
    query: { id: string; view?: "true" };
  }) {
    const { preSignedUrl } = await database.R({
      location: `materials/files/signed${queryString(props.query)}`,
    });
    return { preSignedUrl: preSignedUrl as string };
  }

  /** 자료함에서 내가 올린 채팅 파일 숨기기 */
  async function DMaterialFile(props: { query: { id: string } }) {
    return await database.D({
      location: `materials/files${queryString(props.query)}`,
    });
  }

  /** 내가 낸 활동 응답 한 쪽(「불러오기」). 제목·본문에서 찾는다. nextBefore가 null이면 마지막 쪽 */
  async function RMyResponses(props: { query: TMyResponseQuery }) {
    const { items, nextBefore } = await database.R({
      location: `materials/responses${queryString(props.query)}`,
    });
    return {
      items: (items || []) as TMyResponse[],
      nextBefore: (nextBefore ?? null) as string | null,
    };
  }

  return { RMaterials, RMyResponses, RMaterialFileSignedUrl, DMaterialFile };
}
