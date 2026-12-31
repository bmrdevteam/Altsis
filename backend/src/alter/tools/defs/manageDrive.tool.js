/**
 * 「드라이브」 탭의 파일·폴더를 정리한다: 글을 새 파일로 저장, 폴더 만들기, 이름 바꾸기, 옮기기, 휴지통에 버리기.
 * 전에는 문서 카드의 「드라이브에 저장」을 사람이 누르고 폴더도 화면에서 옮겨야 했다(#3443).
 * - 모두 확인 카드를 누른 뒤에만 한다. 권한·한도·이름 규칙은 화면과 같은 services/drive/ 함수가 본다.
 * - 되돌릴 수 없는 일(영구 삭제)과 이미 있는 파일의 내용 고치기는 하지 않는다.
 * - 카드에는 id를 담는다. 새로 만들 폴더만 이름이다(「위 폴더 id/이름」). 카드 뒤에 이름이나 자리가 바뀌었으면 멈춘다(pin).
 */
import { Readable } from "stream";
import { z } from "zod";
import { MY_SPACE, isId } from "../../../services/drive/access.js";
import { extensionOf, nameKeyOf } from "../../../services/drive/names.js";
import { moveItem } from "../../../services/drive/transfer.js";
import { trashItem } from "../../../services/drive/trash.js";
import { createFolder, renameItem, uploadFile } from "../../../services/drive/write.js";
import { AlterError } from "../../core/errors.js";
import { particle, quoteWith } from "../../core/particle.js";
import { openTitle, say, sayAs, sayDone, sayField, sayJoin, sayValue } from "../../core/say.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { chatOnly } from "../lib/chatOnly.js";
import { driveOf, findBoardDrive, findDriveFolder, findDriveItem, placeText } from "../lib/drivePlaces.js";
import { chars, plainBody } from "../lib/postText.js";
import { materialPath, pageLink } from "../lib/screenPaths.js";
import { openDocOf } from "./writeDocument.tool.js";

const CONTENT_MAX = 60000;
/** Alter가 내용을 쓸 수 있는 글 파일. 다른 문서 형식으로 저장해 달라면 .md로 바꾼다. */
const TEXT_FILES = new Set(["md", "txt", "csv"]);
const OFFICE_FILES = new Set(["doc", "docx", "hwp", "hwpx", "pdf", "xls", "xlsx", "ppt", "pptx"]);

const WHY_NOT = {
  DRIVE_NOT_FOUND: "그 파일이나 폴더가 없거나 볼 수 없습니다.",
  DRIVE_NAME_INVALID: "쓸 수 없는 이름입니다. 다른 이름을 물으세요.",
  DRIVE_NAME_TAKEN: "그 자리에 같은 이름이 이미 있습니다. 다른 이름을 물으세요.",
  DRIVE_BUSY: "이 드라이브에서 다른 작업이 끝나지 않았습니다. 잠시 뒤 다시 시도해 주세요.",
  DRIVE_TOO_MANY: "폴더에 든 것이 너무 많습니다. 드라이브 화면에서 나누어 해 주세요.",
  DRIVE_TOO_DEEP: "폴더는 10단계까지 만들 수 있습니다.",
  DRIVE_INTO_ITSELF: "폴더를 자기 안으로 옮길 수 없습니다.",
  DRIVE_FILE_BLOCKED: "실행 파일은 드라이브에 둘 수 없습니다.",
  DRIVE_USER_LIMIT: "드라이브 용량을 넘었습니다. 파일을 정리한 뒤 다시 시도해 주세요.",
  STORAGE_LIMIT: "학원의 저장 용량이 가득 찼습니다. 파일을 정리하거나 학원 소유자에게 알려 주세요.",
  DRIVE_CHANGED: "카드를 만든 뒤 드라이브가 바뀌었습니다. 다시 요청해 주세요.",
  DRIVE_OTHERS_INSIDE: "다른 사람의 파일이 들어 있는 폴더라 보드 관리자만 할 수 있습니다.",
  PERMISSION_DENIED: "이 드라이브에서 그 일을 할 권한이 없습니다. 보드 드라이브의 파일은 만든 사람과 보드 관리자만 바꿉니다.",
};

