import { formatReadableValue } from "./formFieldDisplay";

/** 내 응답 검색: 제목과 본문 글을 한 줄로 모아 두고, 입력한 말이 모두 들어 있는 응답만 고른다. */

type SearchFieldLike = {
  _id: string;
  type: string;
  permission?: string;
};

/** 글로 찾을 수 없거나 결재·회람처럼 남이 채우는 칸은 뺀다. */
const SKIPPED_TYPES = new Set([
  "approval",
  "circulation",
  "content",
  "file",
  "aiChat",
]);

const DATA_URI = /data:[^\s)"']*;base64,[A-Za-z0-9+/=]+/g;
const HTML_TAG = /<[^>]*>/g;
const MARKDOWN_MARKS = /[#*_>`~|[\]()!]+/g;

const normalizeText = (text: string) =>
  text.replace(/\s+/g, " ").trim().toLowerCase();

/** 한 응답에서 검색할 글. 그림 데이터와 태그·서식 기호는 지운다. */
export function responseSearchText(
  data: Record<string, unknown> | undefined,
  fields: SearchFieldLike[] | undefined,
  extra: string[] = []
): string {
  const parts = [...extra];
  for (const field of fields || []) {
    if (SKIPPED_TYPES.has(field.type)) continue;
    if (field.permission && field.permission !== "respondent") continue;
    const text = formatReadableValue(data?.[field._id]);
    if (text) parts.push(text);
  }
  return normalizeText(
    parts
      .join(" ")
      .replace(DATA_URI, " ")
      .replace(HTML_TAG, " ")
      .replace(MARKDOWN_MARKS, " ")
  );
}

/** 검색어를 낱말로 나눈다. 빈 검색어는 빈 목록. */
export function responseQueryWords(query: string): string[] {
  return normalizeText(query).split(" ").filter(Boolean);
}

/** 낱말이 모두 들어 있으면 맞는 응답이다. */
export function matchesResponseQuery(text: string, words: string[]): boolean {
  return words.every((word) => text.includes(word));
}
