---
name: create-plan
description: Write an implementation plan, have subagents grill it and hunt it for bugs, and fix what they find before any code exists.
disable-model-invocation: true
---

# Create a plan

The deliverable is one file, `docs/temp/<topic>.md`, that a fresh session can build from without
asking anything.

You write the plan. Two subagents attack it in turn: the **griller** and the **hunter**.
Spawn each as a fresh `general-purpose` agent on `opus`, so that it does not share your assumptions.

## 1. Draft

Read the code that the request touches from end to end, with `CONTEXT.md`, `docs/invariants.md` and the
ADRs of that area. Then write the file:

- **Goal**: what is true for the user once this ships.
- **What exists**: the facts the plan rests on, each with its source: the file you read, the command you
  ran, or the page that says it.
- **Changes**: one section for each PR, in build order. Name the files, the behaviour, and the order
  where the order matters.
- **Tests**: each behaviour to prove, and the test file that proves it.
- **Decisions**: a table of what was chosen and why.
- **Left out**: what a reader would expect to find here, and why it is not.
- **When it ships**: the ADR to write, the docs to update, and the deletion of this file.

Two skills help here, each only when its case comes up:

- **The plan rests on how an outside API, library or OS behaves**: run `research`, and have it save outside
  the repo. Wait for its findings before you write the change that depends on them, then put each fact you
  use under "What exists".
- **A change adds a module or alters an interface**: run `codebase-design`, and say in Changes where the
  seam goes and what a caller must know.

**Done when** every fact under "What exists" carries its source, and every part of the request is either in
Changes or in Left out.

## 2. Grill

Spawn the griller with this brief:

> Grill the plan in `<path>`. Follow `.claude/skills/batch-grill-me/SKILL.md`, with me as the user. End
> your turn with one round of numbered questions, and I will answer them in a message. Look up every fact
> yourself, in the code and the ADRs. Edit nothing. When no question is left, reply "Frontier empty".

Decide every question yourself, and keep the user out of the loop. The griller's recommended answer is
one opinion: test it against the code, the ADRs and the user's own words before you take it or choose
another.

When only running code can settle how something behaves, run `prototype`, the logic branch. You drive it, not
the user, so a script that prints the state after each step replaces its terminal app. Write the code outside
the repo, or in a throwaway `git worktree` when it must import the app, so that this worktree stays on its
branch. The plan is where the result is captured: put the command and what it showed under "What exists", and
post nothing to an issue.

Put each answer in the plan before you send it: change the section it affects, and add a row to Decisions
when you turned down a real alternative. Then send the round's answers to the same agent with
`SendMessage`, and wait for the next round.

**Done when** the griller replies "Frontier empty" and every answer is in the plan.

## 3. Hunt

Spawn the hunter with this brief:

> Run the `find-bugs` skill on the plan in `<path>`. None of it is built, so there is no diff: the plan is
> the change. For each change it names, read the current code there whole, with its callers, and work out
> what breaks once the change is in. Check it against `docs/invariants.md` too. Include a bug that is
> already in that code when the plan builds on it. Report only bugs and security problems that have a
> **repro**: a concrete input or state, and the wrong behaviour that follows. Edit nothing.

Fix every bug in the plan: change the design so that the repro cannot happen, and add the repro to Tests.
Turn a finding down only with the line of code that disproves it.

A fix can bring its own bug, so send the hunter what you changed, and what you turned down and why, for
another pass over the whole plan.

**Done when** a pass returns no bug with a repro. When a part that you fixed twice breaks again, its design is
the problem: redesign that part. If it still breaks, stop and tell the user what keeps breaking.

## 4. Report

Read the plan once from the top, as the session that will build it, and repair what the edits left
contradicting. Then give the user:

- a link to the plan
- the decisions they are most likely to want changed, each with what you chose and why
- the bugs the hunt found, and how the plan now avoids each one
- the next step: `/implement` on the first PR of the plan, in a new session, with one session for each PR.
  The plan is not committed, so another worktree does not have it: offer to commit it

**Done when** no two sections of the plan disagree, and the report names every bug that the hunt found.
