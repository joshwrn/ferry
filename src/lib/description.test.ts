import { expect, it } from "vitest"

import { htmlOfDescription, textOfDescription } from "@/lib/description"

it.each([
  ["<p>One &amp; <b>two</b></p>\n<p>Three</p>", "One & two\n\nThree"],
  ["<div>A<br/>B</div><ul><li>C</li><li>D</li></ul>", "A\nB\n\n• C\n• D"],
  ["Tom &bull; Ann\nsecond line", "Tom • Ann\nsecond line"],
  ["<p>a</p><script>alert(1)</script><style>p{}</style>", "a"],
  ["5 < 6 & more", "5 < 6 & more"],
])("reads %s as plain text", (html, text) => {
  expect(textOfDescription(html)).toBe(text)
})

it.each(["One", "One\ntwo\n\nThree & <four>", "“Quotes” and &amp; as it is"])(
  "reads back what was typed: %s",
  (text) => {
    expect(textOfDescription(htmlOfDescription(text) ?? "")).toBe(text)
  },
)

it("is absent when nothing was typed", () => {
  expect(htmlOfDescription(" \n ")).toBeNull()
})
