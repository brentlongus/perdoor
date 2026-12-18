import { useEffect, useRef, useState } from 'react';

// The home page's sample Ask conversation. It plays once when scrolled into view.
const Cite = ({ children }) => <span className="ad-cite">{children}</span>;
const TURNS = [
  { q: 'Do the OM’s rents match the rent roll?', a: <><p>Not quite. The OM shows an average in-place rent of $1,649 <Cite>OM · p. 12</Cite>. The rent roll averages $1,612 across 114 occupied units, about $37 lower <Cite>Rent Roll</Cite>.</p><ul><li>1-bed: $1,410 in the rent roll vs $1,450 in the OM</li><li>2-bed: $1,780 vs $1,820</li></ul></>, added: true },
  { q: 'Any one-time items in the T12?', a: <p>Yes. Repairs and maintenance jumped to $30,000 in July, about 5x a typical month <Cite>T12 · line 8</Cite>.</p> },
];

export default function AskDemo() {
  const ref = useRef(null);
  // step: 0 nothing, then for each turn: question, thinking, answer
  const still = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [step, setStep] = useState(still ? 99 : 0);
  const timers = useRef([]);
  const visible = useRef(false);
  // Plays the conversation, holds the finished chat for a few seconds, then starts over, for as long as
  // it's on screen. Scrolling away pauses it; coming back starts it again.
  const play = () => {
    timers.current.forEach(clearTimeout);
    setStep(0);
    timers.current = [[1, 300], [2, 900], [3, 2300], [4, 3600], [5, 4200], [6, 5500]].map(([n, t]) => setTimeout(() => setStep(n), t));
    timers.current.push(setTimeout(() => { if (visible.current && !document.hidden) play(); else timers.current = []; }, 11000));
  };
  useEffect(() => {
    if (still || !ref.current || typeof IntersectionObserver === 'undefined') { setStep(99); return undefined; }
    const io = new IntersectionObserver((es) => {
      const on = es.some((e) => e.isIntersecting);
      const was = visible.current;
      visible.current = on;
      if (on && !was && !timers.current.length) play();
    }, { threshold: 0.35 });
    io.observe(ref.current);
    return () => { io.disconnect(); timers.current.forEach(clearTimeout); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still]);
  const shown = (turn, part) => step >= turn * 3 + part; // part 1 question, 2 thinking, 3 answer
  return (
    <div ref={ref} className="ask-demo" aria-label="Example conversation">
      <div className="ask-demo-top"><span>Ask</span><strong>Sample Gardens Apartments</strong><em><b>PDF</b>OM</em><em><b>XLSX</b>Rent Roll</em><em><b>XLSX</b>T12</em></div>
      <div className="ask-demo-body">
        {TURNS.map((t, i) => (
          <div key={i} className="ad-turn">
            <div className={'chat-q' + (shown(i, 1) ? ' ad-in' : ' ad-hide')}>{t.q}</div>
            <div className="ad-ans">
              {shown(i, 2) && !shown(i, 3) ? <div className="chat-a wait ad-in ad-wait"><span className="chat-dots" aria-hidden="true"><i /><i /><i /></span>Reading the documents…</div> : null}
              <div className={'chat-a' + (shown(i, 3) ? ' ad-in' : ' ad-hide')}>{t.a}{t.added ? <span className="chat-add done">Added to report</span> : null}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="ad-input" aria-hidden="true"><span>Ask a question…</span><i><svg width="14" height="14" viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg></i></div>
    </div>
  );
}
