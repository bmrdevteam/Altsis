/**
 * 보드 글 찾기·읽기. 읽기만 하며 읽음 기록·조회수는 남기지 않는다.
 *
 * "기말고사 범위 공지 뭐라고 올렸지", "이 보드에 최근 글 뭐 있어"는 Alter가 보드 글을 읽지 못해
 * 화면 위치만 알려 주던 일이다(2026-12-12 네 기둥 평가: post.search 닿지 않음).
 * 볼 수 있는 범위는 화면과 같다: 이 학교의 보드 중 내가 구성원인 보드(isBoardMember), 그 안에서
 * 글 열람 권한(canUserSeePost, 비공개 초안은 작성자만)을 통과한 글.
 * 글 본문과 댓글은 남이 쓴 글이므로 untrustedOutput이다.
 */

import { readLine as lineSaid } from "../../core/sayLine.js";
import { openTitle } from "../../core/say.js";
import { z } from "zod";
import { quoteWith } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardRead } from "../lib/boardWork.js";
import { notInEvent } from "../lib/chatOnly.js";
import { boardLabel, pickBoard } from "../lib/boardTargets.js";
import { missingBoardAsk } from "../lib/saidBoard.js";
import { pointsAtOpenBoard } from "../../routing/rules/pointsAtOpen.js";
import { seoulLabel } from "../lib/wallTime.js";
import {
  audienceLine,
  boardNames,
  chars,
  countBoardPosts,
  countComments,
  countReaders,
  dayOf,
  findPosts,
  ID_RE,
  idText,
  listLine,
  loadComments,
  loadReadableBoards,
  oneLine,
  pickPost,
  readerBits,
  postPath,
  titleHitCounts,
  visiblePosts,
  escapeRegex,
} from "../lib/boardPosts.js";

const REACTION_RE = /(반응|좋아요|공감|리액션|이모지|reaction|like)/i;
// 글마다 읽은 사람 수를 늘 센다(#1759). 셈이 없으니 「아무도 안 읽은 글」을 근거 없이 「없습니다」로 단정했다.
export const READ_STATUS_NOTE =
  "읽은 사람 수는 공개 글을 작성자가 아닌 사람이 연 기록입니다(비공개 초안은 작성자만 봄). 「아무도 안 읽은 글」은 「작성자 말고 읽은 사람 0명」인 글이고, 위는 최근 글만 본 것입니다.";
export const NO_REACTIONS =
  "보드 글에는 반응(좋아요·공감) 기능이 없습니다. 반응 수를 물었으면 표에 「정보 없음」으로 두지 말고 보드 글에는 반응 기능이 없다고 한 줄로 말하세요.";

/** 한 글 본문을 보여 주는 길이. */
const READ_MAX = 12000;
const LIST_MAX = 10;
// "댓글 달린 글"은 최근 글을 이만큼 보고 댓글 수로 거른다.
const COMMENT_SCAN = 200;

const input = z
  .object({
    board: z.string().trim().max(80).optional().describe("보드 이름. 비우면 지금 연 보드(없으면 볼 수 있는 모든 보드)"),
    query: z.string().trim().max(80).optional().describe("제목·본문에서 찾을 말. 비우면 최근 글 목록"),
    post: z.string().trim().max(120).optional().describe("본문과 댓글까지 읽을 글의 id(목록에 있음) 또는 제목(일부)"),
    withComments: z.boolean().optional().describe("댓글이 달린 글만 볼 때 true"),
  })
  .strict();

const readOne = async (ctx, { post, entry }) => {
  const body = String(post.content || "");
  const shown = body.length > READ_MAX ? `${body.slice(0, READ_MAX)}\n…(뒤 ${chars(body.slice(READ_MAX))}자 생략)` : body;
  const { count, rows } = await loadComments(ctx, post);
  const readLine = readerBits(post, await countReaders(ctx, [post]));
  // 댓글은 쓴 사람·시각과 함께 그대로 준다(질문 모으기·답 공지 초안의 근거, #772). 답글은 ↳로 표시.
  const comments = rows.map(
    (row) => `- ${row.parentComment ? "↳ " : ""}${row.authorName || "이름 없음"}(${seoulLabel(row.createdAt)}): ${oneLine(row.content, 300)}`
  );
  const head = [
    `「${boardLabel(entry.board)}」 보드의 ${post.isDraft ? "비공개 초안" : "글"} 「${post.title}」`,
    `${post.authorName || "작성자 모름"} · ${dayOf(post.createdAt)} · 본문 ${chars(body)}자 · 댓글 ${count}개 · 조회 ${Number(post.viewCount) || 0}회`,
    `${audienceLine(post)}.${readLine ? ` ${readLine}(누가 읽었는지 이름은 알려 주지 않음).` : ""}`,
  ].join("\n");
  const tail = count
    ? `\n댓글${count > rows.length ? `(최근 ${rows.length}개)` : ""}:\n${comments.join("\n")}`
    : "";
  return {
    summary: lineSaid(`${head}\n---\n${shown || "(본문 없음)"}\n---${tail}`, post.isDraft ? "read.postDraft" : "read.post", { board: boardLabel(entry.board), title: post.title }),
    links: [{ kind: "page", title: openTitle(post.title), path: postPath(idText(entry.board), idText(post)) }],
  };
};

