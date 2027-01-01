/** Elements that start on a line of their own. */
const BLOCK =
  /^(?:address|article|blockquote|dd|div|dl|dt|figure|h[1-6]|hr|ol|p|pre|section|table|tr|ul)$/i

const TAG = /<[a-z/!]/i

const textOf = (node: Node): string => {
  if (node.nodeType === Node.TEXT_NODE)
    return (node.nodeValue ?? "").replace(/\s+/g, " ")
  if (/^(?:script|style|template)$/i.test(node.nodeName)) return ""
  if (/^br$/i.test(node.nodeName)) return "\n"
  const inside = Array.from(node.childNodes, textOf).join("")
  if (/^li$/i.test(node.nodeName)) return `\n• ${inside.trim()}`
  return BLOCK.test(node.nodeName) ? `\n\n${inside}\n\n` : inside
}

/** The plain text of a description, with its paragraphs. The HTML is read in a document of its own that
 * runs and loads nothing, and only the text comes out of it. */
export const textOfDescription = (html: string): string => {
  const { body } = new DOMParser().parseFromString(html, "text/html")
  const text = TAG.test(html) ? textOf(body) : (body.textContent ?? "")
  return text
    .replace(/[^\S\n]*\n[^\S\n]*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

const escape = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

/** The HTML for a description that the user typed: an empty line starts a paragraph. */
export const htmlOfDescription = (text: string): string | null =>
  text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => `<p>${escape(paragraph).replaceAll("\n", "<br>")}</p>`)
    .join("\n") || null
