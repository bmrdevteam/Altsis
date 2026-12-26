/**
 * Alter 라이브러리 API(useAPIv2의 AIAPI에 섞여 나간다). 학교·학기는 늘 주소로 보낸다: 파일 요청은 서버가 폼을 읽기 전에 권한을 본다.
 */
import type useDatabase from "hooks/useDatabase";
import { TAiLibraryItem, TAiLibraryKind, TAiLibraryVisibility, TSchoolAiConfig } from "types/schools";

export type TAiLibraryScope = { school: string; season?: string };
type TItemBody = { kind?: TAiLibraryKind; visibility?: TAiLibraryVisibility; title?: string; content?: string; skillTags?: string[] };
/** 파일에서 글자를 뽑은 뒤의 알림(못 읽음·짧음·잘림·잠김). 화면 글은 code로 찾는다(hooks/_message). */
export type TExtractNotice = { message: string; code?: string; params?: Record<string, unknown> };
type TItemResult = { item: TAiLibraryItem; aiConfig?: TSchoolAiConfig; extractNotice?: TExtractNotice };

const qs = (query: Record<string, string | undefined>) => {
  const q = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => value && q.set(key, value));
  const text = q.toString();
  return text ? `?${text}` : "";
};

export const aiLibraryAPI = (database: ReturnType<typeof useDatabase>) => ({
  RAiLibrary: async (props: { query: TAiLibraryScope & { kind?: TAiLibraryKind; visibility?: TAiLibraryVisibility } }) => {
    const { items } = await database.R({ location: `ai/library${qs(props.query)}` });
    return { items: items as TAiLibraryItem[] };
  },
  CAiLibraryItem: async (props: { data: TAiLibraryScope & TItemBody }) =>
    (await database.C({ location: "ai/library", data: props.data })) as TItemResult,
  UAiLibraryItem: async (props: { params: { itemId: string }; data: TAiLibraryScope & TItemBody }) =>
    (await database.U({ location: `ai/library/${props.params.itemId}`, data: props.data })) as TItemResult,
  DAiLibraryItem: async (props: { params: { itemId: string }; query: TAiLibraryScope }) => {
    await database.D({ location: `ai/library/${props.params.itemId}${qs(props.query)}` });
    return { success: true as const };
  },
  CAiLibraryUpload: async (props: { query: TAiLibraryScope; data: FormData }) =>
    (await database.C({ location: `ai/library/upload${qs(props.query)}`, data: props.data })) as TItemResult,
  /** 저장하지 않고 파일의 글자만 읽는다(지침을 파일로 쓰기). */
  CAiLibraryFileText: async (props: { query: TAiLibraryScope; data: FormData }) =>
    (await database.C({ location: `ai/library/read-file${qs(props.query)}`, data: props.data })) as {
      fileName: string;
      content: string;
      extractNotice?: TExtractNotice;
    },
  /** 항목의 파일만 바꾼다. 제목·공개 범위·적용 스킬은 그대로다. */
  CAiLibraryFile: async (props: { params: { itemId: string }; query: TAiLibraryScope; data: FormData }) =>
    (await database.C({ location: `ai/library/${props.params.itemId}/file${qs(props.query)}`, data: props.data })) as TItemResult,
  /** 저장된 원문에서 글자를 다시 읽는다. */
  CAiLibraryReread: async (props: { params: { itemId: string }; query: TAiLibraryScope }) =>
    (await database.C({ location: `ai/library/${props.params.itemId}/reread${qs(props.query)}`, data: {} })) as TItemResult,
  /** 원문 주소(5분). view면 브라우저에서 바로 여는 주소(PDF만). */
  RAiLibraryDownload: async (props: { params: { itemId: string }; query: TAiLibraryScope & { view?: boolean } }) => {
    const { view, ...scope } = props.query;
    const { url } = await database.R({
      location: `ai/library/${props.params.itemId}/download${qs({ ...scope, view: view ? "true" : undefined })}`,
    });
    return { url: url as string };
  },
});
