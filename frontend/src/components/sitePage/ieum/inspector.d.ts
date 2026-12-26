import type { FromInspector, Inspector } from "./inspectorProtocol";

export function mountInspector(window: Window, post: (message: FromInspector) => void): Inspector;
