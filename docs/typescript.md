## Code Style & Conventions

### Formatting
- Formatting is not a matter of taste here — [Biome](https://biomejs.dev/) owns it. Run
  `bun run format` to fix a file, `bun run format:check` to verify, or install the Biome editor
  extension and let it format on save.
- The config is `biome.json` at the repo root: line width 80, 2-space indent, double quotes, **no
  semicolons** (added only where the syntax needs one), trailing commas. Do not hand-fight it — if
  the shape it picks looks wrong, that is a reason to rewrite the code, not to reformat by hand.

### Linting
- Biome is also the linter (`bun run lint`).
- The rule set is a TypeScript standard — sorted Tailwind classes (`useTailwindSortedClasses`, on the `cn`
  helper), optional chaining, no non-null assertions, explicit class-member accessibility, and the
  rest listed in `biome.json`. `noNonNullAssertion`, `noParameterProperties`, and
  `useConsistentMemberAccessibility` are **error**.
- Markdown and CSS are left alone.

### Naming Conventions
- Use descriptive, self-documenting names for all variables and functions
- Avoid abbreviations unless they are widely recognized (e.g., `id`, `url`, `api`)
- Names should clearly communicate purpose and intent

### Boolean Variables
- Follow ESLint conventions for boolean naming:
  - Prefix with `is`, `has`, `should`, `can`, `will`, or `did`
  - Examples: `isActive`, `hasPermission`, `shouldValidate`, `canEdit`, `willUpdate`, `didComplete`
- Avoid negative boolean names (prefer `isEnabled` over `isDisabled`)

## TypeScript Best Practices

### Type Safety
- Enable strict mode in tsconfig.json
- Avoid using `any` - use `unknown` when type is truly unknown
- Define explicit return types for exported functions
- Use type inference for local variables when types are obvious

### Interfaces vs Types
- Use `type`, for object shapes too
- Use `interface` only to extend a declaration of a library (`declare module`, `declare global`)

### Generics
- Use descriptive generic names beyond single letters when it improves clarity
  - Good: `<TData>`, `<TResponse>`, `<TEntity>`
  - Acceptable: `<T>` only when context is obvious

### Control Flow & Conditionals
- Avoid complex or nested ternaries — they are hard to read and review
- A single, simple ternary for one value is fine; once a ternary nests another ternary or mixes multiple conditions, refactor it
- Prefer an `if`/`else if`/`else` block, or extract the logic into a well-named helper function that returns the value

## Code Organization

### Imports
- Use named imports over default imports when possible

## Examples

### Good Variable Naming
```typescript
// ✅ Good - Descriptive and clear
const userAuthentication = authenticate(credentials);
const filteredProducts = products.filter(product => product.isAvailable);
const maximumRetryAttempts = 3;

// ❌ Avoid - Unclear or abbreviated
const auth = authenticate(credentials);
const prods = products.filter(p => p.avail);
const maxRetry = 3;
```

### Boolean Variables
```typescript
// ✅ Good - Clear boolean conventions
const isUserAuthenticated = checkAuthentication();
const hasValidSubscription = validateSubscription();
const shouldDisplayNotification = checkNotificationSettings();
const canEditDocument = verifyPermissions();

// ❌ Avoid - Poor boolean naming
const authenticated = checkAuthentication();
const subscription = validateSubscription();
const notification = checkNotificationSettings();
const disabled = !verifyPermissions();
```

### Arrow Functions
```typescript
// ✅ Good - Arrow functions
const calculateTotal = (items: Item[]): number => {
  return items.reduce((sum, item) => sum + item.price, 0);
};

const handleUserClick = (event: MouseEvent): void => {
  event.preventDefault();
  processUserAction(event);
};

const UserProfile = ({ user }: { user: User }): ReactElement => (
  <div>{user.name}</div>
);

// ❌ Avoid - Traditional functions (unless this binding needed)
function calculateTotal(items: Item[]): number {
  return items.reduce((sum, item) => sum + item.price, 0);
}
```

The files in `components/ui` keep shadcn's `function` form.

### Control Flow & Conditionals
```typescript
// ✅ Good - Simple, single ternary
const label = isActive ? 'Active' : 'Inactive';

// ✅ Good - if/else for branching logic
function resolveStatus(order: Order): Status {
  if (order.isCancelled) return 'cancelled';
  if (order.isShipped) return 'shipped';
  if (order.isPaid) return 'processing';
  return 'pending';
}

// ✅ Good - extract into a named helper
const discount = calculateDiscount(user, cart);

// ❌ Avoid - Nested ternary
const status = order.isCancelled
  ? 'cancelled'
  : order.isShipped
    ? 'shipped'
    : order.isPaid
      ? 'processing'
      : 'pending';

// ❌ Avoid - Complex ternary mixing multiple conditions
const discount = user.isPremium && cart.total > 100 ? cart.total * 0.2 : user.isPremium ? cart.total * 0.1 : 0;
```

## Comments
- A comment says **why**, never **what**. The code already says what it does; a comment that
  restates it goes stale the first time the code changes.
- Names carry the *what*. Reach for a descriptive name before reaching for a comment.
- Write the comment when the reason is not in the code: a constraint, a decision and what it
  cost, an ordering that looks arbitrary but is load-bearing, an ADR the module answers to.
  A module doc comment saying what the module is *for* is worth having.
- Delete a comment the moment the thing it describes is gone. A comment left floating above
  unrelated code is worse than no comment at all.
- `docs/comments.md` is the full standard — which comments earn their place, and how to write
  the ones that do. The `fix-comments` skill applies it to a file.
