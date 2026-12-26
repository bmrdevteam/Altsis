/**
 * 파일에서 글을 뽑는 일: 내용으로 찾기(DriveItem.text)와, 편집기가 열지 못하는 파일을 글자만 보여 주기.
 * 찾기용 글은 저장을 마친 뒤 뒤에서 하나씩 뽑는다. 놓친 것은 하루 정리(cleanup.js)가 마저 한다.
 */
import { readDriveFile } from "../../_s3/driveFiles.js";
import { logger } from "../../log/logger.js";
import { DriveItem } from "../../models/index.js";
import { documentExtension, documentHtml, documentText } from "../../utils/documentText.js";
import { OfficeTextError } from "../../utils/officeText.js";
import { openItem } from "./access.js";
import { DRIVE_LIMITS, DriveError } from "./limits.js";

const HTML = ["html", "htm"];
const MARKDOWN = ["md", "markdown"];
/** documentText가 읽는 확장자(여기서 이름은 쓰이지 않는다) */
const DOCUMENTS = ["txt", "md", "markdown", "csv", "json", "pdf", "docx", "hwp", "hwpx", "xlsx", "xlsm", "pptx"];
export const TEXT_EXTENSIONS = Object.freeze([...DOCUMENTS, ...HTML]);
/** 기다리는 줄의 길이. 넘친 것은 하루 정리가 한다. */
const MAX_WAITING = 1000;

const ENTITIES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
const withoutTags = (html) =>
  html
    .replace(/<(script|style|head)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_all, name) => ENTITIES[name]);
/** 글 안에 담긴 그림(data:)은 한 장이 수십만 글자다. */
const withoutPictures = (text) => text.replace(/data:[a-z]+\/[^"'\s)]*/gi, "");

/** 파일의 글. 읽지 못하는 형식이면 빈 글. @throws {OfficeTextError} */
const textOf = async (ext, bytes) => {
  if (HTML.includes(ext)) return withoutTags(withoutPictures(bytes.toString("utf8"))).trim();
  const text = documentExtension(`file.${ext}`) ? await documentText(bytes, { name: `file.${ext}` }) : "";
  // 문서에 섞인 태그와, 기호를 글자로 적는 역빗금(\\*)은 읽는 사람에게 보이지 않는 것이다.
  return MARKDOWN.includes(ext) ? withoutTags(withoutPictures(text)).replace(/\\([!-/:-@[-`{-~])/g, "$1") : text;
};

const isReadable = ({ kind, ext, size }) => kind === "file" && TEXT_EXTENSIONS.includes(ext) && size <= DRIVE_LIMITS.editBytes;

/** 지금 버전의 글을 뽑아 둔다. 뽑는 사이 새 버전이 생겼으면 버린다(그 버전이 다시 줄에 선다). */
export const indexText = async (academyId, { _id, key, versionId, ext }) => {
  const bytes = await readDriveFile(key);
  let text = "";
  try {
    text = await textOf(ext, bytes);
  } catch (err) {
    // 잠겼거나 깨진 파일은 다시 읽어도 같다. 글이 없는 것으로 끝낸다.
    if (!(err instanceof OfficeTextError)) throw err;
  }
  const short = text.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, DRIVE_LIMITS.searchText);
  await DriveItem(academyId).updateOne({ _id, versionId }, { $set: { text: short, indexed: true } });
};

let waiting = 0;
let line = Promise.resolve();
/** 줄에 세운다. 하나씩 하므로 한꺼번에 여러 개를 올려도 메모리에는 파일 하나만 있다. */
export const queueText = (academyId, item) => {
  if (item.indexed || !isReadable(item) || waiting >= MAX_WAITING) return;
  waiting += 1;
  line = line
    .then(() => indexText(academyId, item))
    .catch((err) => logger.error(`drive text ${item._id}: ${err.message}`))
    .finally(() => {
      waiting -= 1;
    });
};
/** 줄이 빌 때까지. 시험이 쓴다. */
export const textSettled = () => line;

/** 파일을 열어 읽는다. 잠겼거나 깨진 파일은 화면이 알아듣는 오류로 바꾼다. */
const readWith = async (ctx, id, canRead, read) => {
  const { item } = await openItem(ctx, id);
  if (!isReadable(item) || !canRead(item)) throw new DriveError(409, "DRIVE_TEXT_FAILED");
  try {
    return await read(item, await readDriveFile(item.key));
  } catch (err) {
    if (err instanceof OfficeTextError) throw new DriveError(409, err.code === "LOCKED" ? "DRIVE_TEXT_LOCKED" : "DRIVE_TEXT_FAILED");
    throw err;
  }
};

/** 글자만 보기. 찾기용으로 줄인 글이 아니라 파일에서 새로 읽는다(줄바꿈을 지킨다). */
export const readText = (ctx, id) =>
  readWith(ctx, id, () => true, async (item, bytes) => {
    const text = await textOf(item.ext, bytes);
    return { text: text.slice(0, DRIVE_LIMITS.viewText), cut: text.length > DRIVE_LIMITS.viewText };
  });

/** 워드 파일을 문서로 바꿀 때의 HTML. 화면이 마크다운으로 옮기며 아는 것만 남긴다. */
export const readHtml = (ctx, id) =>
  readWith(ctx, id, ({ ext }) => ext === "docx", async (_item, bytes) => ({ html: await documentHtml(bytes) }));
