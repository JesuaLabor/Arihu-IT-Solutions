/** Highlights visible TODO placeholders so they are not missed. */
export function Todo({ children }: { children: string }) {
  return children.startsWith('TODO') ? <span className="todo">{children}</span> : <>{children}</>
}
