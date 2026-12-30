/**
 * 「내 드라이브에 새 파일로 저장해 줘」. manage_drive의 확인 카드로 저장한다(전에는 문서 카드의 단추를 사용자가 누르고 폴더도 직접 옮겼다).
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
  "드라이브에 새 파일을 두라는 말이면 manage_drive(action save)로 저장 카드를 만드세요. name은 말한 파일 이름이고, 폴더를 말했으면 folder에 넣습니다(없는 폴더는 함께 만들어집니다). 본문을 정해 주었으면 글자 그대로 content에 넣고, 글을 새로 써 달라고 했으면 완성한 글 전체를 content에 넣습니다. 이 대화에서 만든 문서를 저장하라는 말이면 content를 비웁니다. write_document를 따로 부르지 마세요. 카드를 누르기 전이니 저장했다고 하지 마세요.";

export const driveSaveNote = (message) => (savesToDrive(message) ? NOTE : "");

const FILE = "파일";
const WRITE = "manage_drive";
const HOW = "어떻게";
/** 카드 없이 「드라이브에 저장하는 기능을 쓸 수 없다」고 거절한 답을 되돌릴 까닭(2026-12-29 mt-save 넷 중 하나). */
export const driveSaveUnmet = ({ message, asksWrite, called, byName }) =>
  asksWrite && savesToDrive(message) && String(message).includes(FILE) && !String(message).includes(HOW) && byName?.has(WRITE) && !called?.has(WRITE) ? [{ tool: WRITE, why: NOTE }] : [];
