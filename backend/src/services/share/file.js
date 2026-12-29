/**
 * 외부 공유: 드라이브 파일 하나. 폴더는 나중에 넣은 파일까지 저절로 보이게 되므로 다루지 않는다.
 * 켜는 사람은 그 파일을 바꿀 수 있는(업로드했거나 보드를 관리하는) 교사와 학교 관리자다.
 */
import { DriveItem, Registration } from "../../models/index.js";
import { findSchoolMembership, isSchoolManager } from "../../utils/schoolManager.js";
import { findActiveAccount } from "../accountAccess.js";
import { boardAccess } from "../boardAccess.js";
import { idText, isId, openItem } from "../drive/access.js";
import { DRIVE_LIMITS, DriveError } from "../drive/limits.js";
import { pathOf } from "../drive/tree.js";
import { driveFeaturesOf, driveUsable } from "../drive/usable.js";
import { findLiveBoard } from "../liveFormBoard.js";
import { schoolBoardOff } from "../materialScope.js";
import { postBoardSchool } from "../postEditAccess.js";
import { ShareError, missing, refused } from "./errors.js";

/** 받은 사람의 화면이 그릴 수 있는 형식. 편집기 형식은 frontend components/drive/driveKinds.ts와 같다. */
const MODES = Object.freeze({
  xlsx: "sheet", pptx: "slides", hwp: "hwp", hwpx: "hwp", html: "site", htm: "site", md: "document", markdown: "document", txt: "text",
  pdf: "pdf", png: "image", jpg: "image", jpeg: "image", gif: "image", webp: "image",
});
const STREAMED = new Set(["pdf", "image"]);

/** 화면에 그리는 방법. 그릴 수 없으면(형식이 없거나 너무 크면) null이고 내려받기만 한다. */
const modeOf = ({ ext, size }) => {
  const mode = Object.hasOwn(MODES, ext) ? MODES[ext] : null;
  return mode && (STREAMED.has(mode) || size <= DRIVE_LIMITS.editBytes) ? mode : null;
};

const teachesAt = async (academyId, user, school) =>
  isSchoolManager(user, school) || Boolean(await Registration(academyId).exists({ user: user._id, school, role: "teacher", isActivated: true }));

/** 내 드라이브의 파일은 학교에 묶이지 않아, 화면이 고른 학교(지금 보고 있는 학교)의 것으로 내보낸다. */
const schoolOfMine = async ({ academyId, user }, school) => {
  if (!isId(school)) throw new ShareError(400, "shareNotAllowed");
  if (!findSchoolMembership(user, school) || !(await teachesAt(academyId, user, school))) throw refused();
  return school;
};

const schoolOfBoard = async ({ academyId, user }, board) => {
  const school = postBoardSchool(board);
  const { role } = await boardAccess(academyId, board, user);
  if (role !== "teacher" && !isSchoolManager(user, school)) throw refused();
  return school;
};

const openMine = async (ctx, id) => {
  if (!driveUsable(ctx.academy)) throw missing();
  try {
    return await openItem({ ...ctx, features: driveFeaturesOf(ctx.academy) }, id);
  } catch (err) {
    if (err instanceof DriveError) throw missing();
    throw err;
  }
};

/** 링크를 다룰 수 있는 파일을 연다. */
export const manage = async (ctx, id, { school } = {}) => {
  const { item, space, rights } = await openMine(ctx, id);
  if (item.kind !== "file" || !rights.change) throw refused();
  return {
    school: space.board ? await schoolOfBoard(ctx, space.board) : await schoolOfMine(ctx, school),
    needsDownload: !modeOf(item),
  };
};

/** 파일이 놓인 자리가 아직 열려 있는가: 보드가 살아 있거나, 내 드라이브의 주인이 아직 이 학원 사람이다. */
const isPlaceOpen = async (academyId, academy, item) => {
  if (item.spaceType === "user") return Boolean(await findActiveAccount(academyId, item.spaceId));
  if (!driveFeaturesOf(academy).board) return false;
  const board = await findLiveBoard(academyId, idText(item.spaceId));
  return Boolean(board) && !(await schoolBoardOff(academyId, board));
};

/** 지금 밖에 보이는 모습. 보일 수 없으면 null */
export const show = async (academyId, id, academy) => {
  if (!driveUsable(academy)) return null;
  const item = await DriveItem(academyId).findOne({ _id: id, live: true, kind: "file" }).lean();
  if (!item || !(await pathOf(academyId, item)) || !(await isPlaceOpen(academyId, academy, item))) return null;
  const mode = modeOf(item);
  return {
    title: item.name,
    mode,
    main: { name: item.name, size: item.size, key: item.key, ext: item.ext, streamed: STREAMED.has(mode) },
    attachments: [],
  };
};
