---
name: pr
description: Review the branch for bugs, check the UI, and open a PR. Use when the user asks to open, create or raise a PR.
---

`BASE` below is the repo's default branch: `gh repo view --json defaultBranchRef --jq
.defaultBranchRef.name`. If there is no git repo or no GitHub remote, stop and tell the user.

Mark each step, so that step 7 can tell what it cost. The first command of a step starts with its marker,
such as `echo "pr-stage: 2 review"; git diff --stat origin/BASE...HEAD`: the number of the step, a space and
a short name. That command is the first tool call of its response. A response counts for the step whose
marker it writes, and a step without a marker counts for the one before it. Write the marker of step 1
once, because it starts a new count.

1. **Commit and sync.** If you are on `BASE`, make a branch first. Commit the current changes, then
   `git fetch origin BASE` and `git rebase origin/BASE`. Resolve conflicts, keeping what both sides
   meant to do. If you cannot tell which side is right, run `git rebase --abort` and ask the user.

2. **Review.** Start these subagents in one message, so they run at the same time. Each reads
   `git diff origin/BASE...HEAD`, in place of any diff command in its own skill, and reports
   without changing this checkout.
   - **Bugs:** run [find-bugs](../find-bugs/SKILL.md). Report bugs and security problems only. In
     this app, look hardest at what crosses `electron/preload.ts`, file paths that come from the
     page or from a book, and anything that would reach the network.
   - **Code:** run [clean-code](../clean-code/SKILL.md). Each finding names the file, the line and
     the change to make. Skip formatting.
   - **UI**, only if the branch changes what the user sees: run [break-ui](../break-ui/SKILL.md) on
     the changed screens. Work in a throwaway worktree at `HEAD` (`git worktree add --detach`, then
     `bun install`), so the demo toggle and fixtures never reach the branch. Look at each screen in
     the running app, at a narrow and a wide window, in light and dark. Say which findings you saw
     and which you only read in the code. Remove the worktree at the end.

3. **Fix.** Check each finding against the code, then fix the real ones. Leave out a finding that
   is wrong or is a design choice, and tell the user which and why. Look at each UI fix again in the
   app. Commit.

4. **Check.** Run `bun run format`, `bun run lint` and `bun run build` (which typechecks), and the
   tests if `package.json` has a `test` script. Update `README.md` if the branch made it wrong. Fix
   what fails and commit.

5. **Capture**, only if the user can see the change. Take a screenshot of the changed part of the
   app, or a short video for an animation or a flow. Save it in the scratchpad, not the repo, and
   look at it once to check that it shows the change.

6. **Open the PR.** Push with `git push --force-with-lease --force-if-includes -u origin HEAD`. If
   it is rejected, the remote has commits this branch does not: stop and tell the user. Write the
   body to a file in the scratchpad, without the token cost, which step 7 adds. Then:

   ```bash
   gh pr create --base BASE --title "TITLE" --body-file BODY.md
   ```

   If the branch already has a PR, update it with `gh pr edit` instead. Add the captures with
   `gh pr edit NUMBER --body-file BODY.md --attach './after.png#Alt text'`, which replaces
   `./after.png` in the body with the uploaded URL. This needs gh 2.99 or newer: if the flag is
   missing, give the user the file paths to add by hand.

7. **Add the token cost.** Run `node scripts/pr-tokens.mjs`, and put its table in the PR body as it is
   printed. First read its names of subagents, and change one that says anything private: others can read
   the PR. The script reads the newest session of the current folder that has a marker, and names it. If
   that is not this session, pass the transcript: `~/.claude/projects/FOLDER/SESSION.jsonl`. Keep the addresses of the uploaded captures: get the body with
   `gh pr view NUMBER --json body --jq .body`, and edit that.

8. **Report.** Give the PR link, what the review found and fixed, the cost up to step 7, and anything left open. If the
   repo has CI, run `gh pr checks NUMBER --watch` in the background and fix what this branch broke.
   Never merge.

## Running the app for a UI check

Build, then start it with a debug port and its own profile, so it does not touch the user's data:

```bash
bun run build && node_modules/.bin/electron . --remote-debugging-port=9333 --user-data-dir=SCRATCHPAD/profile
```

Run it in the background, drive it over CDP at `http://127.0.0.1:9333/json`, and stop it by the
process ID you started.

## PR body

```
## Summary
What this PR does, in one or two plain sentences.

## Why
The problem it solves.

## How
The approach, any choice a reviewer might question, and where to look hardest.

## What it looks like
Captures, with a line under each. Leave this section out if nothing visible changed.

## Testing
What was actually run or looked at, and what was not.

## Token cost
The table of step 7. The cost is what the work would be at API prices.
```
