import { readdirSync, readFileSync } from "fs";
import { join, relative } from "path";
import { findSurfaceHovers } from "./hoverRules";

const SRC = join(__dirname, "..");

/** 누르는 자리가 아니어서, 옅은 회색 그대로 두는 곳. */
const ALLOWED = [
  // 채팅에서 마우스가 놓인 말풍선 묶음을 옅게 알린다
  {
    file: "pages/boards/altBoard/boardChat.module.scss",
    selector: ".message_group",
  },
  // 접은 왼쪽 메뉴에서 옆으로 펼쳐지는 판의 바탕
  {
    file: "layout/sidebar/sidebar.module.scss",
    selector: ".nav_link_container:hover .sub_links",
  },
];

const scssFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return scssFiles(path);
    return entry.name.endsWith(".scss") ? [path] : [];
  });

describe("hover layers", () => {
  test("finds a surface gray used as a hover fill, also in nested rules", () => {
    const scss = `
      .a { color: red; &:hover { background: var(--component-color); } }
      // .skip:hover { background: var(--component-color); }
      .b#{&}:hover, .c:focus { background-color: var(--row-hover-bg, #fff) }
    `;
    expect(findSurfaceHovers(scss).map((hit) => hit.declaration)).toEqual([
      "background: var(--component-color)",
      "background-color: var(--row-hover-bg, #fff)",
    ]);
  });

  test("accepts hover layers and resting surfaces", () => {
    const scss = `
      .a { background: var(--component-color); &:hover { background-image: var(--hover-layer); } }
      .b:hover { background: var(--status-error-bg); }
    `;
    expect(findSurfaceHovers(scss)).toEqual([]);
  });

  test("no screen paints its hover with a surface gray", () => {
    const hits = scssFiles(SRC).flatMap((path) =>
      findSurfaceHovers(readFileSync(path, "utf8")).map(
        (hit) => `${relative(SRC, path)} ${hit.selector} { ${hit.declaration} }`
      )
    );
    const isAllowed = (hit: string) =>
      ALLOWED.some(
        ({ file, selector }) =>
          hit.startsWith(`${file} `) && hit.includes(selector)
      );
    expect(hits.filter((hit) => !isAllowed(hit))).toEqual([]);
  });

  test("paper surfaces rebuild the layers from their own text color", () => {
    const paper = readFileSync(join(__dirname, "_paperSurface.scss"), "utf8");
    expect(paper.indexOf("hover-layers;")).toBeGreaterThan(
      paper.indexOf("--accent-1:")
    );
  });
});