const spaceOf = async (drive, board, ctx) => {
  if (board && board !== MY_SPACE) return findBoardDrive(drive, board, ctx);
  const { space } = await drive.reads.readFolder(drive, { space: MY_SPACE, parent: null });
  return { space };
};

/** 둘 자리: 드라이브와 폴더. 폴더가 없으면 카드를 누를 때 함께 만든다. */
const targetOf = async (drive, space, asked, ctx) => {
  if (space.canWrite === false) return { error: WHY_NOT.PERMISSION_DENIED };
  const found = await findDriveFolder(drive, space, asked, ctx);
  if (found.error) return found;
  const steps = found.make ? [...found.path, { name: found.make }] : found.path;
  return {
    ...found,
    place: placeText(space.id, space.name, steps),
    // 다른 언어 화면에서는 「내 드라이브」만 옮기고 폴더 이름은 그대로 둔다.
    said: steps.length || space.id !== MY_SPACE ? { place: [...(space.id === MY_SPACE ? [] : [space.name]), ...steps.map((step) => step.name)].join(" › ") } : { placeSay: "say.word.myDrive" },
    folder: found.make ? [found.parent, found.make].filter(Boolean).join("/") : found.parent || undefined,
  };
};

const notesOf = (space, to) => [
  to.make && say("say.note.driveNewFolder", { folder: to.make }).text,
  space.id !== MY_SPACE && say("say.note.driveBoardShared", { board: space.name }).text,
];

const namesInside = async (drive, space, to) => {
  if (to.make) return new Set();
  const { items } = await drive.reads.readFolder(drive, { space: space.id, parent: to.parent });
  return new Set(items.map((item) => nameKeyOf(item.name)));
};

const fileNameOf = (name) => {
  const ext = extensionOf(name);
  if (TEXT_FILES.has(ext)) return { name };
  if (OFFICE_FILES.has(ext)) return { name: `${name.slice(0, -(ext.length + 1))}.md`, was: ext };
  return { name: `${name}.md` };
};

const field = (label, value) => ({ label, value });
const cardOf = (fields, notes) => ({ fields, note: sayJoin(notes.filter(Boolean), " ") });
const head = (key, text, params) => sayAs(text, `say.summary.${key}`, params).text;

const planSave = async (ctx, drive, data) => {
  const open = data.content ? null : openDocOf(ctx);
  const content = String(data.content || open?.content || "").trim();
  if (!content) return { error: "저장할 글이 없습니다. content에 글 전체를 마크다운으로 넣어 다시 부르세요. 어떤 글인지 모르면 물으세요." };
  const asked = data.name || open?.title;
  if (!asked) return { error: "파일 이름(name)을 내용에 맞게 지어 다시 부르세요." };
  const at = await spaceOf(drive, data.board, ctx);
  if (at.error) return at;
  const to = await targetOf(drive, at.space, data.folder, ctx);
  if (to.error) return to;
  const file = fileNameOf(asked);
  const twin = (await namesInside(drive, at.space, to)).has(nameKeyOf(file.name));
  return {
    summary: head("driveSave", `${to.place}에 ${quoteWith(file.name, "을/를")} 새 파일로 저장합니다(${chars(content)}자).`, { ...to.said, name: file.name, n: chars(content) }),
    input: { action: "save", name: file.name, content, folder: to.folder, board: at.space.id },
    card: cardOf([field("파일", file.name), sayField("저장할 곳", to.place), field("본문", plainBody(content))], [...notesOf(at.space, to), twin && say("say.note.driveTwin").text]),
    ...(file.was ? { followUp: `Alter가 만드는 파일은 글 파일(.md·.txt·.csv)이라 .${file.was} 대신 .md로 저장한다는 것과, 문서를 PDF로 받으려면 문서 카드의 받기를 쓰면 된다는 것을 답에 알리세요.` } : {}),
  };
};

/**
 * 빈 폴더를 만들려는데 사용자의 말에 이미 있는 파일·폴더의 이름도 있으면, 폴더를 만들며 옮기는 길을 한 번 알린다.
 * 폴더만 만들고 「옮겨 달라고 한 번 더 말해 주세요」로 끝났다(87묶음).
 */
