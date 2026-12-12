/**
 * BoardAPI namespace
 * @namespace APIs.BoardAPI
 * @see TBoard in {@link Models.Board}
 */
import { logger } from "../log/logger.js";
import _ from "lodash";
import {
  AltForm,
  AltFormFavorite,
  AltSheet,
  AltSheetRow,
  Board,
  BoardFavorite,
  CalendarEvent,
  Enrollment,
  Post,
  School,
  Season,
  SurveyResponse,
  Syllabus,
} from "../models/index.js";
import {
  canManageBoard,
  isBoardMember,
  isBoardMemberAsUser,
  getUserRoleInSeason,
  getBoardMembers,
  getBoardWorkflowCandidates,
  isSeasonScopedBoard,
  canAccessSeasonBoard,
  canAccessSeasonBoardFromRoles,
  loadUserSeasonRoles,
  resolveBoardSeasonRole,
  hasActiveSeasonRegistration,
  lookupAltBoardRole,
  nextAltRoleOnAddWriter,
  nextAltRoleOnRemoveWriter,
} from "../services/boards.js";
import { sendAutoNotification, isBoardNotificationEnabled } from "../services/notifications.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import {
  syncBoardChatParticipants,
  deactivateBoardChatRoom,
} from "../services/boardChat.js";

import {
  FIELD_REQUIRED,
  FIELD_IN_USE,
  PERMISSION_DENIED,
  __NOT_FOUND,
  LIMIT_FILE_SIZE,
  INVALID_FILE_TYPE,
} from "../messages/index.js";
import { cloneAltFormToBoard } from "../services/altFormClone.js";
import { boardMulter } from "../_s3/boardMulter.js";
import { tryCommitUpload } from "../services/academyStorage.js";

/**
 * 수업 연결 보드에 syllabusMeta(수업명·수업 경로)를 붙인다.
 * @param {string} academyId
 * @param {Object|Object[]} boardsOrBoard - lean/plain board 또는 배열
 * @param {Object} user - req.user
 * @returns {Promise<Object|Object[]>}
 */
const attachSyllabusMeta = async (academyId, boardsOrBoard, user) => {
  const isArray = Array.isArray(boardsOrBoard);
  const boards = isArray ? boardsOrBoard : [boardsOrBoard];
  if (boards.length === 0) return boardsOrBoard;

  const syllabusIds = [
    ...new Set(
      boards
        .map((b) => b?.syllabus?.toString?.() || b?.syllabus)
        .filter(Boolean)
        .map(String)
    ),
  ];
  if (syllabusIds.length === 0) return boardsOrBoard;

  const syllabuses = await Syllabus(academyId)
    .find({ _id: { $in: syllabusIds } })
    .select("classTitle teachers user season year term")
    .lean();
  const sylMap = new Map(syllabuses.map((s) => [s._id.toString(), s]));

  const enrollments = await Enrollment(academyId)
    .find({
      student: user._id,
      syllabus: { $in: syllabusIds },
    })
    .select("_id syllabus")
    .lean();
  const enrollBySyl = new Map(
    enrollments.map((e) => [e.syllabus.toString(), e._id.toString()])
  );

  const userOid = user._id.toString();

  const enriched = boards.map((board) => {
    const obj =
      board && typeof board.toObject === "function" ? board.toObject() : { ...board };
    if (!obj.syllabus) return obj;

    const sylId = obj.syllabus.toString();
    const syl = sylMap.get(sylId);
    const classTitle = syl?.classTitle || obj.name || "";
    const isMentor =
      !!syl &&
      (syl.user?.toString() === userOid ||
        (syl.teachers || []).some((t) => t._id?.toString() === userOid));

    const isManager = isSchoolManager(user, obj.school || obj.schoolId || syl?.school);

    let coursePath = null;
    if (isMentor || isManager) {
      coursePath = `/courses/mentoring/${sylId}`;
    } else if (enrollBySyl.has(sylId)) {
      coursePath = `/courses/enrolled/${enrollBySyl.get(sylId)}`;
    }

    obj.syllabusMeta = {
      _id: sylId,
      classTitle,
      coursePath,
      season: syl?.season?.toString?.() || null,
      year: syl?.year || null,
      term: syl?.term || null,
    };
    return obj;
  });

  return isArray ? enriched : enriched[0];
};

