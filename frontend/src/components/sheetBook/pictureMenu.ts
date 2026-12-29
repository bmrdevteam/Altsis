/** 고른 그림 옆에 뜨는 엔진의 메뉴에서, 파일에 적지 않는 일(자르기·뒤집기·옆 판)을 뺀다. 엔진에는 항목을 고르는 설정이 없어 메뉴를 감싼다. */
import { createElement } from "react";
import type { Univer } from "@univerjs/core";
import { ComponentManager } from "@univerjs/preset-sheets-core";
import { COMPONENT_IMAGE_POPUP_MENU, ImagePopupMenu, TImageMenu } from "@univerjs/preset-sheets-drawing";

const KEPT = ["sheet.command.remove-sheet-image", "sheet.operation.image-reset-size"];

const KeptMenu = ({ popup, ...props }: TImageMenu) =>
  createElement(ImagePopupMenu, {
    ...props,
    popup: { ...popup, extraProps: { ...popup.extraProps, menuItems: popup.extraProps?.menuItems?.filter(({ commandId }) => KEPT.includes(commandId)) } },
  });

export const trimPictureMenu = (univer: Univer) => {
  const components = univer.__getInjector().get(ComponentManager);
  components.delete(COMPONENT_IMAGE_POPUP_MENU);
  components.register(COMPONENT_IMAGE_POPUP_MENU, KeptMenu);
};
