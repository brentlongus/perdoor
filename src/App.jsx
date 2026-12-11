import { useEffect, useState } from 'react';
import { Header, Footer, About, Disclaimer, Feedback } from './components/Chrome.jsx';
import Home from './pages/Home.jsx';
import XRay from './pages/XRay.jsx';
import Shared from './pages/Shared.jsx';
import { useLocation, linkProps } from './lib/router.js';
import { byPath } from './lib/tools.js';
import { sponsorPreview } from './lib/sponsors.js';

sponsorPreview();

const TITLES = { '/': 'perdoor · Free tools for multifamily pros', '/x-ray': 'X-Ray a deal · perdoor' };

export default function App() {
  const { path, search } = useLocation();
  const [modal, setModal] = useState(null);
  const tool = byPath(path);
  const isHome = path === '/';
  const isXray = !!tool || path === '/x-ray';

  useEffect(() => { document.title = tool ? tool.name + ' · perdoor' : TITLES[path] || 'perdoor'; }, [path, tool]);

  return (
    <>
      {!isHome && <Header />}
      {isHome ? <Home onFeedback={() => setModal('feedback')} />
        : path === '/r' ? <Shared key={window.location.hash} />
        : isXray ? <XRay key={path} tool={tool || null} sample={!!tool && search.get('sample') === '1'} />
        : (
          <main className="tool-main" style={{ paddingTop: 64 }}>
            <h1 className="page-title">Page not found</h1>
            <p className="page-blurb">That page doesn’t exist. <a {...linkProps('/')}>Go to the home page</a>.</p>
          </main>
        )}
      <Footer onDisclaimer={() => setModal('disc')} onAbout={() => setModal('about')} />
      {modal === 'about' && <About onClose={() => setModal(null)} />}
      {modal === 'disc' && <Disclaimer onClose={() => setModal(null)} />}
      {modal === 'feedback' && <Feedback onClose={() => setModal(null)} />}
    </>
  );
}