/**
 * @memberof APIs.BoardAPI
 * @function CBoard API
 * @description 게시판 생성 API
 * @version 2.0.0
 *
 * @param {Object} req
 * @param {"POST"} req.method
 * @param {"/boards"} req.url
 *
 * @param {Object} req.body
 * @param {string} req.body.school - school._id
 * @param {string} req.body.name - 게시판 이름
 * @param {string?} req.body.description - 게시판 설명
 * @param {Object?} req.body.members - 멤버 설정
 * @param {Object?} req.body.writers - 작성자 설정
 *
 * @param {Object} res
 * @param {Object} res.board - 생성된 게시판
 */

const boardPresetColors = [
  "#6366f1", "#8b5cf6", "#ec4899", "#14b8a6", "#f59e0b",
  "#3b82f6", "#10b981", "#ef4444", "#78716c", "#0ea5e9",
];

function hashStringToIndex(str, max) {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 33) ^ str.charCodeAt(i);
  }
  return Math.abs(hash) % max;
}

export const create = async (req, res) => {
  try {
    for (let field of ["school", "name"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    const school = await School(req.user.academyId).findById(req.body.school);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    // 관리자가 아닌 경우 생성 권한 체크
    const isAdminOrManager = isSchoolManager(req.user, school._id);
    if (!isAdminOrManager) {
      const role = await getUserRoleInSeason(req.user.academyId, school.schoolId, req.user);
      const permission = school.boardCreationPermission || { teacher: false, student: false };
      if (!role || !permission[role]) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }
    }

    // slug 생성 (이름을 URL-safe하게 변환)
    let baseSlug = req.body.name
      .toLowerCase()
      .replace(/[^a-z0-9가-힣]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || `board-${Date.now()}`;

    // slug 충돌 시 숫자 접미사 추가
    let slug = baseSlug;
    let slugSuffix = 1;
    while (await Board(req.user.academyId).findOne({ school: school._id, slug })) {
      slugSuffix++;
      slug = `${baseSlug}-${slugSuffix}`;
    }

    // boardType 결정: admin/manager → official, 그 외 → user
    const boardType = isAdminOrManager ? "official" : "user";

    const scope = req.body.scope === "season" ? "season" : "school";
    let season = undefined;
    let seasonYear = undefined;
    let seasonTerm = undefined;

    if (scope === "season") {
      if (!req.body.season) {
        return res.status(400).send({ message: FIELD_REQUIRED("season") });
      }
      const seasonDoc = await Season(req.user.academyId).findById(
        req.body.season
      );
      if (!seasonDoc) {
        return res.status(404).send({ message: __NOT_FOUND("season") });
      }
      if (seasonDoc.school.toString() !== school._id.toString()) {
        return res.status(400).send({
          message: "시즌이 해당 학교에 속하지 않습니다.",
        });
      }
      season = seasonDoc._id;
      seasonYear = seasonDoc.year;
      seasonTerm = seasonDoc.term;
    }

    const altBoardRole = new Map();
    altBoardRole.set(req.user._id.toString(), "admin");

    const board = await Board(req.user.academyId).create({
      school: school._id,
      schoolId: school.schoolId,
      schoolName: school.schoolName,
      scope,
      ...(scope === "season"
        ? { season, seasonYear, seasonTerm }
        : {}),
      name: req.body.name,
      slug,
      description: req.body.description || "",
      creator: req.user._id,
      creatorId: req.user.userId,
      creatorName: req.user.userName,
      boardMode: "alt",
      boardType,
      altBoardRole,
      contentViewMode: req.body.contentViewMode || "table",
      coverColor:
        (typeof req.body.coverColor === "string" &&
          req.body.coverColor.trim()) ||
        boardPresetColors[
          hashStringToIndex(req.body.name, boardPresetColors.length)
        ],
    });

    return res.status(200).send({ board });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.BoardAPI
 * @function DuplicateBoard API
 * @description 보드 복제 (설정 + 양식 구조 + 빈 시트 + 문서). 응답·채팅·수업 연결 비복사.
 * body.copyForms / body.copyPosts가 false면 활동 / 문서를 옮기지 않는다(기본은 둘 다 옮김).
 */
export const duplicate = async (req, res) => {
  try {
    const source = await Board(req.user.academyId).findById(req.params._id);
    if (!source || !source.isActive) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }
    if (!canManageBoard(source, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const isAdminOrManager = isSchoolManager(req.user, source.school);
    const boardType = isAdminOrManager ? "official" : "user";

    const name =
      (typeof req.body?.name === "string" && req.body.name.trim()) ||
      `${source.name} (복사)`;

    let baseSlug = name
      .toLowerCase()
      .replace(/[^a-z0-9가-힣]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || `board-${Date.now()}`;
    let slug = baseSlug;
    let slugSuffix = 1;
    while (
      await Board(req.user.academyId).findOne({
        school: source.school,
        slug,
      })
    ) {
      slugSuffix++;
      slug = `${baseSlug}-${slugSuffix}`;
    }

    const executorMember = {
      user: req.user._id,
      userId: req.user.userId,
      userName: req.user.userName,
    };

    const copyGroups = (src) => ({
      groups: {
        manager: src?.groups?.manager ?? false,
        teacher: src?.groups?.teacher ?? false,
        student: src?.groups?.student ?? false,
      },
      users: [executorMember],
    });

    const altBoardRole = new Map();
    altBoardRole.set(req.user._id.toString(), "admin");

    const board = await Board(req.user.academyId).create({
      school: source.school,
      schoolId: source.schoolId,
      schoolName: source.schoolName,
      scope: "school",
      name,
      slug,
      description: source.description || "",
      creator: req.user._id,
      creatorId: req.user.userId,
      creatorName: req.user.userName,
      boardMode: source.boardMode || "alt",
      boardType,
      altBoardRole,
      contentViewMode: source.contentViewMode || "table",
      coverColor:
        source.coverColor ||
        boardPresetColors[hashStringToIndex(name, boardPresetColors.length)],
      chatEnabled: source.chatEnabled !== false,
      notificationEvents: source.notificationEvents,
      members: copyGroups(source.members),
      writers: copyGroups(source.writers),
    });

    const copyForms = req.body?.copyForms !== false;
    const copyPosts = req.body?.copyPosts !== false;

    const forms = copyForms
      ? await AltForm(req.user.academyId)
          .find({ board: source._id, isActive: true })
          .sort({ createdAt: 1 })
      : [];
    for (const form of forms) {
      await cloneAltFormToBoard(req.user.academyId, form, board, req.user, {
        keepTitle: true,
        forceDraft: true,
      });
    }

    const posts = copyPosts
      ? await Post(req.user.academyId)
          .find({ board: source._id, isActive: true })
          .sort({ isPinned: -1, createdAt: 1 })
          .lean()
      : [];

    let postCount = 0;
    for (const post of posts) {
      await Post(req.user.academyId).create({
        board: board._id,
        author: req.user._id,
        authorId: req.user.userId,
        authorName: req.user.userName,
        authorProfile: req.user.profile,
        title: post.title || "",
        content: post.content || "",
        isActive: true,
        // 복제본 문서는 양식과 같이 비공개로 시작
        isDraft: true,
        isPinned: !!post.isPinned,
        permissionRead: post.permissionRead || undefined,
        attachments: Array.isArray(post.attachments)
          ? post.attachments.map((a) => ({ ...a, _id: undefined }))
          : [],
      });
      postCount += 1;
    }
    if (postCount > 0) {
      board.postCount = postCount;
      await board.save();
    }

    return res.status(200).send({ board });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.BoardAPI
 * @function RBoards/RBoard API
 * @description 게시판 목록/상세 조회 API
 * @version 2.0.0
 */
export const find = async (req, res) => {
  try {
    /* RBoard */
    if (req.params._id) {
      const board = await Board(req.user.academyId).findById(req.params._id);
      if (!board) {
        return res.status(404).send({ message: __NOT_FOUND("board") });
      }

      if (
        !(await canAccessSeasonBoard(req.user.academyId, board, req.user))
      ) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }

      // 멤버 확인 (시즌 보드는 해당 시즌 Registration 역할 사용)
      const role = await getUserRoleInSeason(
        req.user.academyId,
        board.schoolId,
        req.user,
        isSeasonScopedBoard(board) ? board.season : null
      );
      if (!isBoardMember(board, req.user, role)) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }

      const boardWithMeta = await attachSyllabusMeta(
        req.user.academyId,
        board,
        req.user
      );
      const workflowCandidates = await getBoardWorkflowCandidates(
        req.user.academyId,
        board,
        isSeasonScopedBoard(board) ? board.season : null
      );
      const boardPayload =
        boardWithMeta && typeof boardWithMeta.toObject === "function"
          ? boardWithMeta.toObject()
          : { ...boardWithMeta };
      return res.status(200).send({
        board: { ...boardPayload, ...workflowCandidates },
      });
    }

    /* RBoards */
    if (!("school" in req.query)) {
      return res.status(400).send({ message: FIELD_REQUIRED("school") });
    }

    const school = await School(req.user.academyId).findById(req.query.school);
    if (!school) {
      return res.status(404).send({ message: __NOT_FOUND("school") });
    }

    const currentSeasonId = req.query.season || null;
    const isManageMode = req.query.mode === "manage";

    const { roleBySeason, registeredSeasonIds, currentRole } = await loadUserSeasonRoles(
      req.user.academyId,
      school.schoolId,
      req.user
    );
    const role = currentSeasonId
      ? roleBySeason.get(String(currentSeasonId)) || null
      : currentRole;

    const listFilter = {
      school: school._id,
      isActive: true,
      $or: [
        { scope: "school" },
        { scope: { $exists: false } },
        { scope: null },
      ],
    };
    if (isManageMode) {
      // 관리 모드: 모든 시즌 보드 포함
      listFilter.$or.push({ scope: "season" });
    } else if (currentSeasonId) {
      listFilter.$or.push({ scope: "season", season: currentSeasonId });
    }

    const boards = await Board(req.user.academyId)
      .find(listFilter)
      .sort({ isDefault: -1, boardType: 1, order: 1, createdAt: 1 });

    // 멤버인 게시판만 필터링
    if (isManageMode && !canManageBoard({ creator: null }, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const accessibleBoards = [];
    for (const board of boards) {
      if (isManageMode) {
        if (canManageBoard(board, req.user)) accessibleBoards.push(board);
        continue;
      }
      if (
        !canAccessSeasonBoardFromRoles(board, req.user, registeredSeasonIds)
      ) {
        continue;
      }
      const boardRole = resolveBoardSeasonRole(board, roleBySeason, role);
      if (isBoardMemberAsUser(board, req.user, boardRole)) {
        accessibleBoards.push(board);
      }
    }

    // 즐겨찾기 정보 조회
    const favorites = await BoardFavorite(req.user.academyId).find({
      user: req.user._id,
      school: school._id,
    });
    const favoriteBoardIds = new Set(favorites.map((f) => f.board.toString()));

    // isFavorited 플래그 추가
    const boardsWithFavorites = accessibleBoards.map((board) => {
      const boardObj = board.toObject();
      boardObj.isFavorited = favoriteBoardIds.has(board._id.toString());
      return boardObj;
    });

    let boardsWithMeta = await attachSyllabusMeta(
      req.user.academyId,
      boardsWithFavorites,
      req.user
    );

    // 수업 연결 보드는 school scope라도 학습계획서 시즌 기준으로 한정
    // (시즌 보드의 scope=season 필터와 별개로, 과거 쿼터 수업 보드가 섞여 보이지 않게)
    if (currentSeasonId && !isManageMode) {
      const seasonKey = String(currentSeasonId);
      boardsWithMeta = boardsWithMeta.filter((b) => {
        if (!b.syllabus) return true;
        const syllabusSeason =
          b.syllabusMeta?.season?.toString?.() ||
          b.season?.toString?.() ||
          null;
        return syllabusSeason === seasonKey;
      });
    }

    return res.status(200).send({ boards: boardsWithMeta });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.BoardAPI
 * @function UBoard API
 * @description 게시판 수정 API
 * @version 2.0.0
 */
export const update = async (req, res) => {
  try {
    const board = await Board(req.user.academyId).findById(req.params._id);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    // 관리 권한 확인 (admin/manager 또는 보드 생성자)
    if (!canManageBoard(board, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    // 기본 게시판은 이름 변경 불가
    if (board.isDefault && req.body.name && req.body.name !== board.name) {
      return res.status(400).send({ message: "기본 보드의 이름은 변경할 수 없습니다." });
    }

    if (req.body.name) board.name = req.body.name;
    if ("description" in req.body) board.description = req.body.description;
    if ("order" in req.body) board.order = req.body.order;
    if ("contentViewMode" in req.body) {
      const validModes = ["table", "blog"];
      if (validModes.includes(req.body.contentViewMode)) {
        board.contentViewMode = req.body.contentViewMode;
      }
    }
    if ("coverColor" in req.body)
      board.coverColor = req.body.coverColor || undefined;
    if ("notificationEvents" in req.body) {
      board.notificationEvents = req.body.notificationEvents;
    }
    if ("chatEnabled" in req.body) {
      board.chatEnabled = !!req.body.chatEnabled;
    }

    await board.save();

    return res.status(200).send({ board });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};


/**
 * @memberof APIs.BoardAPI
 * @function CBoardMemberUser API
 * @description 보드 개별 멤버 추가 API
 * @version 2.0.0
 *
 * @param {Object} req.body
 * @param {string} req.body.user - user._id
 * @param {string} req.body.userId
 * @param {string} req.body.userName
 */
export const addMemberUser = async (req, res) => {
  try {
    const board = await Board(req.user.academyId).findById(req.params._id);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    if (!canManageBoard(board, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    for (let field of ["user", "userId", "userName"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    if (isSeasonScopedBoard(board)) {
      const registered = await hasActiveSeasonRegistration(
        req.user.academyId,
        board,
        { _id: req.body.user }
      );
      if (!registered) {
        return res.status(400).send({
          message: "해당 시즌에 등록된 사용자만 초대할 수 있습니다.",
        });
      }
    }

    if (!board.members) {
      board.members = { groups: { manager: true, teacher: true, student: true }, users: [] };
    }

    // 중복 체크
    const isNew = !board.members.users.some((u) => u.userId === req.body.userId);
    if (isNew) {
      board.members.users.push({
        user: req.body.user,
        userId: req.body.userId,
        userName: req.body.userName,
      });
    }

    // altBoardRole 동기화 (이미 더 높은 역할이면 스킵)
    if (!board.altBoardRole) board.altBoardRole = new Map();
    const existingRole = board.altBoardRole.get(req.body.user.toString());
    if (!existingRole || existingRole === "respondent") {
      if (!existingRole) {
        board.altBoardRole.set(req.body.user.toString(), "respondent");
      }
    }
    board.markModified("altBoardRole");

    board.markModified("members");
    await board.save();

    // 초대 알림 발송
    if (isNew) {
      try {
        const notifEnabled = await isBoardNotificationEnabled(
          req.user.academyId,
          board.school,
          board,
          "boardInvitation"
        );

        if (notifEnabled) {
          await sendAutoNotification({
            academyId: req.user.academyId,
            toUserList: [{
              user: req.body.user,
              userId: req.body.userId,
              userName: req.body.userName,
            }],
            notificationType: "boardInvitation",
            category: "보드",
            title: `${board.name} 보드에 초대되었습니다`,
            description: `${req.user.userName}님이 "${board.name}" 보드에 초대했습니다.`,
            relatedEntity: { type: "board", id: board._id },
            fromUser: req.user,
          });
        }
      } catch (notifErr) {
        logger.error(`Board invitation notification failed: ${notifErr.message}`);
      }
    }

    // 보드 채팅방 참여자 동기화
    try {
      await syncBoardChatParticipants(req.user.academyId, board);
    } catch (syncErr) {
      logger.error(`Board chat sync failed: ${syncErr.message}`);
    }

    return res.status(200).send({ board });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.BoardAPI
 * @function DBoardMemberUser API
 * @description 보드 개별 멤버 제거 API
 * @version 2.0.0
 *
 * @param {Object} req.query
 * @param {string} req.query.userId - 제거할 사용자의 userId
 */
export const removeMemberUser = async (req, res) => {
  try {
    const board = await Board(req.user.academyId).findById(req.params._id);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    if (!canManageBoard(board, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    if (!req.query.userId) {
      return res.status(400).send({ message: FIELD_REQUIRED("userId") });
    }

    // 제거할 사용자의 user ObjectId 찾기
    const removedUser = board.members?.users?.find(
      (u) => u.userId === req.query.userId
    );

    if (board.members?.users) {
      board.members.users = board.members.users.filter(
        (u) => u.userId !== req.query.userId
      );
      board.markModified("members");
    }

    // 멤버에서 제거 시 작성자에서도 제거
    if (board.writers?.users) {
      board.writers.users = board.writers.users.filter(
        (u) => u.userId !== req.query.userId
      );
      board.markModified("writers");
    }

    // altBoardRole에서도 제거
    if (removedUser && board.altBoardRole) {
      board.altBoardRole.delete(removedUser.user.toString());
      board.markModified("altBoardRole");
    }

    await board.save();

    // 보드 채팅방 참여자 동기화
    try {
      await syncBoardChatParticipants(req.user.academyId, board);
    } catch (syncErr) {
      logger.error(`Board chat sync failed: ${syncErr.message}`);
    }

    return res.status(200).send({ board });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.BoardAPI
 * @function CBoardWriterUser API
 * @description 보드 개별 작성자 추가 API
 * @version 2.0.0
 */
export const addWriterUser = async (req, res) => {
  try {
    const board = await Board(req.user.academyId).findById(req.params._id);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    if (!canManageBoard(board, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    for (let field of ["user", "userId", "userName"]) {
      if (!(field in req.body)) {
        return res.status(400).send({ message: FIELD_REQUIRED(field) });
      }
    }

    if (isSeasonScopedBoard(board)) {
      const registered = await hasActiveSeasonRegistration(
        req.user.academyId,
        board,
        { _id: req.body.user }
      );
      if (!registered) {
        return res.status(400).send({
          message: "해당 시즌에 등록된 사용자만 초대할 수 있습니다.",
        });
      }
    }

    if (!board.writers) {
      board.writers = { groups: { manager: true, teacher: true, student: false }, users: [] };
    }

    if (!board.writers.users.some((u) => u.userId === req.body.userId)) {
      board.writers.users.push({
        user: req.body.user,
        userId: req.body.userId,
        userName: req.body.userName,
      });
    }

    // altBoardRole 승격 (admin이면 유지)
    if (!board.altBoardRole) board.altBoardRole = new Map();
    const writerOid = req.body.user.toString();
    const existingRole = lookupAltBoardRole(board, writerOid);
    board.altBoardRole.set(writerOid, nextAltRoleOnAddWriter(existingRole));
    board.markModified("altBoardRole");

    board.markModified("writers");
    await board.save();

    return res.status(200).send({ board });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.BoardAPI
 * @function DBoardWriterUser API
 * @description 보드 개별 작성자 제거 API
 * @version 2.0.0
 */
export const removeWriterUser = async (req, res) => {
  try {
    const board = await Board(req.user.academyId).findById(req.params._id);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    if (!canManageBoard(board, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    if (!req.query.userId) {
      return res.status(400).send({ message: FIELD_REQUIRED("userId") });
    }

    // 제거할 작성자의 user ObjectId 찾기
    const removedWriter = board.writers?.users?.find(
      (u) => u.userId === req.query.userId
    );

    if (board.writers?.users) {
      board.writers.users = board.writers.users.filter(
        (u) => u.userId !== req.query.userId
      );
      board.markModified("writers");
    }

    // altBoardRole: admin 유지, writer만 respondent로 강등, 비멤버면 삭제
    if (removedWriter && board.altBoardRole) {
      const writerOid = removedWriter.user.toString();
      const isMember = board.members?.users?.some(
        (u) => u.userId === req.query.userId
      );
      const existingRole = lookupAltBoardRole(board, writerOid);
      const nextRole = nextAltRoleOnRemoveWriter(existingRole, !!isMember);
      if (nextRole === null) {
        board.altBoardRole.delete(writerOid);
      } else {
        board.altBoardRole.set(writerOid, nextRole);
      }
      board.markModified("altBoardRole");
    }

    await board.save();

    return res.status(200).send({ board });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.BoardAPI
 * @function LeaveBoardMember API
 * @description 보드 탈퇴 API (자기 자신을 멤버에서 제거)
 * @version 2.0.0
 */
export const leaveBoard = async (req, res) => {
  try {
    const board = await Board(req.user.academyId).findById(req.params._id);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    // 기본 보드에서는 탈퇴 불가
    if (board.isDefault) {
      return res.status(400).send({ message: "기본 보드에서는 탈퇴할 수 없습니다." });
    }

    // 관리자 또는 보드 생성자는 탈퇴 불가
    if (canManageBoard(board, req.user)) {
      return res.status(400).send({ message: "관리자 또는 보드 생성자는 탈퇴할 수 없습니다." });
    }

    // 멤버에서 제거
    if (board.members?.users) {
      board.members.users = board.members.users.filter(
        (u) => u.userId !== req.user.userId
      );
      board.markModified("members");
    }

    // 작성자에서도 제거
    if (board.writers?.users) {
      board.writers.users = board.writers.users.filter(
        (u) => u.userId !== req.user.userId
      );
      board.markModified("writers");
    }

    await board.save();

    // 보드 채팅방 참여자 동기화
    try {
      await syncBoardChatParticipants(req.user.academyId, board);
    } catch (syncErr) {
      logger.error(`Board chat sync failed: ${syncErr.message}`);
    }

    return res.status(200).send({});
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.BoardAPI
 * @function DBoard API
 * @description 게시판 삭제 API (soft delete)
 * @version 1.0.0
 */
export const remove = async (req, res) => {
  try {
    const board = await Board(req.user.academyId).findById(req.params._id);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    if (!canManageBoard(board, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    if (board.isDefault) {
      return res.status(400).send({ message: "기본 보드는 삭제할 수 없습니다." });
    }

    const academyId = req.user.academyId;
    const boardId = board._id;

    // 1. 게시글 관련 데이터 삭제
    const posts = await Post(academyId).find({ board: boardId }).select("_id");
    const postIds = posts.map((p) => p._id);
    if (postIds.length > 0) {
      await SurveyResponse(academyId).deleteMany({ post: { $in: postIds } });
      await Post(academyId).deleteMany({ board: boardId });
    }

    // 2. Alt Board 관련 데이터 삭제
    const altForms = await AltForm(academyId)
      .find({ board: boardId })
      .select("_id");
    const altFormIds = altForms.map((f) => f._id);
    if (altFormIds.length > 0) {
      await AltSheetRow(academyId).deleteMany({ board: boardId });
      await AltSheet(academyId).deleteMany({ board: boardId });
      await AltForm(academyId).deleteMany({ board: boardId });
      await CalendarEvent(academyId).deleteMany({
        sourceType: "altForm",
        sourceId: {
          $regex: `^altForm-(${altFormIds.join("|")})`,
        },
      });
    }

    // 3. 보드 채팅방 비활성화
    await deactivateBoardChatRoom(academyId, boardId);

    // 4. 즐겨찾기 삭제
    await BoardFavorite(academyId).deleteMany({ board: boardId });
    await AltFormFavorite(academyId).deleteMany({ board: boardId });

    // 5. Syllabus 참조 해제 (Alt Board인 경우)
    if (board.syllabus) {
      await Syllabus(academyId).updateOne(
        { _id: board.syllabus },
        { $unset: { altBoard: 1 } }
      );
    }

    // 6. 보드 삭제
    await board.deleteOne();

    return res.status(200).send();
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.BoardAPI
 * @function RBoardMemberList API
 * @description 보드 멤버 사용자 목록 (resolved) 조회 API
 * @version 2.0.0
 */
export const findMemberList = async (req, res) => {
  try {
    const board = await Board(req.user.academyId).findById(req.params._id);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    if (
      !(await canAccessSeasonBoard(req.user.academyId, board, req.user))
    ) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const role = await getUserRoleInSeason(
      req.user.academyId,
      board.schoolId,
      req.user,
      isSeasonScopedBoard(board) ? board.season : null
    );
    if (!isBoardMember(board, req.user, role)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    const users = await getBoardMembers(
      req.user.academyId,
      board,
      isSeasonScopedBoard(board) ? board.season : req.query.season
    );
    return res.status(200).send({ users });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};

/**
 * @memberof APIs.BoardAPI
 * @function UBoardCoverImage API
 * @description 보드 커버 이미지 업로드 API
 * @version 1.0.0
 */
export const updateCoverImage = async (req, res) => {
  boardMulter.single("img")(req, {}, async (err) => {
    try {
      if (err) {
        switch (err.code) {
          case "LIMIT_FILE_SIZE":
            return res.status(409).send({ message: LIMIT_FILE_SIZE });
          case "INVALID_FILE_TYPE":
            return res.status(409).send({ message: INVALID_FILE_TYPE });
          default:
            return res.status(500).send({ message: err.code });
        }
      }

      if (
        !(await tryCommitUpload(res, req.user.academyId, req.file))
      ) {
        return;
      }

      const board = await Board(req.user.academyId).findById(req.params._id);
      if (!board) {
        return res.status(404).send({ message: __NOT_FOUND("board") });
      }

      if (!canManageBoard(board, req.user)) {
        return res.status(403).send({ message: PERMISSION_DENIED });
      }

      board.coverImage = req.file.location;
      await board.save();
      return res.status(200).send({ coverImage: board.coverImage });
    } catch (err) {
      logger.error(err.message);
      return res.status(500).send({ message: "서버 오류가 발생했습니다." });
    }
  });
};

/**
 * @memberof APIs.BoardAPI
 * @function DBoardCoverImage API
 * @description 보드 커버 이미지 삭제 API
 * @version 1.0.0
 */
export const deleteCoverImage = async (req, res) => {
  try {
    const board = await Board(req.user.academyId).findById(req.params._id);
    if (!board) {
      return res.status(404).send({ message: __NOT_FOUND("board") });
    }

    if (!canManageBoard(board, req.user)) {
      return res.status(403).send({ message: PERMISSION_DENIED });
    }

    board.coverImage = undefined;
    await board.save();
    return res.status(200).send({});
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};
