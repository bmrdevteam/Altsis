/**
 * 내가 읽을 수 있는 보드 목록(이름·글 수). 보드 화면 목록과 같은 판정(lib/boardPosts.js loadReadableBoards)이다.
 *
 * 2026-12-19 커넥터 시험: 밖의 AI 앱이 「개발자 보드」「나의 보드」를 찾으려 해도 MCP에는 보드 목록이 없어
 * 보드 이름을 짐작했다. 채팅은 보드 글 읽기(read_board_posts)가 후보 보드 이름을 함께 주므로 MCP에만 싣는다.
 */

import { boardPath } from "../lib/screenPaths.js";
import { readLine } from "../../core/sayLine.js";
import { z } from "zod";
import { defineTool } from "../defineTool.js";
import { boardLabel, isOffList } from "../lib/boardTargets.js";
import { countBoardPosts, idText, loadReadableBoards } from "../lib/boardPosts.js";

const LIST_MAX = 40;

export default defineTool({
  name: "list_my_boards", mcp: "read", studentData: false,
  label: "보드 목록",
  description: "내가 볼 수 있는 이 학교 보드의 이름과 글 수, 보드 화면 바로가기를 읽습니다.",
  input: z.object({}).strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  promptHints: ["보드 이름을 모르면 list_my_boards로 볼 수 있는 보드부터 확인하세요."],
  // MCP에만 싣는다(채팅은 read_board_posts가 보드 후보를 함께 준다).
  include: () => false,
  async handler(ctx) {
    const scope = (await loadReadableBoards(ctx)).filter((entry) => !isOffList(entry.board));
    if (!scope.length) return { summary: "볼 수 있는 보드가 없습니다.", count: 0, boards: [] };
    const shown = scope.slice(0, LIST_MAX);
    const boards = await Promise.all(
      shown.map(async (entry) => {
        const counts = await countBoardPosts(ctx, entry).catch(() => null);
        return {
          name: boardLabel(entry.board),
          ...(Number.isFinite(counts?.total) ? { posts: counts.total } : {}),
          path: boardPath(entry.board),
        };
      })
    );
    const more = scope.length > shown.length ? ` 외 ${scope.length - shown.length}개` : "";
    return {
      summary: readLine(`볼 수 있는 보드 ${scope.length}개: ${boards.map((board) => `「${board.name}」`).join(", ")}${more}.`, "read.boards", { n: scope.length, list: `${boards.map((board) => `「${board.name}」`).join(", ")}${more}` }),
      count: scope.length,
      boards,
    };
  },
});
