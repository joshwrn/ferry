---
name: review-round
description: Hunt the current branch's PR for bugs and post them as line comments, hand the threads to a subagent that fixes, commits, replies and resolves each one, then verify and report.
disable-model-invocation: true
---

# Review round

One round of bug-hunting on the current branch's PR. You leave the **threads**, a subagent
closes them, you check the work. A thread is closed only when it carries all four: a fix, a
commit, a reply, and `isResolved: true`. Three out of four is an open thread.

Bugs only. Style, naming, structure and standards belong to `/pr`, which already runs a code
review — a thread here names something that behaves wrongly.

Every word this skill writes follows `docs/comments.md`: the review comments, every reply on the
thread, and any code comment the fix leaves behind.

Every comment this skill puts on GitHub — each review comment, the review body, each reply —
ends with its own last line, so a reader knows who wrote it:

```
- sent by claude
```

[gh.md](gh.md) holds every `gh` call this skill needs — read it before the first one.

## 1. Pin the PR

`gh pr view --json number,url,baseRefName,headRefOid`. If the branch has no PR, stop and say so
— this skill reviews a PR, it does not open one. Use `/pr` for that.

The working tree must be clean and the branch pushed. The review anchors on the head SHA, and
uncommitted work makes the fixer's commits ambiguous. Commit or stash first.

**Done when** you hold the PR number, base ref, and head SHA, and `git status` is clean.

## 2. Hunt

Read `gh pr diff`, then read each changed file whole — a bug lives in what the hunk does to the
code around it, which the hunk alone does not show. Where the diff touches a caller, read the
callee too.

What a bug looks like here: wrong output for some input, a case the code never handles (empty,
zero, absent, duplicate, concurrent), state that survives when it should be cleared, an error
path that swallows or strands something, a resource nothing frees, a promise nothing awaits, an
invariant from `docs/invariants.md` broken.

The gate is a **repro**: concrete input or state, and the wrong behaviour that follows. A finding
you cannot write a repro for is a suspicion — carry it in the review body as a question, not as
a thread. Threads cost the fixer a commit each, so each one must be worth a commit.

Anchor every thread to a line in the diff — path, line, side — quoting the line you mean. Anchor
only what you can point at: a guessed line puts the comment on unrelated code, and the fixer will
act on it.

Post the set as one review (gh.md). Each comment gives the repro and what would fix it, in a
sentence or two.

**Done when** every changed file has been read whole and `gh` returns a review id — or, if the
hunt found nothing with a repro, when you say so plainly and stop, leaving no PR comment.

## 3. Hand the round to a subagent

Spawn one `general-purpose` agent with `run_in_background: false`. It owns the whole address
pass; you own the verdict. Give it exactly this brief, filled in:

> Address every open review thread on PR #`<n>` of `<repo>`.
>
> Read `<abs path>/.claude/skills/review-round/gh.md` for the `gh` calls, and the repo's
> `CLAUDE.md` for how this codebase is written.
>
> Write each reply you post, and each code comment you leave behind, to `docs/comments.md`.
> Read it before the first one you write. Commit messages keep the repo's own convention
> instead.
>
> End every reply you post to GitHub with `- sent by claude`, on its own last line.
>
> List the unresolved threads. For each one, in order:
>
> 1. Read the thread and the code it points at.
> 2. Write a test that fails on the repro the comment gives, then make it pass. Every thread
>    here is a bug, and a bug fix carries a regression test.
> 3. Fix what the comment names and nothing else — a repair you spot nearby belongs in a later
>    round.
> 4. Commit that thread alone, test and fix together. Plain conventional message: short
>    imperative subject, body only when the *why* is not obvious from the diff.
>
> When every thread has been through that loop, run the repo's checks and push once — a reply
> cites a SHA, and a SHA must be on the remote to be worth citing.
>
> Then reply to each thread and resolve it. The reply says what changed and cites the commit
> SHA. Resolve a thread only when a commit of yours addresses it.
>
> A thread you think is wrong is a thread you answer, not one you fix: reply with the reasoning
> and leave it open for a human. Same for a thread that needs a decision you cannot make.
>
> Return a table: thread id, one-line summary, commit SHA (or `none`), resolved yes/no, and for
> each unresolved thread the reason it stayed open.

**Done when** the agent returns and its table has a row per thread it was given.

## 4. Verify

Check the work against GitHub, not against the agent's report. Re-list the threads (gh.md) and,
for each one:

- It is resolved, and its reply cites a SHA that exists on the remote, whose diff addresses the
  repro and carries a test that would have failed before it; **or**
- it is open, and it carries a reply explaining why.

A thread resolved with no commit, a SHA that does not exist, or a diff that touches something
the comment never mentioned is a finding — reopen the thread (gh.md) and say so in the report.

Every reply also ends with `- sent by claude`. One that does not, you edit
(`gh api --method PATCH repos/OWNER/REPO/pulls/comments/<databaseId> -f body='…'`).

Then read the comments the commits added. Any that miss `docs/comments.md` you rewrite
yourself and commit, rather than reopening a thread over prose.

**Done when** every thread the subagent was given — yours from step 2, and any a human left on
the PR before it — falls in one of those two states, with none unexamined.

## 5. Report

To the user, in the terminal:

- **Closed** — one line per resolved thread: what it asked, what the commit did.
- **Open** — one line per thread left open, with the reason, and what you would like the user
  to decide.
- **Suspect** — anything step 4 reopened, and why.
- The push status, and whether the repo's checks passed.
