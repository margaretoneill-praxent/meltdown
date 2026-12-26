# React Code Review Checklist

This steering file is the React code review checklist for the Meltdown repository. It is always in context for every coding turn, and it is the checklist the pre-commit gate (husky + lint-staged) applies when reviewing React code changes before any commit may land (Requirement 16.4). Requirements 16.3 and 16.4 trace to it. The checklist governs every `.tsx`/`.jsx` change in the `ui` (Component Library) and `app` (Meltdown App) workspaces.

## Purpose

This checklist provides structured, comprehensive review for React code. It evaluates changes against React best practices, component architecture patterns, hook usage, accessibility standards, and production-readiness criteria. Reviews produce actionable findings categorized by severity (Critical, Warning, Suggestion) with concrete code examples for improvements.

## When to Apply

- Reviewing React components, hooks, and pages before committing or merging
- Validating component composition and reusability patterns
- Checking proper hook usage (`useState`, `useEffect`, `useMemo`, `useCallback`)
- Reviewing state management approaches (local, context, external stores)
- Assessing performance optimization (memoization, code splitting, lazy loading)
- Reviewing accessibility compliance (WCAG, semantic HTML, ARIA)
- Validating TypeScript typing for props, state, and events
- After implementing new React features or refactoring component architecture

## Review Procedure

1. **Identify scope.** Determine which React components and hooks are under review. Enumerate the `.tsx`/`.jsx` files in the change set and identify component definitions, hook usage, and context providers within them.

2. **Analyze component architecture.** Verify proper component composition — single responsibility, appropriate size, and reusability. Look for components that are too large (over roughly 200 lines), have too many props (more than about seven), or mix concerns.

3. **Review hook usage.** Validate dependency arrays in `useEffect`/`useMemo`/`useCallback`, verify cleanup functions in `useEffect`, and identify stale closures or missed re-render triggers caused by missing or incorrect dependencies.

4. **Evaluate state management.** Assess where state lives — check for proper colocation, unnecessary lifting, and appropriate use of Context versus module-level state. In this repository there is no server state: the Meltdown App is client-only, so data fetching patterns (`useEffect` + `useState` for remote data, TanStack Query/SWR) do not apply and must not be suggested; local state and localStorage persistence are the sanctioned patterns.

5. **Check accessibility.** Review semantic HTML usage, ARIA attributes, keyboard navigation, focus management, and screen reader compatibility. Verify that interactive elements are accessible and form inputs have proper labels. The spec requires WCAG 2.1 AA as the baseline.

6. **Assess performance.** Look for unnecessary re-renders, missing `React.memo` on expensive components, improper use of `useCallback`/`useMemo`, missing code splitting, and large bundle imports.

7. **Review TypeScript integration.** Check prop type definitions, event handler typing, generic component patterns, and proper use of utility types. Verify that `any` is not used where specific types are possible.

8. **Produce the review report.** Generate a structured report with severity-classified findings (Critical, Warning, Suggestion), positive observations, and prioritized recommendations with code examples, using the output format below.

## Examples

### Example 1: Hook dependency issues

```tsx
// ❌ Bad: Missing dependency causes stale closure
function UserProfile({ userId }: { userId: string }) {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    fetchUser(userId).then(setUser);
  }, []); // Missing userId in dependency array

  return <div>{user?.name}</div>;
}

// ✅ Good: Proper dependencies with cleanup
function UserProfile({ userId }: { userId: string }) {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchUser(userId).then((data) => {
      if (!cancelled) setUser(data);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return <div>{user?.name}</div>;
}
```

### Example 2: Component composition

```tsx
// ❌ Bad: Monolithic component mixing data fetching, filtering, and rendering
function Dashboard() {
  const [users, setUsers] = useState([]);
  const [filter, setFilter] = useState("");
  useEffect(() => {
    /* fetch + filter + sort all in one */
  }, [filter]);
  return <div>{/* 200+ lines of mixed concerns */}</div>;
}

// ✅ Good: Composed from focused components with custom hooks
function Dashboard() {
  return (
    <div>
      <UserFilters />
      <UserTable />
      <UserPagination />
    </div>
  );
}
```

