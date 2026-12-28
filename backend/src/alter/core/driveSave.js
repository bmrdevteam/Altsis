/**
 * 「내 드라이브에 새 파일로 저장해 줘」. Alter는 드라이브에 직접 쓰지 않고, 문서 카드의 「드라이브에 저장」을 사용자가 누른다.
 * 「본문은 한 줄만」이 짧은 글 요청으로 읽혀 카드가 사라지고 본문 한 줄만 답으로 나갔다(#3443). 이 말이면 카드를 그대로 둔다. No domain imports.
 */
const DRIVE = "드라이브";
const GOOGLE = "구글";
const SAVE = "저장";
const MAKE = "만들";

export const savesToDrive = (message) => {
  const text = String(message || "");
  return text.includes(DRIVE) && !text.includes(GOOGLE) && (text.includes(SAVE) || text.includes(MAKE));
};

const NOTE =
  "드라이브에 새 파일을 두라는 말이면 write_document로 문서 카드를 만드세요. title은 말한 파일 이름에서 확장자를 뺀 것이고, 본문을 정해 주었으면 글자 그대로 content에 넣습니다. 답에는 본문을 되풀이하지 말고 두 가지를 말하세요: 카드의 「드라이브에 저장」을 누르면 내 드라이브의 맨 위에 파일이 생긴다는 것, 폴더를 말했으면 저장한 뒤 드라이브 화면에서 그 폴더로 옮기면 된다는 것. 이미 저장했다고 하지 마세요.";

export const driveSaveNote = (message) => (savesToDrive(message) ? NOTE : "");

const FILE = "파일";
const WRITE = "write_document";
const HOW = "어떻게";
/** 카드 없이 「드라이브에 저장하는 기능을 쓸 수 없다」고 거절한 답을 되돌릴 까닭(2026-12-29 mt-save 넷 중 하나). 폴더 만들기는 뺀다. */
export const driveSaveUnmet = ({ message, asksWrite, called, byName }) =>
  asksWrite && savesToDrive(message) && String(message).includes(FILE) && !String(message).includes(HOW) && byName?.has("read_materials") && byName.has(WRITE) && !called?.has(WRITE) ? [{ tool: WRITE, why: NOTE }] : [];
