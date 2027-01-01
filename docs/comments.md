# Comments

Which comments earn their place, and how to write the ones that do. This is
the standard, whether a comment is being written for the first time or an
existing one is being reworked. The `fix-comments` skill applies it to a file
that already exists.

## Scope

This standard covers **code comments**, in every language the repo holds:
TypeScript, CSS and shell. Step 2 also covers pull request descriptions.

It does not cover:

- **The Markdown docs.** `CLAUDE.md`, `CONTEXT.md`, `README.md` and
  `docs/adr/` are deliberately narrative, and this file is too.

## Step 1 — Decide what stays

Apply this test to each sentence, not to each comment. A comment that passes
overall often contains one sentence that does not. Split such comments and
delete the failing part.

Keep a sentence only if deleting it would let a competent reader make a
mistake. Concretely, keep it if it records:

- A platform, framework, or browser behaviour that is not visible in the
  code (paint order, event ordering, layout floors, lifecycle quirks).
- A past bug and the constraint that prevents its return, especially with
  a measured value, a failing case, or a ticket/ADR reference.
- A non-obvious ordering or nesting requirement, where a plausible
  rearrangement would break something.
- A deliberate choice between two reasonable options, where the rejected
  option is the one a reader would otherwise pick.
- An inverted default — something the surrounding conventions would lead a
  reader to assume, that is not true here.

One carve-out, which the sentence test would otherwise delete: the opening
line of a module or component doc comment, saying what the thing is *for*.
A reader arriving at a file needs somewhere to start, and no identifier
carries that. It is one sentence, and everything after it faces the test
above like any other.

Delete a sentence if it:

- Restates what the code or an identifier already says. This covers a class
  list, a type, a default, a branch, or a call described back in prose, and it
  covers the accurate ones — a sentence a reader could recover from the lines
  below it is deleted for being recoverable, not for being wrong.
- Restates the sentence before it in different words.
- Explains file organisation, co-location, or naming.
- Is changelog, migration history, or a note about how things used to work.
  This includes history restated in the present tense.
- Duplicates a reason already given elsewhere in the file. Merge duplicates
  into one comment at the more relevant site.
- Justifies a choice that has no failure mode if reversed.
- Is a general statement about the framework that applies everywhere.
- Describes the behaviour of a different component, rather than this one.

### When the call is close

If you cannot decide whether a sentence passes, apply this test: name the
specific edit a reader would plausibly make, and the specific thing that
would break. If you cannot name both in one sentence each, delete it.

"A reader might move the SettingsDialog, and then..." — nothing follows.
Delete it.

"A reader might write the file in place, and a crash halfway would then leave
half a file." — both named. Keep it.

Bias to deletion on close calls. A deleted comment costs one reader one
lookup. A kept comment costs every reader attention, and it makes the
comments that record real constraints harder to pick out.

### State the consequence, not only the cause

This applies to ordering and nesting constraints — where a comment explains
why something sits above, below, before, or after something else. For these,
a cause without its consequence often reads as an argument for the opposite
arrangement, so state both.

Bad:  The theme is applied before `createRoot`, because it is stored.
Good: The theme is applied before `createRoot`. After it, the window would
      paint once in the wrong colours.

Do not apply this to comments that state a mechanism directly. A sentence
like "the floor of a flex item is the minimum width of its content" needs no
consequence clause, and adding one restates it.

### Merging duplicates

When you merge two comments, keep each reference attached to the thing it
governs. Do not pool ADR numbers, ticket IDs, or measured values at the end
of a merged comment — a reader following one reference must be able to tell
which case it covers. Name the subject inline instead.

If two comments cannot be merged without pooling their references, leave
them separate.

### What must survive

Preserve every ADR number, ticket ID, issue link, and measured value in the
comments you keep. These are the parts that cannot be recovered.

Where the same construct appears more than once in the file and each
occurrence has its own reason, keep a comment on each. Do not treat the
second occurrence as a duplicate of the first when the constraints differ.

## Step 2 — Write it so a newcomer can follow it

Write each surviving comment for a reader who knows the language and the
platform but not this codebase: not its history, its shorthand, or how the
pieces fit together. If that reader would have to go and look something up to
understand the comment, other than a domain term or a cited ADR, the comment is
not finished.

- Say what happens and why, in plain words. Name the thing that acts and what
  it acts on: "Settings opens when the user presses ⌘,", not "⌘, answers".
- Spell out insider shorthand. A domain term from `CONTEXT.md` (Shelf, text
  key, sidecar) is fine. A nickname for a code path, an unexplained
  abbreviation, or a reference to a past discussion is not.
- Keep sentences short, one idea each. Split a long sentence or an em-dash
  aside into two.
- Use the same word for the same thing every time. A synonym makes the reader
  wonder whether it names a different thing.
- Leave out metaphor and clever phrasing. A line that only makes sense once you
  already understand the code does not help the reader who does not.
- When the comment names an outcome the code avoids, keep it conditional: "the
  two would write the same file at the same time". Dropping the
  "would" turns the avoided bug into a statement of fact, so the comment ends up
  asserting the bug the code prevents.
- Add nothing the source comment did not say. A rewrite makes it clearer; it
  does not add claims. The one permitted addition is the consequence clause
  from Step 1.
- Keep identifiers, API names, CSS values, and file paths exactly as written in
  the code.

Target length: one to three sentences per comment. If a comment needs more,
it is probably explaining two things — check whether one of them fails the
Step 1 test.
