---
name: fix-comments
description: Use when adding or reviewing comments
---

# Fix comments

Rework the comments in a file that already exists, against the repo standard.

Read `docs/comments.md` first — it is the standard, and it holds the two steps
this pass follows: decide which sentences stay, then rewrite the survivors.

## The pass

**Change no code.** Not formatting, not identifiers, not ordering. Comments
only. Verify before you finish: strip the comments from the file before and
after, and the two must be identical.

**Check every claim against the code before you rewrite it.** A comment that
describes something the code no longer does must be deleted, not rewritten.
A pass that reads the comment and not the code preserves stale claims in
cleaner prose, which is worse than leaving them in the old prose. This is the
failure this skill exists to prevent — it is more important than any style
rule in the standard.

**Being true is not a reason to keep a sentence.** Checking a claim against the
code answers whether it may stay, never whether it should. Once a sentence
survives that check, ask the separate question: could a reader recover it from
the lines it sits above? If yes, delete it — a class list, a type, a default,
a branch, or a call read back in prose tells that reader nothing they did not
just read, and it rots the next time those lines change.

This is the failure mode a careful pass falls into, because a comment that
matches the code feels earned. Suspect any sentence you kept because it was
accurate rather than because you named what a reader would get wrong without
it. Suspect most of all the sentence that opens a paragraph whose *later*
sentences earn their place: a real constraint is often introduced by a
description of the code, and the introduction goes while the constraint
stays.

## Report

Return the full file, then:

- What you deleted and why, grouped by reason. Where you deleted part of a
  comment and kept the rest, say so.
- Every claim you found to be false, and what the code actually does.
- Every close call you resolved by deletion, with the edit and the breakage
  you could not name. These are the ones most likely to be wrong.
