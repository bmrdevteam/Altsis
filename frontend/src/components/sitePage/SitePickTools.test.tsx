import { fireEvent, render, screen } from "@testing-library/react";
import SitePickTools from "./SitePickTools";
import SiteStylePanel from "./SiteStylePanel";
import type { TSitePick } from "./siteState";

const PICK: TSitePick = {
  sid: 3,
  tag: "h2",
  className: "",
  rect: { x: 0, y: 0, width: 100, height: 20 },
  inlineEditable: true,
  count: 1,
  photo: false,
  link: "",
  free: false,
  crop: "",
  computed: {
    color: "#111111",
    fontSize: "28",
    fontWeight: "700",
    fontStyle: "normal",
    textAlign: "center",
    background: "",
    backgroundImage: "none",
    width: "100",
    height: "20",
    borderRadius: "0",
    padding: "0",
    opacity: "1",
    transform: "",
    marginLeft: "",
    marginRight: "",
    objectFit: "fill",
  },
};
const PHOTO: TSitePick = {
  ...PICK,
  tag: "img",
  photo: true,
  computed: { ...PICK.computed, image: { src: "", alt: "나무", naturalWidth: 100, naturalHeight: 20 } },
};

const fakeEngine = () => ({
  setStyle: jest.fn(),
  setBlock: jest.fn(),
  setAlt: jest.fn(),
  bold: jest.fn(),
  outer: jest.fn(),
  duplicate: jest.fn(),
});
const showBar = (pick: TSitePick | null) => {
  const engine = fakeEngine();
  render(
    <SitePickTools pick={pick} engine={() => engine as any} onLink={jest.fn()} onImage={jest.fn()} onCrop={jest.fn()} onFind={jest.fn()} panel={false} onPanel={jest.fn()} />,
  );
  return engine;
};

test("글을 고르면 글 도구에 지금 모양이 눌려 있다", () => {
  const engine = showBar(PICK);
  expect(screen.getByRole("button", { name: "굵게" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: "가운데 맞춤" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "크게" }));
  expect(engine.setStyle).toHaveBeenCalledWith({ "font-size": "30px" });
  fireEvent.change(screen.getByRole("combobox", { name: "글 모양" }), { target: { value: "h1" } });
  expect(engine.setBlock).toHaveBeenCalledWith("h1");
  expect(screen.queryByRole("button", { name: "사진 바꾸기" })).toBeNull();
});

test("사진을 고르면 글자 도구 대신 사진 바꾸기가 있다", () => {
  const engine = showBar(PHOTO);
  expect(screen.getByRole("button", { name: "사진 바꾸기" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "굵게" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "오른쪽 맞춤" }));
  expect(engine.setStyle).toHaveBeenCalledWith({ display: "block", "margin-left": "auto", "margin-right": "0" });
});

test("고른 것이 없으면 도구가 자리를 지키며 쉰다", () => {
  showBar(null);
  const find = screen.getByRole("button", { name: "찾기" });
  const others = screen.getAllByRole("button").filter((button) => button !== find);
  for (const button of others) expect(button).toBeDisabled();
  // 찾기는 고른 것과 상관없다
  expect(find).toBeEnabled();
});

test("여럿을 고르면 하나에만 되는 것은 쉰다", () => {
  showBar({ ...PICK, count: 3 });
  expect(screen.getByRole("button", { name: "위로" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "복제" })).toBeEnabled();
  expect(screen.queryByRole("combobox", { name: "글 모양" })).toBeNull();
});

test("모양 칸은 숫자를 바로 넣고, 사진은 비율을 지킨다", () => {
  const engine = fakeEngine();
  const { rerender } = render(<SiteStylePanel pick={PICK} engine={() => engine as any} onClose={jest.fn()} />);
  fireEvent.change(screen.getByLabelText("모서리"), { target: { value: "12" } });
  expect(engine.setStyle).toHaveBeenCalledWith({ "border-radius": "12px" });

  rerender(<SiteStylePanel pick={{ ...PHOTO, sid: 4 }} engine={() => engine as any} onClose={jest.fn()} />);
  fireEvent.change(screen.getByLabelText("너비"), { target: { value: "50" } });
  expect(engine.setStyle).toHaveBeenLastCalledWith({ width: "50px", height: "auto" });
  fireEvent.click(screen.getByRole("button", { name: "오른쪽 회전" }));
  expect(engine.setStyle).toHaveBeenLastCalledWith({ transform: "rotate(90deg)" });
  fireEvent.change(screen.getByLabelText("사진 설명"), { target: { value: "큰 나무" } });
  fireEvent.blur(screen.getByLabelText("사진 설명"));
  expect(engine.setAlt).toHaveBeenCalledWith("큰 나무");
});
