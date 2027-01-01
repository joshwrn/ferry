# The `gh` calls

Review threads are only half in the REST API: comments are posted and replied to over REST,
but listing threads and resolving them exists only in GraphQL. Both are below.

`OWNER/REPO` comes from `gh repo view --json nameWithOwner -q .nameWithOwner`.

## Post a review with line comments

Write the payload to a file first — a comment body with backticks or newlines does not survive
being typed on a command line.

```jsonc
// /tmp/review.json
{
  "commit_id": "<head SHA>",
  "body": "Findings that name no line in the diff go here.\n\n- sent by claude",
  "event": "COMMENT",
  "comments": [
    { "path": "server/src/x.ts", "line": 42, "side": "RIGHT", "body": "…\n\n- sent by claude" },
    { "path": "server/src/y.ts", "start_line": 10, "line": 14, "side": "RIGHT",
      "body": "…\n\n- sent by claude" }
  ]
}
```

```bash
gh api repos/OWNER/REPO/pulls/<n>/reviews --input /tmp/review.json
```

`line` is the line number **in the file after the change**, and `side: "RIGHT"` goes with it.
To comment on a deleted line, use `side: "LEFT"` and the line number before the change. The
line must be part of the diff — GitHub rejects the whole review if one comment misses, so a
422 means one bad anchor, not a broken payload.

## List the threads

```bash
gh api graphql -f owner=OWNER -f repo=REPO -F pr=<n> -f query='
  query($owner:String!,$repo:String!,$pr:Int!){
    repository(owner:$owner,name:$repo){
      pullRequest(number:$pr){
        reviewThreads(first:100){
          nodes{
            id isResolved isOutdated path line
            comments(first:20){nodes{databaseId body author{login}}}
          }
        }
      }
    }
  }'
```

`id` is the thread's node id — what `resolveReviewThread` takes. `comments.nodes[0].databaseId`
is the REST comment id — what a reply takes. They are different ids for the same thread.

## Reply to a thread

Replies attach to the thread's **first** comment, by its `databaseId`:

```bash
gh api repos/OWNER/REPO/pulls/<n>/comments/<databaseId>/replies -f body='...'
```

## Resolve, and reopen

```bash
gh api graphql -f id=<thread node id> -f query='
  mutation($id:ID!){ resolveReviewThread(input:{threadId:$id}){ thread{ isResolved } } }'
```

`unresolveReviewThread` takes the same input and reopens a thread.
