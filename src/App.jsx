import { useEffect, useState } from 'react';
import { Header, Footer, About, Disclaimer, Feedback } from './components/Chrome.jsx';
import YourData from './pages/YourData.jsx';
import Faq from './pages/Faq.jsx';
import Combined from './pages/Combined.jsx';
import DealRun from './pages/DealRun.jsx';
import Home from './pages/Home.jsx';
import XRay from './pages/XRay.jsx';
import Shared from './pages/Shared.jsx';
import Pricing from './pages/Pricing.jsx';
import Account from './pages/Account.jsx';
import SignIn from './pages/SignIn.jsx';
import PreviewCheckout from './pages/PreviewCheckout.jsx';
import AboutYou from './components/AboutYou.jsx';
import Welcome from './components/Welcome.jsx';
import Terms from './pages/Terms.jsx';
import { useAccount, stopPreview, restartPreview } from './lib/account.js';
import { startSync } from './lib/sync.js';

startSync();
import { useLocation, linkProps } from './lib/router.js';
import { byPath } from './lib/tools.js';
import { sponsorPreview, loadSponsors } from './lib/sponsors.js';
import { trackVisit } from './lib/track.js';
import { lazy, Suspense } from 'react';

const Admin = lazy(() => import('./pages/Admin.jsx'));
sponsorPreview();

const TITLES = { '/terms': 'Terms · perdoor', '/help': 'Help · perdoor', '/faq': 'Help · perdoor', '/pricing': 'Pricing · perdoor', '/account': 'Your account · perdoor', '/signin': 'Sign in · perdoor', '/': 'perdoor Screen · Property reports in 90 seconds', '/x-ray': 'X-Ray a deal · perdoor', '/your-data': 'Privacy · perdoor', '/faq': 'How perdoor works · FAQ · perdoor', '/combined': 'Combined Property Report · perdoor', '/deal': 'Running your property · perdoor' };

export default function App() {
  const { path, search } = useLocation();
  const [modal, setModal] = useState(null);
  const tool = byPath(path);
  const isHome = path === '/';
  const isXray = !!tool || path === '/x-ray';
  const isAdmin = path === '/admin';
  const { preview } = useAccount();
  const [, setSponsorsReady] = useState(0);
  useEffect(() => { loadSponsors().then(() => setSponsorsReady((n) => n + 1)); if (!/^\/admin/.test(path)) trackVisit(); /* eslint-disable-next-line */ }, []);

  useEffect(() => { document.title = tool ? tool.name + ' · perdoor Screen' : TITLES[path] || (isHome || isXray || /^\/r(\/|$)/.test(path) || ['/r', '/your-data', '/faq', '/help', '/deal', '/combined', '/pricing', '/account', '/preview-checkout', '/signin'].includes(path) ? 'perdoor' : 'Page not found · perdoor'); }, [path, tool]);

  // The Privacy page opens the disclaimer (it left the footer for launch).
  useEffect(() => { const on = () => setModal('disc'); window.addEventListener('perdoor:disclaimer', on); return () => window.removeEventListener('perdoor:disclaimer', on); }, []);
  useEffect(() => { const on = () => setModal('feedback'); window.addEventListener('perdoor:feedback', on); return () => window.removeEventListener('perdoor:feedback', on); }, []);
  if (isAdmin) return <Suspense fallback={null}><Admin /></Suspense>;
  return (
    <>
      {preview ? <div className="pv-bar no-print" role="status"><span><strong>Test mode:</strong> you’re seeing perdoor as a new customer. Sign-in emails and payments are simulated; only you see this.</span><span className="pv-acts"><button type="button" onClick={restartPreview}>Start over</button><button type="button" onClick={stopPreview}>Exit test mode</button></span></div> : null}
      <AboutYou />
      <Welcome />
      {!isHome && <Header />}
      {isHome ? <Home onFeedback={() => setModal('feedback')} />
        : path === '/r' || /^\/r\/[A-Za-z0-9]{6,16}$/.test(path) ? <Shared key={path + window.location.hash} />
        : path === '/your-data' ? <YourData />
        : path === '/faq' || path === '/help' ? <Faq />
        : path === '/deal' ? <DealRun />
        : path === '/combined' ? <Combined key={search.toString()} search={search} />
        : path === '/pricing' ? <Pricing />
        : path === '/terms' ? <Terms />
        : path === '/account' ? <Account search={search} />
        : path === '/preview-checkout' ? <PreviewCheckout search={search} />
        : path === '/signin' ? <SignIn key={search.get('t') || 'form'} search={search} />
        : isXray ? <XRay key={path} tool={tool || null} sample={!!tool && search.get('sample') === '1'} />
        : (
          <main className="tool-main" style={{ paddingTop: 64 }}>
            <h1 className="page-title">Page not found</h1>
            <p className="page-blurb">That page doesn’t exist. <a {...linkProps('/')}>Go to Your properties</a> or start a new one.</p>
          </main>
        )}
      <Footer inner={!isHome} onFeedback={() => setModal('feedback')} onDisclaimer={() => setModal('disc')} onAbout={() => setModal('about')} />
      {modal === 'about' && <About onClose={() => setModal(null)} />}
      {modal === 'disc' && <Disclaimer onClose={() => setModal(null)} />}
      {modal === 'feedback' && <Feedback onClose={() => setModal(null)} />}
    </>
  );
}
