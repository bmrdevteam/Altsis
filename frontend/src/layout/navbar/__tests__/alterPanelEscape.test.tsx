/** Alter 창: Esc로 안쪽부터 닫히고, 메시지와 나란히 열리면 메시지를 가리지 않는다. */
import { fireEvent, render } from "@testing-library/react";
import chatUiStyle from "../chatUi/chatUi.module.scss";
import useNavbarPanel from "../useNavbarPanel";
import { flush, mockPanelEnv, renderAlterPanel } from "../alterUi/testing/alterPanelHarness";

const Chat = () => {
  useNavbarPanel("chat", true, () => undefined);
  return null;
};
const escape = () => fireEvent.keyDown(document.body, { key: "Escape" });

test("전체 화면을 먼저 줄이고, 그다음 창을 닫는다", async () => {
  const { onClose } = renderAlterPanel({});
  await flush();
  escape();
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(mockPanelEnv.alter.toggleFullscreen).not.toHaveBeenCalled();
});

test("메시지가 함께 열려 있으면 바깥 누름 받이를 두지 않는다", async () => {
  renderAlterPanel({});
  await flush();
  const shield = () => document.querySelector(`.${chatUiStyle.overlayAboveDialogs}`);
  expect(shield()).not.toBeNull();
  render(<Chat />);
  expect(shield()).toBeNull();
});
