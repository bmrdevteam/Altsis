/**
 * SCSS 글에서 「호버인데 바탕 회색으로 칠한 곳」을 찾는다. hoverLayers.test.ts가 쓴다.
 *
 * 놓인 바탕의 색(--component-color 등)을 호버에 쓰면 같은 회색 칸 위에서 차이가 0이 되어 사라진다.
 * 호버는 style/_hoverLayers.scss의 토큰으로 덮는다.
 */

/** 놓인 바탕을 칠하는 토큰. 호버의 바탕으로 쓰지 않는다. */
const SURFACE_TOKENS = [
  "background-hover-color",
  "background-color-2",
  "background-secondary",
  "background-tertiary",
  "component-color",
  "component-hover-color",
  "row-hover-bg",
  "hover-color",
  "accent-1-rgb",
];

const SURFACE_FILL = new RegExp(
  `^background(?:-color)?\\s*:\\s*(?:rgba\\()?var\\(--(?:${SURFACE_TOKENS.join(
    "|"
  )})(?![\\w-])`
);

export interface SurfaceHover {
  selector: string;
  declaration: string;
}

const stripComments = (scss: string) =>
  scss.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

/** 중괄호를 따라가며 선택자에 :hover가 든 규칙의 바탕 선언만 본다. `#{…}`는 글자로 센다. */
export const findSurfaceHovers = (scss: string): SurfaceHover[] => {
  const source = stripComments(scss);
  const found: SurfaceHover[] = [];
  const open: string[] = [];
  let buffer = "";
  let interpolation = 0;

  const endDeclaration = () => {
    const declaration = buffer.trim().replace(/\s+/g, " ");
    const selector = open.join(" ");
    if (selector.includes(":hover") && SURFACE_FILL.test(declaration))
      found.push({ selector, declaration });
    buffer = "";
  };

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === "#" && source[i + 1] === "{") {
      interpolation++;
      buffer += "#{";
      i++;
    } else if (interpolation > 0) {
      if (char === "}") interpolation--;
      buffer += char;
    } else if (char === "{") {
      open.push(buffer.trim().replace(/\s+/g, " "));
      buffer = "";
    } else if (char === "}") {
      endDeclaration();
      open.pop();
    } else if (char === ";") {
      endDeclaration();
    } else {
      buffer += char;
    }
  }
  return found;
};
