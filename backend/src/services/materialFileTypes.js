/**
 * 자료 목록(#2386)의 파일 유형. 파일 이름의 확장자로 나눈다.
 * 채팅 파일과 글 첨부는 저장된 유형 정보가 서로 달라(mimeType이 비거나 application/octet-stream인 것도 많다),
 * 두 출처에 똑같이 있는 파일 이름으로 판정한다. 목록의 유형 고르기와 줄의 아이콘이 이 한 곳을 따른다.
 */
const EXTENSIONS = Object.freeze({
  image: ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "heic", "heif"],
  pdf: ["pdf"],
  doc: ["hwp", "hwpx", "doc", "docx", "odt", "rtf", "txt", "md", "pages"],
  sheet: ["xls", "xlsx", "csv", "tsv", "ods", "numbers"],
  slide: ["ppt", "pptx", "odp", "key"],
});

/** 확장자로 정해지는 유형. 어디에도 들지 않으면 "other". */
const NAMED_TYPES = Object.freeze(Object.keys(EXTENSIONS));
export const MATERIAL_FILE_TYPES = Object.freeze([...NAMED_TYPES, "other"]);

const TYPE_BY_EXTENSION = new Map(
  NAMED_TYPES.flatMap((type) => EXTENSIONS[type].map((extension) => [extension, type]))
);
const endsWith = (extensions) => `\\.(?:${extensions.join("|")})$`;
const KNOWN = endsWith([...TYPE_BY_EXTENSION.keys()]);

/** 파일 이름의 유형. */
export const fileTypeOf = (fileName) => {
  const match = /\.([^./\\]+)$/.exec(String(fileName || ""));
  return (match && TYPE_BY_EXTENSION.get(match[1].toLowerCase())) || "other";
};

/**
 * 그 유형의 파일 이름만 맞는 정규식. 조회 조건(fileName)과 읽은 뒤 거르기에 같이 쓴다.
 * "other"는 알려진 확장자로 끝나지 않는 이름이다. 유형이 아니면 null.
 */
export const fileTypePattern = (type) => {
  if (type === "other") return new RegExp(`^(?![\\s\\S]*${KNOWN})`, "i");
  return NAMED_TYPES.includes(type) ? new RegExp(endsWith(EXTENSIONS[type]), "i") : null;
};
