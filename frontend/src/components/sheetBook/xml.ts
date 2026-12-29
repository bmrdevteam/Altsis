/**
 * xlsx 안의 XML을 읽는 작은 읽개. 이름 앞의 머리(x:row)는 떼고 읽는다.
 * 바깥 정의(DOCTYPE)는 받지 않는다. 엑셀 파일에는 쓰이지 않고, 작은 파일을 거대하게 부풀리는 데 쓰인다.
 */
export type TXmlNode = { name: string; attrs: Record<string, string>; children: TXmlNode[]; text: string };

const TOKEN =
  /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/[^>]*>|<([^\s/>!?]+)((?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
const ATTRIBUTE = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

const local = (name: string) => name.slice(name.indexOf(":") + 1);

const decode = (text: string) =>
  text.includes("&")
    ? text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, name: string) => {
        if (name[0] !== "#") return ENTITIES[name] ?? all;
        const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
        return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
      })
    : text;

export const parseXml = (source: string): TXmlNode => {
  if (/<!DOCTYPE/i.test(source)) throw new Error("XML_DOCTYPE");
  const root: TXmlNode = { name: "", attrs: {}, children: [], text: "" };
  const stack = [root];
  let last = 0;
  TOKEN.lastIndex = 0;
  for (let match = TOKEN.exec(source); match; match = TOKEN.exec(source)) {
    const top = stack[stack.length - 1];
    if (match.index > last) top.text += decode(source.slice(last, match.index));
    last = TOKEN.lastIndex;
    const [token, cdata, name, attrs, selfClosed] = match;
    if (cdata !== undefined) top.text += cdata;
    else if (token.startsWith("</")) {
      if (stack.length > 1) stack.pop();
    } else if (name) {
      const node: TXmlNode = { name: local(name), attrs: {}, children: [], text: "" };
      for (const [, key, double, single] of Array.from(attrs.matchAll(ATTRIBUTE))) node.attrs[local(key)] = decode(double ?? single);
      top.children.push(node);
      if (!selfClosed) stack.push(node);
    }
  }
  return root;
};

export const child = (node: TXmlNode | undefined, name: string): TXmlNode | undefined => node?.children.find((one) => one.name === name);

export const childrenOf = (node: TXmlNode | undefined, name: string): TXmlNode[] => node?.children.filter((one) => one.name === name) ?? [];

/** 켜짐·꺼짐 표시. `<b/>`처럼 값이 없으면 켜짐이다. */
export const isOn = (node: TXmlNode | undefined): boolean => !!node && !["0", "false", "none"].includes(node.attrs.val ?? "1");

/** XML에 넣을 글. XML이 허용하지 않는 제어 글자는 뺀다. */
export const xmlText = (value: string): string =>
  value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
