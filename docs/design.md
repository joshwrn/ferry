# Design Guide

You are tasked with creating beautiful but functional designs, always put thought into the layout and use the context of the rest of the app to make sure the design is consistent and cohesive.

For example, if we need to create new component, think about the context of where the component will be used and what it's actual purpose is. A dialog may not be a good fit if we are going to need to interact with other parts of the app while it's open. And toasts should be used sparingly as the notification should be placed in the context of where the user is. Keep the design beautiful and sensible.

## Nested corner radii

When one rounded element sits inside another — a picture in a card, a field
inside a panel — their corners must be **concentric** so the gap between them stays even all
the way round the curve. The rule:

> **inner radius = outer radius − gap** (equivalently, **outer = inner + padding**)

So a picture with an 8px radius, inset 10px from the edge of a card, needs the card at 18px
(`8 + 10`). Pick the numbers that make it true — usually adjust the outer radius or the inset,
whichever moves — and prefer the radius tokens (`--radius-*`, `rounded-lg/xl/…`). A pill inside
a pill (`rounded-full` both) satisfies it for free at any inset.

## Corner smoothing

Every corner in the app is a **continuous curve**, not a circular arc — the shape macOS draws,
and what Figma calls corner smoothing. It is set once, in `@layer base` (`index.css`), as
`-electron-corner-smoothing: system-ui` (60% on macOS, 0% elsewhere). The selector is
`*, ::before, ::after`, because the property does not inherit and `*` matches no pseudo-element —
a rounded `::before` or `::after` would keep the old arc beside the element it decorates. Don't
set it per component: the point of one value everywhere is that two corners at the same radius
read as the same shape.

It is an Electron rule, not a CSS standard — a browser ignores it, so it belongs to the renderer
and nowhere else. It changes shape only, so the concentric rule above is
unaffected. Three things were checked in a window rather than assumed to follow the curve: the
fill, the border, and the clip of an `overflow-hidden` child. Electron's documentation adds the
outline and the shadow, which is what "Edges" below draws with. `rounded-full` is the one
exception, and `index.css` turns the smoothing off for it: on a wide pill the curve pinches the ends.

The **window's own** corners are not this. macOS draws the frame of a standard window and picks its
radius.

## Buttons and fields

- **The main button is the blue of macOS** (`--primary`), the same in light and dark. It is a little darker
  than Apple's, so that white text holds 4.5:1 on it. The same blue marks what is on: a switch, a checkbox.
  The toolbar, a page, a panel and a dialog each have one blue button at most.
- **A button is a pill** (`rounded-full`), and so is the search field. The fields of a form keep
  `rounded-lg`, because a pill does not suit a field with several lines.
- **The blue button is glass**, as on macOS: `shadow-glass` is a hairline of faint white light in its rim, at the top
  and the bottom, which fades out at the ends. You should only just see it. The blue inside is flat, because the
  text needs it. The line goes while the button has the focus.
- **The buttons of the toolbar are grey**, as its "Up to date" is, so that the books come first. One turns to the
  colour of text under the pointer, and while it is on.
- **The rest is flat.** Any other button has a fill, and the plain one a border on light. A field has a border, and on dark a fill too. Neither has a shadow.
- **A long text is text until the user clicks in it** (`description-field.tsx`). Then the box of a field opens
  around it, and no letter moves. It is cut after six lines, with "Read more" below it.

## The details of a book

- **The cover, the title and the author come first, centred**, with the commands below them. The rest starts at the
  left: how far the book is read, the description, and the small details.
- **The commands are one bar**, as icons with a word each. All are equally wide. When the longest word does not fit,
  all the words go, and each icon has a tooltip.
- **How far the book is read is an arc** with the percentage in it, or a tick when it is finished. A book on hold or
  abandoned has only the words.
- **The panel does not say how the book is on the Kindle.** The mark on the cover in the grid does, when a Sync would
  send the book or only the Kindle has it.
