/**
 * 모델에 보낼 사진을 만든다. 저장된 원본은 바꾸지 않는다.
 *
 * 첨부는 10MB까지 받는데 원본을 그대로 보내면 큰 사진은 AI 회사가 400으로 거절한다(「AI 모델이 이 요청을 받지
 * 않았습니다」). 한도는 Anthropic이 한 장에 base64 10MB(파일로 약 7.5MB)·한 변 8000px, Gemini가 요청 전체 20MB다.
 * 형식도 파일 이름의 확장자로 적어, 이름과 속이 다른 사진(이름만 .jpg인 WebP)은 형식이 다르다고 거절될 수 있었다.
 * 그래서 형식은 내용을 보고 정하고, 긴 변을 MAX_SIDE로 줄인다. 세 회사 모두 이보다 큰 사진은 제 쪽에서 다시 줄이므로
 * (Claude 1568·2576px, OpenAI high 2048px) 더 보내도 읽는 데 보탬이 적다.
 */

/** 긴 변(px) */
export const MAX_SIDE = 2048;
/** 이보다 작고 크기도 맞으면 다시 만들지 않는다(화면 캡처의 글자가 흐려지지 않게). 사진 세 장이 함께 가도 요청 한도 안이다. */
export const KEEP_BYTES = 2 * 1024 * 1024;

const MIMES = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

// 쓸 때 읽는다: 사진 도구가 서버에서 열리지 않아도 사진만 못 읽고 서버는 뜬다.
let ready;
const loadSharp = () =>
  (ready ||= import("sharp").then(({ default: sharp }) => {
    // 사진 몇 장을 줄이느라 서버의 다른 일이 밀리지 않게 한 번에 한 가닥만 쓰고, 읽은 사진을 들고 있지 않는다.
    sharp.concurrency(1);
    sharp.cache(false);
    return sharp;
  }));

/**
 * @param {Buffer} buffer 원본
 * @returns {Promise<{ data: Buffer, mimeType: string }>} 읽을 수 없는 사진이면 던진다
 */
export const imageForModel = async (buffer) => {
  const sharp = await loadSharp();
  const { format, width = 0, height = 0, orientation = 1 } = await sharp(buffer).metadata();
  const fits = Math.max(width, height) <= MAX_SIDE && buffer.length <= KEEP_BYTES;
  if (MIMES[format] && fits && orientation === 1) return { data: buffer, mimeType: MIMES[format] };
  const data = await sharp(buffer)
    .rotate() // 휴대폰 사진은 방향을 따로 적어 둔다. 모델은 그것을 읽지 않는다.
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "white" }) // JPEG에는 투명이 없다
    .jpeg({ quality: 85 })
    .toBuffer();
  return { data, mimeType: MIMES.jpeg };
};
