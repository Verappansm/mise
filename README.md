# Mise

A studio for directors and screenwriters: story → script → board → shots → look → treatment → review, all linked by scene and line IDs.

## Run

    pnpm install
    pnpm dev            # http://localhost:5173
    pnpm test           # page engine, Fountain/FDX, frame-change tracking
    pnpm typecheck
    pnpm build && pnpm preview
    node scripts/smoke.mjs http://localhost:5173   # headless walk-through (uses installed Edge)

## Notes

- Local-first: projects live in IndexedDB and sync between tabs over BroadcastChannel.
  There is no server yet, so share and review links only work on this computer.
- Not built yet (need a backend): real-time multi-user sync, signed review links and
  view analytics, server-side video export (the animatic plays in the browser).
- `/system` shows the design system; `/r/<project-id>` is the client review view.
