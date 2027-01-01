## General Structure

### Components
- Components with their own state should be put into separate files.
- Large components that are conditionally rendered should always be put into separate files. Exception: tightly-coupled loader/preview subcomponents with no reuse candidates may remain co-located in the same file as their parent.

### Tables
- A table is TanStack Table V9 (`components/book-columns.tsx`), which ships its guides in
  `node_modules/@tanstack/react-table/skills`. It gives the rows and the state, and the component draws
  plain `<table>` elements.
- Register only the features that the table uses.
- Keep `features` and `columns` outside of the component, and give `data` the same array until it changes.
  Another array at every render makes the table work everything out again.

## Keyboard

### A new shortcut
- Add it to `SHORTCUTS` in `lib/shortcuts.ts`, and bind it with `useShortcut`. Never add a `keydown`
  listener to the window for a shortcut. A test fails if its key is taken.
- Show it on its button with `ShortcutTooltip`, or draw a key with `Kbd`. Never write `⌘` in the UI by
  hand.
- Enter, Escape and ⌘V are never app-wide shortcuts. They would cancel the click of a focused button and
  a paste into a field.

### Enter
- In a one-line field, Enter submits.
- In a field with many lines, Enter starts a new line and ⌘Enter saves. `Textarea` presses the
  submit button of its form, so a form needs no code for it.
- On a selected book, Enter opens its details.

### Escape
- Escape closes the topmost open thing, or drops the draft of a one-line field. It never saves.
- One press does one thing. Call `preventDefault()` when you use the key, and leave the key alone when
  `defaultPrevented` is already true.
### Focus
- Opening a panel moves the focus into it, and closing it moves the focus back. base-ui does this for a
  dialog, a menu and a popover.
- A click on a book is the exception. It opens the details and leaves the focus on the book, so that the arrow
  keys go on to the next one. Enter and ⌘I move the focus into the panel.
- A part that is out of sight but still mounted is `inert`, so Tab does not go there.

## Event handler function naming conventions
- Avoid generic function names for DOM event handlers. For example:
```ts
// ✅ Good - function name is specific
const updateUserData = () => {};

// ❌ Avoid - Poor function naming
const handleOnClick = () => {};

```
- If the function is small enough and not reusable, prefer to put callback functions directly into the element.
```ts
// ✅ Good - function is small enough to be put directly inside the callback
<button onClick={() => {setData(foo)}} />
```

## React Rules
- **Avoid `useEffect` unless absolutely necessary**
  - Prefer derived state over synchronizing with effects
  - Use event handlers for user interactions instead of effects
  - Consider if the logic belongs in an event handler, render function, or custom hook
  - Only use `useEffect` for true side effects (external system synchronization, subscriptions, etc.)
  - Ask yourself: "Can this be calculated during render?" before reaching for `useEffect`

- **Use `useQuery` for async state management**
  - Always use `useQuery` (React Query/TanStack Query) for fetching and caching async data
  - Never use `useState` + `useEffect` for data fetching - use `useQuery` instead
  - Benefits: automatic caching, refetching, error handling, loading states, and deduplication
  - Leverage query invalidation to keep data fresh after mutations
  - Use query keys strategically for cache management and automatic refetching
  - Never use onSuccess and onError, instead use try-catch blocks inside of the functions.

- **Use `useMutation` for every call that changes something**
  - Any function that is async or has pending state that is a mutation needs to use `useMutation`.
  - A mutation that fails shows its reason in a toast, from the `MutationCache` in `main.tsx`. Catch the
    error yourself only to show it in a better place.
  - Never use onSuccess and onError, instead use try-catch blocks inside of the functions. Work
    that has to happen after the call — writing the cache, clearing the field — goes in the same
    function, after the `await`.

- **Avoid complex or nested ternaries when conditionally rendering components**
  - Nested ternaries in JSX are hard to read and review — refactor them
  - For a simple "render or nothing" case, use the `&&` short-circuit
  - A single, simple ternary that picks between two elements is fine
  - For three or more branches, use early returns in the parent, or extract the choice into a small well-named component that decides what to render
  ```tsx
  // ✅ Good - simple short-circuit
  {isLoading && <Spinner />}

  // ✅ Good - single, simple ternary
  {isAuthenticated ? <Dashboard /> : <LoginPrompt />}

  // ✅ Good - extract the branching into a named component
  const OrderStatusBadge = ({ order }: { order: Order }) => {
    if (order.isCancelled) return <Badge variant="error">Cancelled</Badge>;
    if (order.isShipped) return <Badge variant="success">Shipped</Badge>;
    if (order.isPaid) return <Badge variant="info">Processing</Badge>;
    return <Badge>Pending</Badge>;
  };

  // ❌ Avoid - nested ternary in JSX
  {order.isCancelled ? (
    <Badge variant="error">Cancelled</Badge>
  ) : order.isShipped ? (
    <Badge variant="success">Shipped</Badge>
  ) : order.isPaid ? (
    <Badge variant="info">Processing</Badge>
  ) : (
    <Badge>Pending</Badge>
  )}
  ```

- **Use `react-hook-form` for all forms**
 - `react-hook-form`, `@hookform/resolvers` and `zod` are installed, and every `<form>` in the app
   is on them. `@/components/ui/form` holds the field primitives — hand-written rather than
   `shadcn add form`, because that one targets Radix and this app is Base UI.
 - Use the `zodResolver` from `@hookform/resolvers/zod`
 - Put all validation logic into the zod schemas
 - **Put `noValidate` on the `<form>`.** The browser's own constraint validation (`type="email"`,
   `required`) otherwise refuses the submit before `handleSubmit` runs, and the schema's message
   never gets to say what is wrong. One validator, and it is the schema.
 - Default to disabling the submit button on `isSubmitting` alone, **not** on an empty field:
   pressing it is how you find out what the field wants, and a dead button explains nothing.
 - Put inputs inside of form controlled components. Use the below as an example.
  ```tsx
  <FormField
    control={form.control}
    name="title"
    render={({ field }) => (
      <FormItem>
        <FormLabel>Title</FormLabel>
        <FormControl>
          <Input {...field} />
        </FormControl>
      </FormItem>
    )}
  />
  ```