const moveTogether = async (ctx, drive, data, space, to) => {
  if (!ctx.turnFacts || ctx.turnFacts.driveMoveAsked) return "";
  const said = nameKeyOf(ctx.userMessage ?? ctx.message ?? "");
  const own = new Set([data.name, ...to.path.map((step) => step.name), to.make].filter(Boolean).map(nameKeyOf));
  const { items } = await drive.reads.readFolder(drive, { space: space.id, parent: null });
  const named = items.filter((item) => {
    const key = nameKeyOf(item.kind === "file" && item.ext ? item.name.slice(0, -(item.ext.length + 1)) : item.name);
    return key.length > 1 && !own.has(key) && said.includes(key);
  });
  if (!named.length) return "";
  ctx.turnFacts.driveMoveAsked = true;
  const folder = [...to.path.map((step) => step.name), to.make, data.name].filter(Boolean).join("/");
  return `사용자의 말에 드라이브에 이미 있는 이름이 있습니다: ${named.map((item) => `「${item.name}」`).join(", ")}. 새 폴더로 옮기라는 말이면 폴더를 따로 만들지 말고 하나마다 action move, folder 「${folder}」${particle(folder, "으로/로")} 부르세요(없는 폴더는 함께 만들어집니다). 옮기라는 말이 아니면 같은 내용으로 다시 부르세요.`;
};

const planFolder = async (ctx, drive, data) => {
  if (!data.name) return { error: "만들 폴더 이름(name)을 넣어 다시 부르세요. 모르면 물으세요." };
  const at = await spaceOf(drive, data.board, ctx);
  if (at.error) return at;
  const to = await targetOf(drive, at.space, data.folder, ctx);
  if (to.error) return to;
  if ((await namesInside(drive, at.space, to)).has(nameKeyOf(data.name))) return { read: true, summary: `${to.place}에 이미 「${data.name}」 이름이 있습니다. 카드를 만들지 않았습니다.` };
  const together = await moveTogether(ctx, drive, data, at.space, to);
  if (together) return { error: together, redo: true };
  return {
    summary: head("driveFolder", `${to.place}에 「${data.name}」 폴더를 만듭니다.`, { ...to.said, name: data.name }),
    input: { action: "folder", name: data.name, folder: to.folder, board: at.space.id },
    card: cardOf([field("새 폴더", data.name), sayField("저장할 곳", to.place)], notesOf(at.space, to)),
  };
};

const stamp = ({ item, path }) => `${item.id}:${item.space}:${path.at(-1)?.id || ""}:${nameKeyOf(item.name)}`;

/** 바꿀 파일이나 폴더 하나와, 바꿀 수 있는지. */
const changeable = async (ctx, drive, data, space) => {
  if (!data.item) return { error: "어느 파일이나 폴더인지 item에 이름이나 id를 넣어 다시 부르세요. 모르면 물으세요." };
  const found = await findDriveItem(drive, data.item, ctx, space);
  if (found.error) return found;
  if (found.item.can?.change === false) return { error: WHY_NOT.PERMISSION_DENIED };
  return { ...found, name: found.item.name, now: placeText(found.space.id, found.space.name, found.path) };
};

const planRename = async (ctx, drive, data, space) => {
  if (!data.name) return { error: "새 이름(name)을 넣어 다시 부르세요. 모르면 물으세요." };
  const one = await changeable(ctx, drive, data, space);
  if (one.error) return one;
  const ext = one.item.kind === "file" ? one.item.ext : "";
  const next = ext && extensionOf(data.name) !== ext ? `${data.name}.${ext}` : data.name;
  if (next === one.name) return { read: true, summary: `이름이 이미 「${next}」입니다. 카드를 만들지 않았습니다.` };
  return {
    summary: head("driveRename", `드라이브의 「${one.name}」 이름을 「${next}」${particle(next, "으로/로")} 바꿉니다.`, { before: one.name, after: next }),
    input: { action: "rename", item: one.item.id, name: next },
    pin: stamp(one),
    card: cardOf([field("지금", one.name), field("새 이름", next), sayField("지금 있는 곳", one.now)], []),
  };
};

