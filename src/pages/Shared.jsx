import { useEffect, useState } from 'react';
import Results from '../xray/Results.jsx';
import { buildView } from '../xray/metrics.js';
import { readShareHash } from '../xray/shareLink.js';
import { DEFAULT_OPTIONS } from '../xray/options.js';
import { byType } from '../lib/tools.js';
import { Back } from '../components/icons.jsx';
import { linkProps, navigate } from '../lib/router.js';

// /r#... : a shared X-Ray summary, rebuilt entirely in the browser from the link.
export default function Shared() {
  const [optsOverride, setOptsOverride] = useState(null);
  const mine = new URLSearchParams(window.location.search).get('mine') === '1';
  const [state, setState] = useState({ step: 'loading' });
  useEffect(() => {
    let off = false;
    readShareHash(window.location.hash)
      .then((o) => { if (!off) setState({ step: 'done', view: buildView(o.t, o.d), raw: { type: o.t, data: o.d }, uw: o.a || null, comments: Array.isArray(o.c) ? o.c : [], opts: { ...DEFAULT_OPTIONS, ...(o.o || {}) } }); })
      .catch(() => { if (!off) setState({ step: 'error' }); });
    return () => { off = true; };
  }, []);
  useEffect(() => { if (state.view) document.title = state.view.title + ' · ' + state.view.name + ' · perdoor'; }, [state.view]);
  return (
    <main className="tool-main">
      <a className="back no-print" {...linkProps('/')}><Back size={17} />All tools</a>
      {state.step === 'loading' && <p className="page-blurb" style={{ marginTop: 24 }}>Opening the summary…</p>}
      {state.step === 'error' && (
        <section role="alert" style={{ marginTop: 24, padding: 24, border: '1px solid var(--line)', borderRadius: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <strong style={{ fontSize: 17, color: 'var(--ink2)' }}>This link is incomplete</strong>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: 'var(--text3)' }}>Part of the link may have been cut off when it was copied. Ask the sender to share it again.</p>
          <div><a className="btn btn-primary" style={{ textDecoration: 'none' }} {...linkProps('/')}>X-Ray your own file</a></div>
        </section>
      )}
      {state.step === 'done' && <div style={{ marginTop: 8 }}><Results view={state.view} raw={state.raw} commentsInit={state.comments} uwInit={state.uw} opts={optsOverride || state.opts} onOpts={setOptsOverride} shared mine={mine} onAgain={() => navigate(byType(state.raw.type).path)} /></div>}
    </main>
  );
}
