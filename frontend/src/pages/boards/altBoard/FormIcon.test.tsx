/** 활동 양식의 그림: 이름이 글자로 보이는 순간이 없어야 한다. */
import fs from "fs";
import path from "path";
import { render } from "@testing-library/react";
import FormIcon from "./FormIcon";
import { FORM_ICON_PATHS, type FormIconName } from "./formIcons";
import { ResponseActionRail } from "./ResponseActionBar";

const names = Object.keys(FORM_ICON_PATHS) as FormIconName[];

test.each(names)("%s: 글자 없이 그림으로만 그린다", (name) => {
  const { container } = render(<FormIcon name={name} size={18} />);
  const svg = container.querySelector("svg")!;
  expect(container.textContent).toBe("");
  expect(svg.querySelector("path")!.getAttribute("d")).toMatch(/^[Mm][-\d]/);
  expect(svg.getAttribute("width")).toBe("18");
  expect(svg.getAttribute("aria-hidden")).toBe("true");
});

test("답하기 화면의 단추에는 단추 이름만 글자로 있다", () => {
  const { container } = render(
    <ResponseActionRail actions={[{ key: "save", icon: "save", label: "임시 저장", shortLabel: "저장", onClick: () => {} }]} />
  );
  expect(container.textContent).toBe("저장");
  expect(container.querySelectorAll("button svg")).toHaveLength(1);
});

test("아이콘 글꼴을 다시 쓰지 않는다", () => {
  const root = path.resolve(__dirname, "../../..");
  const iconFont = new RegExp(["material-symbols-", "Material\\+Symbols", "Material\\+Icons"].join("|"));
  const using = (fs.readdirSync(root, { recursive: true }) as string[])
    .filter((file) => /\.(tsx?|s?css)$/.test(file) && !file.endsWith(path.basename(__filename)))
    .filter((file) => iconFont.test(fs.readFileSync(path.join(root, file), "utf8")));
  expect(using).toEqual([]);
});