### Example 3: Accessibility review

```tsx
// ❌ Bad: Inaccessible interactive elements
function Menu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div onClick={() => setOpen(!open)}>Menu</div>
      {open && (
        <div>
          {items.map((item) => (
            <div key={item.id} onClick={() => navigate(item.path)}>
              {item.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ✅ Good: Accessible with proper semantics and keyboard support
function Menu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  return (
    <nav aria-label="Main navigation">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="menu-list"
      >
        Menu
      </button>
      {open && (
        <ul id="menu-list" role="menu">
          {items.map((item) => (
            <li key={item.id} role="menuitem">
              <a href={item.path}>{item.label}</a>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
```

### Example 4: Performance optimization

```tsx
// ❌ Bad: Unstable callback recreated every render causes child re-renders
{
  filtered.map((product) => (
    <ProductCard
      key={product.id}
      product={product}
      onSelect={() => console.log(product.id)} // New function each render
    />
  ));
}

// ✅ Good: Stable callback + memoized child
const handleSelect = useCallback((id: string) => {
  console.log(id);
}, []);

const filtered = useMemo(
  () =>
    products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase())),
  [products, search],
);

{
  filtered.map((product) => (
    <ProductCard key={product.id} product={product} onSelect={handleSelect} />
  ));
}

const ProductCard = memo(function ProductCard({ product, onSelect }: Props) {
  return <div onClick={() => onSelect(product.id)}>{product.name}</div>;
});
```

### Example 5: TypeScript props review

```tsx
// ❌ Bad: Loose typing and missing prop definitions
function Card({ data, onClick, children, ...rest }: any) {
  return (
    <div onClick={onClick} {...rest}>
      <h2>{data.title}</h2>
      {children}
    </div>
  );
}

// ✅ Good: Strict typing with proper interfaces
interface CardProps extends React.ComponentPropsWithoutRef<"article"> {
  title: string;
  description?: string;
  variant?: "default" | "outlined" | "elevated";
  onAction?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  children: React.ReactNode;
}

function Card({
  title,
  description,
  variant = "default",
  onAction,
  children,
  className,
  ...rest
}: CardProps) {
  return (
    <article className={cn("card", `card--${variant}`, className)} {...rest}>
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {children}
      {onAction && <button onClick={onAction}>Action</button>}
    </article>
  );
}
```

## Review Output Format

Structure all code review findings as follows:

### 1. Summary

Brief overview with an overall quality score (1-10) and key observations.

### 2. Critical Issues (Must Fix)

Issues causing bugs, security vulnerabilities, or broken functionality.

### 3. Warnings (Should Fix)

Issues that violate best practices, cause performance problems, or reduce maintainability.

### 4. Suggestions (Consider Improving)

Improvements for code organization, accessibility, or developer experience.

### 5. Positive Observations

Well-implemented patterns and good practices to acknowledge.

### 6. Recommendations

Prioritized next steps with code examples for the most impactful improvements.

## Best Practices

- Keep components focused — single responsibility, under 200 lines
- Colocate state with the components that use it
- Use custom hooks to extract reusable logic from components
- Apply `React.memo` only when measured re-render cost justifies it
- Always include cleanup functions in `useEffect` when subscribing to external resources
- Write semantic HTML first, add ARIA only when native semantics are insufficient
- Use TypeScript strict mode and avoid `any` in component props
- Implement error boundaries for graceful failure handling
- Prefer composition over conditional rendering complexity

## Constraints and Warnings

- Respect the project's React version; check `.kiro/steering/packages-and-scripts.md` for the approved version before suggesting version-specific patterns
- Do not enforce a state management library; this repository uses local state and a localStorage persistence layer by design
- Memoization is not always beneficial — only suggest it when re-render impact is measurable
- Accessibility recommendations follow WCAG 2.1 AA as the baseline, per the spec's design-system requirements
- Focus on high-confidence issues — avoid false positives on subjective style choices
- Do not suggest rewriting working components without clear, measurable benefit
- Do not suggest adding npm packages or scripts outside the approved lists in `.kiro/steering/packages-and-scripts.md`
