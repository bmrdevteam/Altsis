/** HTML 앱 블록을 실행하지 않는 보기: 코드만 보인다. */
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { srcDocFromCodeAttrs, type HtmlEmbedAttrs } from "./canvasModel";

const AppSourceView = ({ node }: NodeViewProps) => (
  <NodeViewWrapper contentEditable={false}>
    <pre>
      <code>{srcDocFromCodeAttrs(node.attrs as HtmlEmbedAttrs)}</code>
    </pre>
  </NodeViewWrapper>
);

export default AppSourceView;