- **The cover lights the top of the panel** (`cover-glow` in `index.css`): blurred, faint, and gone before the small
  details. It reaches behind the toolbar, and leaves as the panel scrolls. Its contrast is lowered and the grey text
  over it is stronger, so that the text holds 4.5:1 over a white and a black cover. Measure both again after a change.
- **Everything there is text until the user clicks in it** (`quiet-field.ts`), as the description is. Under the pointer
  it gets a faint fill, which says that it can be changed.
- **A small detail is one row**: its name in grey at the left, its value beside it. A name that the value makes plain,
  as of the title, is only there for a screen reader.

## Scrolling

- **A scrollbar is a thin grey bar, and never has a track.** `scrollbar-color` on `html` does that for everything
  that scrolls. Chromium would otherwise draw a wide, light track under the pointer, also in dark.
- **Nothing that scrolls is inside something else that scrolls the same way.** The inner one would take the
  wheel. So the description grows with its text, and only the panel scrolls.

## The table of books

- **The title of a column sorts by it**, and a second click turns the order around. Only the column that the books
  are sorted by has an arrow. Series has no order of its own: Author keeps each series together.
- **The covers and the table have one order**, which the toolbar names.
- **When it is narrow, the series and the date give way, and then the author.**

## Edges

A surface is closed by **light, not a drawn line**. `shadow-edge` (defined as `--shadow-edge`
in `index.css`) is the one edge treatment. Reach for it wherever an element would otherwise carry
`border border-border` on a filled background: cards, rows, the cover of a book. Buttons and fields
do not use it.

**It flips per theme** (`--edge` in `:root` and `.dark`), because the same trick does not work in
both. On dark the edge is drawn *into* the surface with light: a white rim and a white inset ring. On
light a white edge over a near-white surface is nothing at all, so light gets a soft drop shadow below
the element, plus a faint white top highlight.

- **The highlight needs a fill.** It is white at a low alpha, so it does its work over `bg-muted/30` and
  friends. On a surface with no fill, add a fill rather than putting the border back.
- **A card-sized surface may still want a ring with it.** Pair it with `ring-1 ring-foreground/5`.
- **It takes up no room.** A border was 1px of layout on each side; a shadow is none.

The rule is about *closing a surface*, so a **divider** inside one is still a drawn line:
`divide-border/60` between the rows of a card, and `border-border/60` above the status bar. An
**absence**, such as the dashed circle of a book that is not on the Kindle, has no surface to light.

A button keeps a `border border-transparent` where focus paints it (`focus-visible:border-ring`): the
border is a reserved lane, invisible until focus, so nothing shifts when it arrives.

## Settings

Every section is built from `components/settings/settings-section.tsx`, so that they read as one:

- Settings is a column of `SettingsSection`s with `gap-10` between them. Space and the heading divide
  the sections. There is no line between two of them.
- What a section holds sits on a card. `SettingsCard` holds rows, with a divider between them, and
  `SETTINGS_SURFACE` is the same surface for a card with one thing in it.
- The main choice of a section, such as the theme, is a row of `SETTINGS_TILE`s and not a select, so
  the reader sees every choice.

## The transparent window

The whole window is the macOS sidebar vibrancy, and the page is a tint over it, in light and dark.
It is on by default. Settings → Appearance → Transparent window turns it off, and then the page is
opaque. `[data-transparent]` in `index.css` gives `--page-surface` an alpha.

- **The window is one plane.** `drop-zone.tsx` paints `--page-surface` once, behind the toolbar, the page and
  the status bar. No surface inside it fills with `bg-page-surface` again: on a translucent
  page a second coat doubles the tint and draws a darker box.
- **A fade over scrolled content is a mask, not a gradient of the page fill.** `fade-top` is the one at the top. A gradient from a
  translucent fill draws a darker band and still shows the content through it.
