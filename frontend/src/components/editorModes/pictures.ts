import { imageData } from "components/sitePage/siteImages";

/** 글(마크다운)에 놓인 그림: ![설명](주소)와, 너비를 정했거나 설명을 단 그림(<img>) */
const PICTURE = /!\[[^\]]*\]\(\s*([^\s)]+)[^)]*\)|<img\b[^>]*?\ssrc="([^"]+)"[^>]*>/gi;

const plainUrl = (url: string) => url.replace(/&amp;/g, "&");

/** 글에서 그림을 떼어 낸다. pictures는 그림의 주소, 놓인 차례대로 */
export const splitPictures = (markdown: string): { text: string; pictures: string[] } => {
  const pictures: string[] = [];
  const text = markdown.replace(PICTURE, (_all, marked?: string, tagged?: string) => {
    pictures.push(plainUrl(marked ?? tagged ?? ""));
    return "";
  });
  return { text, pictures };
};

const fileOf = async (url: string): Promise<File> => {
  const ours = url.startsWith(String(process.env.REACT_APP_SERVER_URL));
  // 화면이 <img>로 먼저 받아 둔 사본에는 다른 도메인에서 읽어도 된다는 표시가 없을 수 있어 새로 받는다
  const response = await fetch(url, ours ? { credentials: "include", cache: "reload" } : undefined);
  if (!response.ok) throw new Error(`PICTURE_${response.status}`);
  const blob = await response.blob();
  if (!blob.type.startsWith("image/")) throw new Error("PICTURE_TYPE");
  return new File([blob], "picture", { type: blob.type });
};

/**
 * 글에 놓인 그림을 글 안에 담는다(data:). 다른 모드로 옮긴 뒤에는 먼저 있던 글의 파일에 기대지 않는다.
 * 읽지 못하는 그림(다른 사이트가 막아 둔 것 등)은 주소 그대로 둔다.
 */
export const embedPictures = async (markdown: string): Promise<string> => {
  const urls = Array.from(new Set(splitPictures(markdown).pictures)).filter((url) => /^(?:https?|blob):/i.test(url));
  if (!urls.length) return markdown;
  const held = new Map<string, string>();
  await Promise.all(
    urls.map((url) =>
      fileOf(url)
        .then(imageData)
        .then((data) => held.set(url, data))
        .catch((error) => console.warn("PICTURE_LEFT", error)),
    ),
  );
  return markdown.replace(PICTURE, (all: string, marked?: string, tagged?: string) => {
    const url = marked ?? tagged ?? "";
    const data = held.get(plainUrl(url));
    return data ? all.replace(url, () => data) : all;
  });
};
