import { useMemo, useRef, useState } from 'react';
import { SNAPSHOT } from '../lib/catalog';
import { T } from '../lib/copy';

interface Opt {
  key: string;
  name: string;
  level: number;
}

const LV: Record<number, string> = { 1: '대분류', 2: '중분류', 3: '소분류' };

// 스냅샷 635개 업종을 이 브라우저 안에서만 찾는다 (API 0회)
const ALL: Opt[] = SNAPSHOT.categories.map((c) => ({ key: c.key, name: c.name_ko, level: c.level }));
const BY_KEY = new Map(ALL.map((o) => [o.key, o]));

function filterOptions(query: string): Opt[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return [...ALL].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, 'ko')).slice(0, 12);
  }
  const starts: Opt[] = [];
  const has: Opt[] = [];
  for (const o of ALL) {
    const n = o.name.toLowerCase();
    if (n.startsWith(q)) starts.push(o);
    else if (n.includes(q)) has.push(o);
  }
  const cmp = (a: Opt, b: Opt) => a.level - b.level || a.name.localeCompare(b.name, 'ko');
  return [...starts.sort(cmp), ...has.sort(cmp)].slice(0, 40);
}

export function CategoryPicker({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);

  const options = useMemo(() => filterOptions(query), [query]);
  const selected = value ? BY_KEY.get(value) : undefined;

  const pick = (key: string) => {
    onChange(key);
    setOpen(false);
    setQuery('');
    setActive(-1);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (options.length ? (i + 1) % options.length : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (options.length ? (i <= 0 ? options.length - 1 : i - 1) : -1));
    } else if (e.key === 'Enter') {
      if (open && active >= 0 && options[active]) {
        e.preventDefault();
        pick(options[active].key);
      }
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
        inputRef.current?.blur();
      }
    }
  };

  return (
    <div className="combo">
      <input
        ref={inputRef}
        id="cat"
        className="combo-input"
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls="cat-listbox"
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `cat-opt-${active}` : undefined}
        placeholder={selected ? selected.name : T.CAT_PLACEHOLDER}
        value={open ? query : selected ? selected.name : ''}
        autoComplete="off"
        spellCheck={false}
        onFocus={() => {
          setOpen(true);
          setQuery('');
          setActive(-1);
        }}
        onBlur={() => {
          setOpen(false);
          setActive(-1);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
      />
      <span className="combo-caret" aria-hidden="true" />
      {open && (
        <ul className="combo-list" id="cat-listbox" role="listbox" aria-label="업종">
          <li
            className="combo-opt is-clear"
            role="option"
            aria-selected={value === ''}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pick('')}
          >
            {T.CAT_ALL}
          </li>
          {options.map((o, i) => (
            <li
              key={o.key}
              id={`cat-opt-${i}`}
              className={`combo-opt${i === active ? ' is-active' : ''}`}
              role="option"
              aria-selected={o.key === value}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(o.key)}
            >
              <span>{o.name}</span>
              <span className="opt-lv">{LV[o.level] ?? ''}</span>
            </li>
          ))}
          {options.length === 0 && (
            <li className="combo-empty">그런 이름의 업종이 없습니다. 비워 두면 전체 635개 업종 기준으로 봅니다.</li>
          )}
        </ul>
      )}
    </div>
  );
}