export default defineTool({
  name: "read_board_posts",
  label: "보드 글 읽기",
  activity: "보드 글 읽는 중",
  description:
    "볼 수 있는 보드의 글을 찾고 읽습니다: 최근 글 목록(올린 시각 최신순, 글마다 댓글 수·조회수), 댓글 달린 글만 보기, 제목·본문에서 말 찾기, 글 하나의 본문·댓글·조회수·볼 수 있는 사람. 읽기만 하며 읽음 표시를 남기지 않습니다.",
  input,
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "보드 글·공지 내용은 read_board_posts로 읽고 답합니다(위치 안내로 끝내지 않음).",
  ],
  // 「문서함」은 사이드바 「문서」(학생·출력 양식을 골라 만드는 출력 문서) 화면이다. 보드 글로 읽어 「이 보드에 글이 없다」고
  // 답했다(#1159 37R ①). 보드를 함께 말하면(보드 「문서」 탭) 막지 않는다.
  notFor: [
    {
      words: ["문서함"],
      onlyWhen: (pageContext, text) => !String(text).includes("보드"),
      say: "「문서함」은 사이드바 「문서」 화면(학생과 출력 양식을 골라 기록으로 문서를 만드는 곳)입니다. 쌓아 둔 문서 목록이 없고 Alter는 그 화면의 목록을 읽지 않으니, 보드 글로 바꿔 읽지 말고 그 화면에서 학생·양식을 고르면 된다고 알리세요. 보드 「문서」 탭 글을 말한 것이면 보드 이름을 물으세요.",
    },
  ],
  // 남이 쓴 글로 도는 이벤트 실행에는 주지 않는다(보드 글은 남이 쓴 글이다).
  include: (deps = {}) => notInEvent(deps) && wantsBoardRead(deps, "board"),
  async handler(ctx, args = {}) {
    const scopeAll = await loadReadableBoards(ctx);
    if (!scopeAll.length) return { summary: "볼 수 있는 보드가 없습니다." };
    let scope = scopeAll;
    const pageBoard = idText(ctx.pageContext?.boardId);
    const here = pageBoard ? scopeAll.filter((entry) => idText(entry.board) === pageBoard) : [];
    // 사용자가 이름으로 짚은 보드(「나의 보드」)가 없으면 아무 보드나 읽지 않고 고르는 카드를 낸다(saidBoard.js).
    const said = !(here.length && pointsAtOpenBoard(ctx.userMessage)) && pickBoard(scopeAll.map((entry) => entry.board), args.board, null, { message: ctx.userMessage }).said;
    if (said) return missingBoardAsk(ctx, { phrase: said, candidates: scopeAll.map((entry) => entry.board), what: "볼", allowNew: false });
    // "이 보드"라고 했으면 모델이 앞 대화의 다른 보드 이름을 넘겨도 지금 연 보드를 본다(#888 재시험).
    if (here.length && pointsAtOpenBoard(ctx.userMessage)) {
      scope = here;
    } else if (args.board) {
      const picked = pickBoard(
        scopeAll.map((entry) => entry.board),
        args.board,
        null
      );
      if (!picked.board) {
        const names = boardNames(scopeAll);
        const why = picked.missed ? `${quoteWith(args.board.slice(0, 40), "이/가")} 들어간 보드가 없습니다.` : "어느 보드인지 사용자에게 물으세요.";
        return { summary: `${why} 볼 수 있는 보드: ${names}.` };
      }
      scope = scopeAll.filter((entry) => idText(entry.board) === idText(picked.board));
    } else if (here.length && !args.query) {
      scope = here;
    }
    const boardIds = scope.map((entry) => entry.board._id);

    // 글 하나 읽기: post에 제목·id, 또는 글 화면에서 찾을 말 없이 부를 때 지금 연 글.
    const openPost = !args.post && !args.query && idText(ctx.pageContext?.postId);
    const want = args.post || openPost;
    if (want) {
      const filter = ID_RE.test(String(want)) ? { _id: want, board: { $in: boardIds } } : { board: { $in: boardIds } };
      const found = visiblePosts(await findPosts(ctx, filter, ID_RE.test(String(want)) ? 1 : 200), scope, ctx);
      if (ID_RE.test(String(want))) {
        if (!found.length) return { summary: "그 글을 찾지 못했거나 볼 권한이 없습니다." };
        return readOne(ctx, found[0]);
      }
      // 댓글 달린 글을 찾는 중이면 후보 전체의 댓글 수를 세어 댓글 있는 글로 좁힌다. 제목에 맞는 글이 없으면
      // (되묻기 답 "댓글이 달린 글"을 제목으로 넘긴 때) 댓글 있는 글이 하나뿐일 때 그 글을 읽는다.
      const counts = args.withComments
        ? await countComments(ctx, found.map((one) => one.post._id))
        : await titleHitCounts(ctx, found, want);
      const picked = pickPost(found, want, { openId: idText(ctx.pageContext?.postId), counts, withComments: args.withComments === true });
      if (picked.hit) return readOne(ctx, picked.hit);
      if (args.withComments && counts) {
        const commented = found.filter((one) => (counts.get(idText(one.post)) ?? 0) > 0);
        if (commented.length === 1) return readOne(ctx, commented[0]);
      }
      return { summary: picked.error };
    }

    const filter = { board: { $in: boardIds } };
    if (args.query) {
      const pattern = new RegExp(escapeRegex(args.query.replace(/\s+/g, " ")), "i");
      filter.$or = [{ title: pattern }, { content: pattern }];
    }
    const scanned = visiblePosts(await findPosts(ctx, filter, args.withComments ? COMMENT_SCAN : LIST_MAX * 3, { newest: true }), scope, ctx);
    const counted = await countComments(ctx, (args.withComments ? scanned : scanned.slice(0, LIST_MAX)).map((one) => one.post._id));
    const withCount = scanned.map((one) => ({ ...one, comments: counted.get(idText(one.post)) ?? 0 }));
    const picked = (args.withComments ? withCount.filter((one) => one.comments > 0) : withCount).slice(0, LIST_MAX);
    const readers = await countReaders(ctx, picked.map((one) => one.post));
    const found = picked.map((one) => ({ ...one, readers }));
    const where = scope.length === 1 ? `「${boardLabel(scope[0].board)}」 보드` : `볼 수 있는 보드 ${scope.length}곳`;
    // 화면 문서 탭은 최근 20개만 불러온다. 「전체 몇 건·안 읽은 몇 건」은 이 줄로 답한다(#1699).
    const totals = scope.length === 1 ? await countBoardPosts(ctx, scope[0]) : null;
    const totalLine = totals ? `\n이 보드 글 전체 ${totals.total}개, 그중 내가 안 읽은 글 ${totals.unread}개(문서 탭 배지와 같은 셈, 화면 목록에 불러온 글 수와 다를 수 있음).` : "";
    const what = `${args.query ? `${quoteWith(args.query, "이/가")} 들어간 ` : ""}${args.withComments ? "댓글 달린 " : ""}글`;
    if (!found.length) {
      // 조사 고정: what은 늘 "글"로 끝난다.
      if (args.withComments) return { summary: `${where}의 최근 글 ${scanned.length}개 중 ${what}이 없습니다.${totalLine}` }; // 조사 고정
      return { summary: `${args.query ? `${where}에서 ${what}을 찾지 못했습니다.` : `${where}에 글이 없습니다.`}${totalLine}` }; // 조사 고정
    }
    const head =
      args.query || args.withComments
        ? `${where}에서 ${what} ${found.length}개${args.withComments ? `(최근 글 ${scanned.length}개 중)` : ""}`
        : `${where}의 최근 글 ${found.length}개`;
    // 보드 글에는 반응(좋아요·공감) 기능이 없다. 물었으면 「정보 없음」이 아니라 기능이 없다고 말하게 한다(#888).
    const reactions = REACTION_RE.test(String(ctx.userMessage ?? ctx.message ?? "")) ? `\n${NO_REACTIONS}` : "";
    return {
      summary: `${head}, 올린 시각 최신순(고정 글도 날짜순에 섞음, 본문·댓글까지 읽으려면 post에 그 글의 id):\n${found.map((one) => listLine(one, args.query)).join("\n")}${totalLine}${reactions}${readers?.size ? `\n${READ_STATUS_NOTE}` : ""}`,
      ...(found.length === 1
        ? { links: [{ kind: "page", title: openTitle(found[0].post.title), path: postPath(idText(found[0].entry.board), idText(found[0].post)) }] }
        : {}),
    };
  },
});
