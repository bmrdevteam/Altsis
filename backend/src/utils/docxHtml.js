/** 워드 파일을 HTML로 바꾼다. 일꾼 스레드(documentTextWorker.js) 안에서만 부른다. */
import mammoth from "mammoth";
import { checkUnpackedSize } from "./officeText.js";

/** @param {Buffer} buffer @returns {Promise<string>} 그림은 data: 주소로 담긴다 */
export const docxHtml = async (buffer) => {
  checkUnpackedSize(buffer);
  return (await mammoth.convertToHtml({ buffer })).value;
};
