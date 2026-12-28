import { CSSProperties } from "react";
import { svgData } from "./svg.data";
import { chatSvgData } from "./svg.chat";
import { deckSvgData } from "./svg.deck";
import { driveSvgData } from "./svg.drive";
import { sheetSvgData } from "./svg.sheet";
import { siteSvgData } from "./svg.site";
import { tableSvgData } from "./svg.table";

const iconData = { ...svgData, ...chatSvgData, ...deckSvgData, ...driveSvgData, ...sheetSvgData, ...siteSvgData, ...tableSvgData };

type Props = {
  type: any;
  width?: string;
  height?: string;

  style?: CSSProperties;
};

const Svg = ({ type, width, height, style }: Props) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={width ?? "16px"}
      height={height ?? "16px"}
      viewBox="0 0 24 24"
      style={Object.assign(
        {
          minWidth: width ?? "16px",
          minHeight: height ?? "16px",
        },
        style
      )}
    >
      {iconData[type as keyof typeof iconData]}
    </svg>
  );
};

export default Svg;
