import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './ui';

export interface Command { id: string; label: string; hint?: string; icon?: string; group: string; run: () => void }

/** Ctrl+K: every action in one place. */
export function CommandBar({ open, onClose, commands }: { open: boolean; onClose: () => void; commands: Command[] }) {
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) { setQ(''); setI(0); setTimeout(() => input.current?.focus(), 0); } }, [open]);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return commands.slice(0, 60);
    const words = t.split(/\s+/);
    return commands.filter((c) => words.every((w) => `${c.label} ${c.group} ${c.hint ?? ''}`.toLowerCase().includes(w))).slice(0, 60);
  }, [q, commands]);
  if (!open) return null;
  const run = (c?: Command) => { if (!c) return; onClose(); c.run(); };
  let lastGroup = '';
  return (
    <div className="scrim" onMouseDown={onClose}>
      <div className="dialog" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Command bar">
        <div className="row" style={{ padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
          <Icon name="search" />
          <input
            ref={input} value={q} placeholder="Search projects, scenes, lines and actions" aria-label="Command"
            onChange={(e) => { setQ(e.target.value); setI(0); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(list.length - 1, x + 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
              if (e.key === 'Enter') run(list[i]);
              if (e.key === 'Escape') onClose();
            }}
            style={{ border: 0, outline: 0, background: 'none', flex: 1, fontSize: 16 }}
          />
          <span className="kbd">Esc</span>
        </div>
        <div className="scroll" style={{ padding: 6 }}>
          {!list.length && <div className="muted" style={{ padding: 16 }}>Nothing matches “{q}”.</div>}
          {list.map((c, k) => {
            const head = c.group !== lastGroup ? c.group : null;
            lastGroup = c.group;
            return (
              <div key={c.id}>
                {head && <div className="label" style={{ padding: '10px 10px 4px' }}>{head}</div>}
                <button
                  className="row" onMouseEnter={() => setI(k)} onClick={() => run(c)}
                  style={{ width: '100%', border: 0, padding: '8px 10px', borderRadius: 2, cursor: 'pointer', textAlign: 'left', background: k === i ? 'var(--sunk)' : 'none', gap: 10 }}
                >
                  <Icon name={c.icon ?? 'chev-right'} size={16} style={{ color: 'var(--muted)' }} />
                  <span className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.label}</span>
                  {c.hint && <span className="muted" style={{ fontSize: 12.5 }}>{c.hint}</span>}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function useHotkey(key: string, fn: (e: KeyboardEvent) => void, deps: unknown[] = []) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const k = e.altKey && /^Digit\d$/.test(e.code) ? e.code.slice(5) : e.key.toLowerCase();
      const combo = `${e.ctrlKey || e.metaKey ? 'mod+' : ''}${e.altKey ? 'alt+' : ''}${e.shiftKey ? 'shift+' : ''}${k}`;
      if (combo === key) fn(e);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
