import { useEffect, useRef, useState } from 'react';
import PdAvatar from './PdAvatar.jsx';

// The home page's sample Ask conversation. It plays once when scrolled into view.
const Cite = ({ children }) => <span className="ad-cite">{children}</span>;
const TURNS = [
  { q: 'Do the OM’s rents match the rent roll?', a: <><p>Not quite. The OM shows an average in-place rent of $1,649 <Cite>OM · p. 12</Cite>. The rent roll averages $1,612 across 114 occupied units, about $37 lower <Cite>Rent Roll</Cite>.</p><ul><li>1-bed: $1,410 in the rent roll vs $1,450 in the OM</li><li>2-bed: $1,780 vs $1,820</li></ul></>, added: true },
  { q: 'Any one-time items in the T12?', a: <p>Yes. Repairs and maintenance jumped to $30,000 in July, about 5x a typical month <Cite>T12 · line 8</Cite>.</p> },
];

// Timeline for one loop: for each turn the question is typed into the box, sent, "read", then answered.
const TYPE_MS = 38;
function schedule(from = 0) {
  const ev = []; let t = from ? 1200 : 400;
  TURNS.forEach((turn, i) => {
    if (i < from) return;
    for (let k = 1; k <= turn.q.length; k++) ev.push([t + k * TYPE_MS, { turn: i, phase: 'typing', typed: k }]);
    t += turn.q.length * TYPE_MS + 350;
    ev.push([t, { turn: i, phase: 'sent' }]);
    t += 1300;
    ev.push([t, { turn: i, phase: 'answered' }]);
    t += 1500;
  });
  return { ev, end: t };
}
const DONE = { turn: TURNS.length - 1, phase: 'answered', typed: 0 };

export default function AskDemo() {
  const ref = useRef(null);
  const still = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // It opens with the first question already answered, so the window is never an empty box.
  const [st, setSt] = useState(still ? DONE : { turn: 0, phase: 'answered', typed: 0 });
  const first = useRef(true);
  const timers = useRef([]);
  const visible = useRef(false);
  // Plays the conversation, holds the finished chat for a few seconds, then starts over, for as long as
  // it's on screen. Scrolling away pauses it; coming back starts it again.
  const play = () => {
    timers.current.forEach(clearTimeout);
    const from = first.current ? 1 : 0; first.current = false;
    if (!from) setSt({ turn: -1, phase: 'idle', typed: 0 });
    const { ev, end } = schedule(from);
    timers.current = ev.map(([t, v]) => setTimeout(() => setSt(v), t));
    timers.current.push(setTimeout(() => { if (visible.current && !document.hidden) play(); else timers.current = []; }, end + 4500));
  };
  useEffect(() => {
    if (still || !ref.current || typeof IntersectionObserver === 'undefined') { setSt(DONE); return undefined; }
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
  const asked = (i) => i < st.turn || (i === st.turn && st.phase !== 'typing' && st.phase !== 'idle');
  const answered = (i) => i < st.turn || (i === st.turn && st.phase === 'answered');
  const typing = st.phase === 'typing' ? TURNS[st.turn].q.slice(0, st.typed) : '';
  return (
    <div ref={ref} className="ask-demo ad-window" aria-label="Example conversation">
      <div className="ad-bar" aria-hidden="true"><span>perdoor · Ask</span><b className="ad-x"><svg width="13" height="13" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg></b></div>
      <div className="ask-demo-top"><strong>Sample Gardens Apartments</strong><em><b>PDF</b>OM</em><em><b>XLSX</b>Rent Roll</em><em><b>XLSX</b>T12</em></div>
      <div className="ask-demo-body">
        {TURNS.map((t, i) => (
          <div key={i} className="ad-turn">
            <div className={'chat-q' + (asked(i) ? ' ad-in' : ' ad-hide')}>{t.q}</div>
            <div className={'chat-arow' + (asked(i) ? '' : ' ad-hide')}>
              <PdAvatar />
              <div className="ad-ans">
                {asked(i) && !answered(i) ? <div className="chat-a wait ad-in ad-wait"><span className="chat-dots" aria-hidden="true"><i /><i /><i /></span>Reading the documents…</div> : null}
                <div className={'chat-a' + (answered(i) ? ' ad-in' : ' ad-hide')}>{t.a}{t.added ? <span className="chat-add done">Added to report</span> : null}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className={'ad-input' + (typing ? ' on' : '')} aria-hidden="true"><span>{typing ? <>{typing}<b className="ad-caret" /></> : 'Ask a question…'}</span><i><svg width="14" height="14" viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg></i></div>
    </div>
  );
}
