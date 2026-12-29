import { useAccount } from '../lib/account.js';

// "Beta" beside the logo while the private beta is on (switched on and off from the admin page).
export default function BetaTag({ dark }) {
  const { beta } = useAccount();
  if (!beta) return null;
  return <span className={'beta-tag' + (dark ? ' dark' : '')} title="perdoor is in private beta. Thanks for helping us test it.">Beta</span>;
}
