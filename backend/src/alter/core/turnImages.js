/**
 * 이번 말과 함께 모델에 보낼 사진.
 *
 * 에이전트 턴은 사용자 말을 글로만 보내 첨부한 사진이 모델에 닿지 않았다(#731: 안내문 사진을 붙여도
 * "이미지가 확인되지 않습니다"). 사진이 있으면 이번 사용자 말을 글 + 사진 parts로 보낸다.
 * 사진 parts 형식은 services/aiProvider.js의 { type: "image", mimeType, data }와 같다.
 */

/** 모델에 함께 보낼 사진 수. 첨부 업로드와 같은 상한이다. */
export const TURN_IMAGE_MAX = 3;

const nameList = (images) =>
  images.map((one) => `「${String(one?.name || "사진").replace(/[「」\n]/g, " ").slice(0, 60)}」`).join(", ");

/** 사진이 어디서 왔는지 모델에게 알리는 한 줄. 앞 말의 사진이면 그렇다고 적는다. */
export const turnImageNote = (images = []) => {
  const list = (Array.isArray(images) ? images : []).filter((one) => one?.data).slice(0, TURN_IMAGE_MAX);
  if (!list.length) return "";
  const carried = list.every((one) => one?.carried);
  const where = carried ? "앞서 이 대화에 첨부한" : "이번 말에 첨부한";
  // 앞 사진은 지금 화면이 아니다(#812). 화면이라 부르지 않게 적는다.
  const notScreen = carried ? " 이 사진은 지금 화면이 아니니 화면이라고 부르지 마세요." : "";
  return `[${where} 사진 ${list.length}장: ${nameList(list)}. 아래 사진을 직접 보고 답하세요. 사진에 없는 내용은 지어내지 마세요.${notScreen}]`;
};

const SCREEN_RE = /(화면|지금\s*(?:보이는|보고\s*있는)|여기\s*(?:보이는|있는)|이\s*표|이\s*목록)/;

/** 이번 말이 지금 화면에 보이는 것을 묻는가(「이 표에서」「지금 보고 있는 학생」). 사진 싣기와 먼저 읽을 도구가 같이 쓴다. */
export const asksAboutScreen = (text) => SCREEN_RE.test(String(text || ""));
const PHOTO_RE = /(사진|이미지|캡처|캡쳐|스크린샷|첨부|그림|png|jpe?g)/i;

/**
 * 앞 말의 사진을 이번 말에도 볼 것인가. "이 화면 시간표에서"처럼 지금 화면을 묻고 사진을 말하지 않으면
 * 앞 사진을 싣지 않는다. 실으면 모델이 그 사진을 "화면에 첨부된 이미지"로 삼아 답했다(#812).
 */
export const carriedImagesApply = (text) => {
  const message = String(text || "");
  return PHOTO_RE.test(message) || !asksAboutScreen(message);
};

/**
 * @param {string} text 이번 사용자 말
 * @param {{ mimeType?: string, data?: string, name?: string, carried?: boolean }[]} images 읽어 둔 사진(base64)
 * @returns {string | object[]} 사진이 없으면 글 그대로, 있으면 글 + 사진 parts
 */
export const userTurnContent = (text, images = []) => {
  const message = String(text || "");
  const list = (Array.isArray(images) ? images : [])
    .filter((one) => one?.data)
    .filter((one) => !one?.carried || carriedImagesApply(message))
    .slice(0, TURN_IMAGE_MAX);
  if (!list.length) return message;
  return [
    { type: "text", text: `${message}\n\n${turnImageNote(list)}` },
    ...list.map((one) => ({ type: "image", mimeType: String(one.mimeType || "image/jpeg"), data: String(one.data) })),
  ];
};