const planMove = async (ctx, drive, data) => {
  const one = await changeable(ctx, drive, data);
  if (one.error) return one;
  const at = data.board ? await spaceOf(drive, data.board, ctx) : { space: one.space };
  if (at.error) return at;
  const to = await targetOf(drive, at.space, data.folder, ctx);
  if (to.error) return to;
  if (to.place === one.now) return { read: true, summary: `${quoteWith(one.name, "은/는")} 이미 ${to.place}에 있습니다. 카드를 만들지 않았습니다.` };
  if (to.parent === one.item.id || to.path.some((step) => step.id === one.item.id)) return { error: WHY_NOT.DRIVE_INTO_ITSELF };
  const crossed = at.space.id !== one.space.id;
  return {
    summary: head("driveMove", `${quoteWith(one.name, "을/를")} ${one.now}에서 ${to.place}${particle(to.place, "으로/로")} 옮깁니다.`, { name: one.name, ...to.said }),
    input: { action: "move", item: one.item.id, folder: to.folder, board: at.space.id },
    pin: stamp(one),
    card: cardOf([field(one.item.kind === "folder" ? "폴더" : "파일", one.name), sayField("지금 있는 곳", one.now), sayField("옮길 곳", to.place)], [...notesOf(at.space, to), crossed && say("say.note.driveMoveCross").text]),
  };
};

const planTrash = async (ctx, drive, data, space) => {
  const one = await changeable(ctx, drive, data, space);
  if (one.error) return one;
  const folder = one.item.kind === "folder";
  return {
    summary: head("driveTrash", `${quoteWith(one.name, "을/를")} 드라이브 휴지통으로 보냅니다.`, { name: one.name }),
    input: { action: "trash", item: one.item.id },
    pin: stamp(one),
    card: { danger: true, ...cardOf([field(folder ? "폴더" : "파일", one.name), sayField("지금 있는 곳", one.now)], [folder && say("say.note.driveTrashFolder").text, say("say.note.driveTrashKept").text]) },
  };
};

const PLANS = { save: planSave, folder: planFolder, rename: planRename, move: planMove, trash: planTrash };

const plan = async (ctx, data) => {
  const drive = driveOf(ctx);
  if (!["rename", "trash"].includes(data.action) || !data.board || isId(data.item)) return PLANS[data.action](ctx, drive, data);
  const at = await spaceOf(drive, data.board, ctx);
  return at.error ? at : PLANS[data.action](ctx, drive, data, at.space);
};

/** 카드에 담긴 폴더(id, 새 이름, 「위 폴더 id/새 이름」)를 저장할 폴더 id로. 새 이름은 여기서 만든다(그사이 생겼으면 그 폴더). */
const openTargetFolder = async (drive, space, folder) => {
  if (!folder || isId(folder)) return folder || null;
  const cut = folder.indexOf("/");
  const [parent, name] = cut === 24 ? [folder.slice(0, cut), folder.slice(cut + 1)] : [null, folder];
  const { item } = await createFolder(drive, { space, parent, name, reuse: true });
  return String(item._id);
};

const COMMITS = {
  async save(drive, data) {
    const body = Buffer.from(data.content, "utf8");
    const parent = await openTargetFolder(drive, data.board, data.folder);
    const { item } = await uploadFile(drive, { space: data.board, parent, name: data.name, size: body.length, keepBoth: true, body: Readable.from([body]) });
    return { item, parent, summary: sayDone(`${quoteWith(item.name, "을/를")} 드라이브에 저장했습니다.`, "say.done.driveSaved", { name: item.name }) };
  },
  async folder(drive, data) {
    const parent = await openTargetFolder(drive, data.board, data.folder);
    const { item } = await createFolder(drive, { space: data.board, parent, name: data.name });
    return { item, parent, summary: sayDone(`드라이브에 「${item.name}」 폴더를 만들었습니다.`, "say.done.driveFolderMade", { name: item.name }) };
  },
  async rename(drive, data) {
    const { item } = await renameItem(drive, data.item, data.name);
    return { item, summary: sayDone(`드라이브 파일의 이름을 「${item.name}」${particle(item.name, "으로/로")} 바꿨습니다.`, "say.done.driveRenamed", { name: item.name }) };
  },
  async move(drive, data) {
    const parent = await openTargetFolder(drive, data.board, data.folder);
    const { item } = await moveItem(drive, data.item, { space: data.board, parent });
    return { item, parent, summary: sayDone(`${quoteWith(item.name, "을/를")} 옮겼습니다.`, "say.done.driveMoved", { name: item.name }) };
  },
  async trash(drive, data) {
    const { item } = await trashItem(drive, data.item);
    return { item, gone: true, summary: sayDone(`${quoteWith(item.name, "을/를")} 드라이브 휴지통으로 보냈습니다. 30일 안에는 되돌릴 수 있습니다.`, "say.done.driveTrashed", { name: item.name }) };
  },
};

