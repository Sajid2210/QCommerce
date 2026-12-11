import { storePages } from '../lib/store-pages.mjs';
import StoreLogo from './StoreLogo';
import { BusinessAddress } from './BusinessLocation';
import { businessDirectionsUrl } from '../lib/company.mjs';
import { collectionPath, amazonUrl } from '../lib/catalog.mjs';

const socials = [
  ['Instagram', process.env.NEXT_PUBLIC_INSTAGRAM_URL || 'https://www.instagram.com/explore/tags/quesecrides/'],
  ['Facebook', process.env.NEXT_PUBLIC_FACEBOOK_URL || 'https://www.facebook.com/search/pages/?q=Quesec%20Rides'],
  ['X (Twitter)', process.env.NEXT_PUBLIC_X_URL || 'https://x.com/search?q=Quesec%20Rides'],
  ['YouTube', process.env.NEXT_PUBLIC_YOUTUBE_URL || 'https://www.youtube.com/results?search_query=Quesec+Rides'],
];

function SocialIcon({ name }) {
  const shapes = {
    Instagram: <><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2"/><circle cx="17.4" cy="6.8" r="1.2"/></>,
    Facebook: <path d="M14.5 22v-9h3l.5-3.5h-3.5V7.3c0-1 .3-1.8 1.8-1.8H18V2.3a21 21 0 0 0-2.7-.2c-2.8 0-4.7 1.7-4.7 4.8v2.6H7.5V13h3.1v9z"/>,
    'X (Twitter)': <path d="M18.9 2H22l-6.9 7.9L23.2 22h-6.4l-5-7.5L5.2 22H2l8.4-9.6L2.6 2h6.5l4.5 6.7L18.9 2ZM17.6 20h1.8L8 3.9H6.1z"/>,
    YouTube: <path fillRule="evenodd" d="M22.4 6.1c-.3-1-1.1-1.8-2.1-2.1C18.5 3.5 15 3.5 12 3.5s-6.5 0-8.3.5c-1 .3-1.8 1.1-2.1 2.1C1 8 1 10.3 1 12s0 4 .6 5.9c.3 1 1.1 1.8 2.1 2.1 1.8.5 5.3.5 8.3.5s6.5 0 8.3-.5c1-.3 1.8-1.1 2.1-2.1.6-1.9.6-4.2.6-5.9s0-4-.6-5.9ZM10 8l6 4-6 4z"/>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="currentColor">{shapes[name]}</svg>;
}

function FooterMenu({ title, children }) {
  return <nav aria-label={title}>
    <h2 className="footer-menu-heading">{title}</h2>
    <div className="footer-menu-links">{children}</div>
    <details className="footer-menu-dropdown">
      <summary>{title}</summary>
      <div className="footer-menu-links">{children}</div>
    </details>
  </nav>;
}

export default function StoreFooter({ logos, categories, categoryIds = [], show }) {
  const selected = categoryIds.map(id => categories.find(category => category.id === id)).filter(Boolean);
  return <footer className="store-footer">
    <div className="footer-primary">
      <div className="footer-brand-column"><StoreLogo placement="footer" logos={logos} /></div>
      <FooterMenu title="Categories">
        {selected.map(c => <a key={c.id} href={collectionPath(c,categories)}>{c.title}</a>)}
      </FooterMenu>
      <FooterMenu title="Explore">
        <a href="/">Home</a><a href="/catalog">Shop all products</a><a href="/blog">Blog</a>
        <button onClick={() => show('guide')}>Ride guide</button>
      </FooterMenu>
      <FooterMenu title="Customer care">
        <a href="/account">My orders</a>
        <button onClick={() => show('wish')}>Wishlist</button>
        <a href="/cart">Cart</a><button onClick={() => show('info')}>Store information</button>
      </FooterMenu>
      <FooterMenu title="Policies &amp; Contact">
        {Object.entries(storePages).map(([slug,title]) => <a key={slug} href={'/page/'+slug}>{title}</a>)}
      </FooterMenu>
    </div>
    <section className="footer-business-location" aria-labelledby="footerBusinessLocationTitle">
      <h2 id="footerBusinessLocationTitle">Business Address</h2>
      <BusinessAddress className="footer-business-address" />
      <a href={businessDirectionsUrl} target="_blank" rel="noopener noreferrer">Get Directions</a>
    </section>
    <div className="footer-secondary">
      <section><h2>Available on Amazon</h2>
        <a className="footer-amazon" href={amazonUrl} target="_blank" rel="noopener noreferrer" aria-label="Shop Quesec Rides on Amazon">
          <img src="/media/amazon.svg" width="50" height="50" loading="lazy" alt="Amazon" />
        </a>
      </section>
      <section><h2>Secure payments</h2><div className="footer-payments">
        <img src="/payments/upi.svg" alt="UPI"/>
        <svg role="img" aria-label="Visa" viewBox="0 0 64 32"><text x="32" y="23" textAnchor="middle" fill="#1434cb" fontFamily="Arial,sans-serif" fontSize="23" fontWeight="900" fontStyle="italic">VISA</text></svg>
        <svg role="img" aria-label="Mastercard" viewBox="0 0 64 32"><circle cx="25" cy="16" r="13" fill="#eb001b"/><circle cx="40" cy="16" r="13" fill="#f79e1b"/><path d="M32.5 5.38a13 13 0 0 1 0 21.24 13 13 0 0 1 0-21.24Z" fill="#ff5f00"/></svg>
        <img src="/payments/gpay.svg" alt="Google Pay"/>
      </div></section>
      <section><h2>Social media</h2><div className="footer-social">
        {socials.map(([name,url]) => <a key={name} href={url} target="_blank" rel="noopener noreferrer" aria-label={name} title={name}><SocialIcon name={name}/></a>)}
      </div></section>
    </div>
    <div className="footer-legal"><span>© {new Date().getUTCFullYear()} Quesec Rides. All rights reserved.</span></div>
  </footer>;
}