- **No `backdrop-blur` over the page.** Chromium draws the blurred backdrop over the sharp one, so over a
  translucent page the sharp text shows through its own blur, like a glow. The scrim of a dialog only
  dims. A blur over something opaque, such as the cover of a book, is fine.
- **Muted text holds 4.5:1 over any desktop.** The light transparent window has a darker
  `--muted-foreground` for that. Change the tint or the text, and measure both themes again over a light
  and a dark wallpaper. The text colour gives way before the transparency does.

## Floating surfaces

The Edges rule above is about a surface sitting *on* the page. A surface that floats *in front
of* it — popover, dropdown, context menu, select, dialog, tooltip — is a different problem, and
takes a different recipe:

> `bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10`

Not `shadow-edge`, which is an inset treatment for closing an in-page shape and says nothing
about depth; and `ring-foreground/10` rather than the card's `/5`, because a surface off the
page has to hold its own outline against whatever is behind it. `popover`, `dropdown-menu`,
`context-menu`, `select`, `tooltip` and `toast` are on it exactly. `dialog` takes the fill and the ring
but no shadow, because its backdrop already separates it from the page. The surface itself never
takes `shadow-edge`. A card inside a dialog does, because it sits on the dialog.

**Nothing here is inverted.** A dark-on-light-theme tooltip is the one element in the app that
contradicts the theme the user picked, and it is not special enough to earn that. The fill is
`--popover` on both themes, the same as its neighbours.

## `--border` and `--input`

Two tokens, and the difference between them is what the line is *for*. `--border` divides two
surfaces; `--input` only marks where to type, on the same plane as the text around it, so it is
the fainter of the two in both themes. It is the edge of every field and of the select trigger. Anything that is a filled shape the eye has to *find* — the checkbox's 16px box, the switch's off track — takes
`--border` instead, because at that size the element is all edge and a field's faint line
disappears. `--input` is also the fill behind a disabled field (`bg-input/50`), which follows it
lighter.

`textarea.tsx` answers focus with `focus-visible:border-foreground/20` and no ring, where `input.tsx`
and the select trigger use `border-ring` and `ring-ring/50`. The argument is in the component. Do not
add a third answer.

## Focus

The focus ring shows where the keyboard is. It appears for the keyboard and not for a click
(`focus-visible`), and it is always ours, never the ring of the browser.

- **The ring is 3px of `--ring` at 50%.** `index.css` draws it as an outline on everything that takes
  the focus. A new link, row or button needs no focus class.
- A control with a border paints the border as well: `outline-none focus-visible:border-ring
  focus-visible:ring-3 focus-visible:ring-ring/50`, as `Button` does. A small or crowded control
  draws a 2px ring in its place.
- Use `outline-none` alone only where something else shows the focus: the caret of a `Textarea` (see
  `--border` and `--input` above), or the highlighted item of a menu. A layer that takes the focus only
  to hold the keyboard, such as a dialog, shows none.

## Mouse down

A button does not change while the mouse is held down on it: no shrink, no shift, no deeper color. It
keeps its hover look until the click acts. So write no `active:` class and no `:active` rule for one.
The grabbing cursor of a surface that is being dragged is not such an effect, and stays.

## Typography

- **Avoid all-caps text** (`uppercase`). It reads as aggressive and shouty, and it hurts
  legibility. Use normal casing and lean on size, weight, and color to set hierarchy
  instead.

## Text selection

- **The chrome is an app, not a document.** `user-select: none` is set on `body` in `index.css`, so
  buttons, labels and rows don't drag-select like prose.
- **Copyable content opts back in** with the `select-text` utility: an ISBN, a path, an error. Form
  fields stay selectable automatically.
- **Selected text is `--highlight`**, and it is opaque. Nothing else gets that colour.
- **A selected book is a ring**, not a fill: `ring-2 ring-foreground/70` around its cover, with a gap. A
  cover can have any colour, and a tint over it would change the picture. In the list the whole row is
  selected, so there it is a fill.
