import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { DeckController, TDeckState } from "./deckBundle";
import DeckPages from "./DeckPages";
import type { TDeckEngine } from "./useDeck";

const engine = { DeckThumb: () => null } as unknown as TDeckEngine;
const Pages = () => {
  const [state, setState] = useState({ page: 0, slides: ["a", "b", "c", "d"].map((partPath) => ({ partPath })) });
  const deck = {
    goTo: (page: number) => setState((now) => ({ ...now, page })),
    removePage: (at: number) => setState(({ page, slides }) => ({ page: Math.min(page, slides.length - 2), slides: slides.filter((_, i) => i !== at) })),
  };
  return <DeckPages engine={engine} state={state as unknown as TDeckState} deck={deck as unknown as DeckController} />;
};
const press = (keys: string) => userEvent.keyboard(keys);
const thumb = (n: number) => screen.getByRole("button", { name: String(n) });
/** 고른 쪽이면서 초점도 있는가 */
const isAt = (n: number) => {
  expect(thumb(n)).toHaveAttribute("aria-current", "page");
  expect(thumb(n)).toHaveFocus();
};
const start = () => {
  render(<Pages />);
  act(() => thumb(1).focus());
};

test("방향키를 이어서 누르면 쪽이 계속 넘어가고 끝에서 멈춘다", async () => {
  start();
  await press("{ArrowDown}{ArrowDown}");
  isAt(3);
  await press("{ArrowDown}{ArrowDown}{ArrowUp}");
  isAt(3);
});

test("쪽을 지운 뒤에도 방향키가 이어진다", async () => {
  start();
  await press("{ArrowDown}{Delete}");
  isAt(2);
  await press("{ArrowDown}");
  isAt(3);
});

test("다른 곳에서 쪽이 바뀌면 초점을 가져오지 않는다", () => {
  render(<Pages />);
  fireEvent.click(thumb(2));
  expect(thumb(2)).toHaveAttribute("aria-current", "page");
  expect(thumb(2)).not.toHaveFocus();
});
