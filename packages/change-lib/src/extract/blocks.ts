import type { Block, BlockKind } from "@diffwise/types";
import { load } from "cheerio";
import type { AnyNode, Element } from "domhandler";
import { shortHash } from "utils";
import { maskVolatileTokens, normalizeText } from "./text";

export interface ExtractOptions {
  maxBlocks?: number;
  maxBlockLength?: number;
  maxPathDepth?: number;
}

const SKIP_TAGS = new Set([
  "script", "style", "noscript", "svg", "iframe", "template", "head", "nav", "footer", "form", "button",
  "select", "option", "canvas", "video", "audio", "picture", "img", "input", "textarea", "dialog", "object", "embed",
]);

const BLOCK_TAGS: Record<string, BlockKind> = {
  h1: "heading", h2: "heading", h3: "heading", h4: "heading", h5: "heading", h6: "heading",
  p: "text", dt: "text", dd: "text", figcaption: "text", caption: "text", summary: "text",
  li: "list", tr: "table", pre: "code", blockquote: "quote",
};

const INLINE_TAGS = new Set([
  "a", "span", "strong", "em", "b", "i", "u", "small", "code", "sup", "sub", "abbr", "time", "mark", "label",
  "s", "del", "ins", "q", "cite", "br", "wbr", "data", "bdi", "bdo", "kbd", "var", "font",
]);

const NOISE_ATTRIBUTE = /(cookie|consent|gdpr|onetrust|newsletter-popup|advert|ad-slot|sponsored|intercom|chat-widget)/i;
const MAX_HEADING_PATH = 400;
const UNSTABLE_TOKEN = /(\d{2,}|^(css|sc|jsx|svelte|emotion|chakra|tw|astro|_)[-_]|__[a-z0-9]{5,}$)/i;

const isElement = (node: AnyNode): node is Element => node.type === "tag" || node.type === "script" || node.type === "style";

const isHidden = (element: Element): boolean => {
  const attributes = element.attribs ?? {};
  if ("hidden" in attributes || attributes["aria-hidden"] === "true") return true;
  const style = attributes.style?.replace(/\s+/g, "").toLowerCase() ?? "";
  return style.includes("display:none") || style.includes("visibility:hidden");
};

const shouldSkip = (element: Element): boolean => {
  if (SKIP_TAGS.has(element.name)) return true;
  if (isHidden(element)) return true;
  const signature = `${element.attribs?.id ?? ""} ${element.attribs?.class ?? ""} ${element.attribs?.role ?? ""}`;
  return NOISE_ATTRIBUTE.test(signature) || element.attribs?.role === "navigation";
};

const segmentFor = (element: Element): string => {
  const id = element.attribs?.id;
  const classes = (element.attribs?.class ?? "")
    .split(/\s+/)
    .filter((token) => token.length > 0 && token.length <= 40 && !UNSTABLE_TOKEN.test(token))
    .sort()
    .slice(0, 2);
  const idPart = id && !UNSTABLE_TOKEN.test(id) && id.length <= 40 ? `#${id}` : "";
  const classPart = classes.length ? `.${classes.join(".")}` : "";
  return `${element.name}${idPart}${classPart}`;
};

const textOf = (node: AnyNode): string => {
  if (node.type === "text") return (node as unknown as { data: string }).data;
  if (!isElement(node) || shouldSkip(node)) return "";
  if (node.name === "br") return " ";
  const inner = node.children.map(textOf).join(INLINE_TAGS.has(node.name) ? "" : " ");
  return INLINE_TAGS.has(node.name) ? inner : ` ${inner} `;
};

export const extractBlocks = (html: string, options: ExtractOptions = {}): Block[] => {
  const maxBlocks = options.maxBlocks ?? 4000;
  const maxBlockLength = options.maxBlockLength ?? 2000;
  const maxPathDepth = options.maxPathDepth ?? 6;
  const $ = load(html);
  const blocks: Block[] = [];
  const headingStack: Array<{ level: number; text: string }> = [];
  const headingPath = (): string | null =>
    headingStack.length ? headingStack.map((entry) => entry.text).join(" › ").slice(0, MAX_HEADING_PATH) : null;

  const emit = (kind: BlockKind, rawText: string, path: string[], level = 0): void => {
    if (blocks.length >= maxBlocks) return;
    const text = normalizeText(rawText).slice(0, maxBlockLength);
    if (text.length < 2) return;
    const key = path.slice(-maxPathDepth).join(">");
    if (kind === "heading" && level > 0) {
      while (headingStack.length && (headingStack[headingStack.length - 1] as { level: number }).level >= level) headingStack.pop();
    }
    blocks.push({ key, kind, heading: headingPath(), text, hash: shortHash(`${kind}|${maskVolatileTokens(text)}`) });
    if (kind === "heading" && level > 0) headingStack.push({ level, text: text.slice(0, 160) });
  };

  const walkChildren = (element: Element, path: string[]): void => {
    let buffer = "";
    for (const child of element.children) {
      if (child.type === "text") {
        buffer += (child as unknown as { data: string }).data;
        continue;
      }
      if (!isElement(child) || shouldSkip(child)) continue;
      if (INLINE_TAGS.has(child.name)) {
        buffer += textOf(child);
        continue;
      }
      emit("text", buffer, path);
      buffer = "";
      visit(child, path);
    }
    emit("text", buffer, path);
  };

  const visit = (element: Element, parentPath: string[]): void => {
    const path = [...parentPath, segmentFor(element)];
    const kind = BLOCK_TAGS[element.name];
    if (kind) {
      const level = kind === "heading" ? Number(element.name.slice(1)) : 0;
      emit(kind, textOf(element), path, level);
      return;
    }
    walkChildren(element, path);
  };

  const title = $("head > title").first().text();
  if (title) emit("heading", title, ["title"]);
  const body = $("body").get(0) ?? $.root().get(0);
  if (body && isElement(body)) walkChildren(body, ["body"]);
  else if (body) for (const child of (body as unknown as { children: AnyNode[] }).children) if (isElement(child) && !shouldSkip(child)) visit(child, []);
  return blocks;
};