/** 저장할 때는 학원 설정을 다시 읽어 보드·채팅 스위치를 화면과 같게 본다. */
const commitDrive = async (ctx) => {
  const { Academy } = await import("../../../models/index.js");
  return driveOf(ctx, await Academy.findOne({ academyId: ctx.academyId }));
};

export default defineTool({
  name: "manage_drive", mcp: "off",
  label: "드라이브 파일 정리",
  activity: "드라이브 카드 만드는 중",
  description: "Altsis 「드라이브」의 파일과 폴더를 정리합니다. 확인 카드로 합니다.",
  input: z
    .object({
      action: z.enum(["save", "folder", "rename", "move", "trash"]).describe("save 새 파일 저장, folder 빈 폴더 만들기, rename 이름 바꾸기, move 옮기기(새 폴더로 옮기면 폴더도 함께 만듦), trash 휴지통에 버리기"),
      name: z.string().trim().min(1).max(120).optional().describe("save 파일 이름, folder 폴더 이름, rename 새 이름"),
      content: z.string().trim().max(CONTENT_MAX).optional().describe("save할 글 전체(마크다운). 이 대화에서 만든 문서면 비움"),
      item: z.string().trim().max(120).optional().describe("rename·move·trash할 파일이나 폴더의 이름 또는 id"),
      folder: z.string().trim().max(200).optional().describe("둘 폴더 이름(안쪽이면 「위/아래」). 없으면 새로 만듦. 비우면 맨 위"),
      board: z.string().trim().max(80).optional().describe("보드 드라이브면 보드 이름, 내 드라이브면 비움(move로 보드에서 내 드라이브로 옮기면 me)"),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "drive",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    requiredFlags: ["driveEnabled"],
    costTier: "low",
  },
  promptHints: ["드라이브에 저장·폴더 만들기·이름 바꾸기·옮기기·버리기: manage_drive. 카드를 눌러야 됩니다."],
  include: (deps = {}) => deps.driveEnabled === true && chatOnly(deps) && wantsBoardWork(deps, "drive"),
  async propose(ctx, data) {
    let result;
    try {
      result = await plan(ctx, data);
    } catch (err) {
      if (!WHY_NOT[err?.code]) throw err;
      result = { error: WHY_NOT[err.code] };
    }
    return result.error ? { error: "INVALID_INPUT", summary: result.error, ...(result.redo ? { redo: true } : {}) } : result;
  },
  async commit(ctx, data, { pin } = {}) {
    const drive = ctx.deps?.drive || (await commitDrive(ctx));
    try {
      if (pin && stamp(await drive.reads.readItem(drive, data.item)) !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, WHY_NOT.DRIVE_CHANGED);
      const { item, summary, parent, gone } = await COMMITS[data.action](drive, data);
      const id = String(item._id);
      return {
        summary,
        refresh: "drive",
        ...(gone ? {} : { links: [pageLink(openTitle(item.name), materialPath(id))] }),
        expect: { id, name: item.name, gone: Boolean(gone), ...(parent === undefined ? {} : { parent }) },
      };
    } catch (err) {
      if (WHY_NOT[err?.code]) throw new AlterError(err.status === 403 ? "FORBIDDEN" : "INVALID_INPUT", err.status || 409, WHY_NOT[err.code]);
      throw err;
    }
  },
  // 저장 뒤 다시 읽기(#879): 그 자리에 그 이름으로 있는지, 버린 것은 더 보이지 않는지.
  async verify(ctx, _data, done) {
    const expect = done?.expect;
    if (!expect?.id) return null;
    const drive = ctx.deps?.drive || (await commitDrive(ctx));
    const found = await drive.reads.readItem(drive, expect.id).catch((err) => (err?.code === "DRIVE_NOT_FOUND" ? null : Promise.reject(err)));
    if (expect.gone) return found ? { ok: false, note: "버린 파일이 아직 드라이브에 있습니다." } : { ok: true };
    const right = found?.item.name === expect.name && (expect.parent === undefined || (found.item.parent || null) === expect.parent);
    return right ? { ok: true } : { ok: false, note: "드라이브에서 저장한 파일을 다시 찾지 못했습니다." };
  },
});
