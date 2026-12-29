import { useCallback, useEffect, useRef, useState } from 'react';
import { CategoryPicker } from './components/CategoryPicker';
import { Footer, Header } from './components/Chrome';
import { HomeMap } from './components/HomeMap';
import { ResultView } from './components/ResultView';
import { BY_KEY, SITE } from './lib/catalog';
import { T } from './lib/copy';
import { Q_MAX, Q_MIN, validateQ, type DiagnoseResponse } from './lib/diagnose';
import { normalize } from './lib/name';

function readUrl(): { q: string; cat: string } {
  const params = new URLSearchParams(window.location.search);
  const q = (params.get('q') ?? '').trim();
  const c = params.get('cat') ?? '';
  return { q, cat: c && BY_KEY.has(c) ? c : '' };
}

export default function App() {
  const [qInput, setQInput] = useState('');
  const [cat, setCat] = useState('');
  const [result, setResult] = useState<DiagnoseResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [formMsg, setFormMsg] = useState<string | null>(null);
  const [reqError, setReqError] = useState<string | null>(null);
  const reqId = useRef(0);
  const didInit = useRef(false);

  const runDiagnose = useCallback(async (q: string, catKey: string) => {
    const id = ++reqId.current;
    setLoading(true);
    setReqError(null);
    try {
      const url = `/api/diagnose?q=${encodeURIComponent(q)}${catKey ? `&cat=${encodeURIComponent(catKey)}` : ''}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      const body = (await res.json().catch(() => null)) as (DiagnoseResponse & { message?: string; error?: string }) | null;
      if (id !== reqId.current) return;
      if (res.ok && body && body.q) {
        setResult(body);
        setFormMsg(null);
      } else if (res.status === 400 && body?.message) {
        setResult(null);
        setFormMsg(body.message);
      } else {
        setResult(null);
        setReqError('진단 요청이 실패했습니다. 잠시 뒤 다시 시도해 주세요.');
      }
    } catch {
      if (id === reqId.current) {
        setResult(null);
        setReqError('네트워크에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
      }
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  const applyUrl = useCallback(() => {
    const { q, cat: c } = readUrl();
    setQInput(q);
    setCat(c);
    setReqError(null);
    if (!q) {
      reqId.current++;
      setResult(null);
      setLoading(false);
      setFormMsg(null);
      return;
    }
    const v = validateQ(q);
    if (!v.ok) {
      setFormMsg(v.message ?? null);
      setResult(null);
      return;
    }
    void runDiagnose(v.q, c);
  }, [runDiagnose]);

  useEffect(() => {
    if (!didInit.current) {
      didInit.current = true;
      applyUrl();
    }
    const onPop = () => applyUrl();
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [applyUrl]);

  useEffect(() => {
    document.title = result ? `${result.q} — ${T.BRAND}` : T.HOME_TITLE;
    const link = document.querySelector('link[rel="canonical"]');
    if (link) {
      link.setAttribute('href', result ? `${SITE}/?q=${encodeURIComponent(result.q)}${result.cat ? `&cat=${encodeURIComponent(result.cat)}` : ''}` : `${SITE}/`);
    }
  }, [result]);

  const onNav = useCallback(
    (href: string) => {
      window.history.pushState({}, '', href);
      applyUrl();
      window.scrollTo({ top: 0 });
    },
    [applyUrl],
  );

  const norm = normalize(qInput);
  const len = Array.from(norm).length;
  const tooShort = len > 0 && len < Q_MIN;
  const tooLong = len > Q_MAX;
  const invalid = len === 0 || tooShort || tooLong;
  const hintMsg = formMsg ?? (tooShort ? '이름은 2글자 이상 넣어 주세요.' : tooLong ? '이름은 30글자까지 넣을 수 있습니다.' : null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = validateQ(qInput);
    if (!v.ok) {
      setFormMsg(v.message ?? '이름을 확인해 주세요.');
      return;
    }
    setFormMsg(null);
    const c = cat && BY_KEY.has(cat) ? cat : '';
    const href = `/?q=${encodeURIComponent(v.q)}${c ? `&cat=${encodeURIComponent(c)}` : ''}`;
    window.history.pushState({ q: v.q, cat: c }, '', href);
    void runDiagnose(v.q, c);
  };

  return (
    <div className="page">
      <Header />
      <main className="main">
        <section className="hero">
          <h1 className="hero-title">{T.H1}</h1>
          <p className="hero-lead">{T.LEAD}</p>
        </section>

        <form className="form" onSubmit={onSubmit} role="search" aria-label="이름 진단" noValidate>
          <div className="field">
            <label className="label" htmlFor="q">
              {T.NAME_LABEL}
            </label>
            <input
              id="q"
              className="name-input"
              name="q"
              type="text"
              placeholder={T.NAME_PLACEHOLDER}
              autoComplete="off"
              spellCheck={false}
              maxLength={60}
              value={qInput}
              aria-invalid={tooShort || tooLong}
              aria-describedby="q-hint"
              onChange={(e) => {
                setQInput(e.target.value);
                setFormMsg(null);
              }}
            />
            <p id="q-hint" className={`hint${hintMsg ? ' is-error' : ''}`} aria-live="polite">
              {hintMsg ?? T.NAME_HINT}
            </p>
          </div>

          <div className="field">
            <label className="label" htmlFor="cat">
              {T.CAT_LABEL}
            </label>
            <CategoryPicker value={cat} onChange={setCat} />
          </div>

          <button className="submit" type="submit" disabled={invalid || loading}>
            {loading ? '견줘 보는 중…' : T.SUBMIT}
          </button>
          <p className="measure">{T.MEASURE_LINE}</p>
        </form>

        {reqError && (
          <div className="banner" role="alert">
            {reqError}
          </div>
        )}

        {result && <ResultView r={result} loading={loading} onNav={onNav} onRetry={() => void runDiagnose(result.q, result.cat ?? '')} />}
        {!result && <HomeMap />}
      </main>
      <Footer />
    </div>
  );
}
