import { contactPhone, contactEmail } from '../lib/company.mjs';
import BusinessLocation from './BusinessLocation';

function ContactDetails() {
  return (
    <dl>
      <div>
        <dt>
          <span className="contact-visually-hidden">Phone</span>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M5 3h4l2 5-3 2a15 15 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2Z" />
          </svg>
        </dt>
        <dd><a href={'tel:' + contactPhone.replace(/-/g, '')}>{contactPhone}</a></dd>
      </div>
      <div>
        <dt>
          <span className="contact-visually-hidden">Email</span>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <path d="m3 7 9 6 9-6" />
          </svg>
        </dt>
        <dd><a href={'mailto:' + contactEmail}>{contactEmail}</a></dd>
      </div>
    </dl>
  );
}

export default function StoreInfo({ showBusinessLocation = false } = {}) {
  return (
    <>
      <section className="contact-section" aria-labelledby="contactTitle">
        <h2 id="contactTitle">Contact Us</h2>
        <div className="contact-cards">
          <article className="contact-card">
            <h3>Need help choosing a bike?</h3>
            <p>Tell us where you ride and your budget. We will help you narrow down the options.</p>
            <ContactDetails />
          </article>
          <article className="contact-card">
            <h3>Wholesale enquiries</h3>
            <p>Get in touch about bulk quantities, dealer pricing and availability.</p>
            <ContactDetails />
          </article>
          <article className="contact-card">
            <h3>Order support</h3>
            <p>Have a question about an order? Keep your order reference handy when contacting us.</p>
            <ContactDetails />
          </article>
        </div>
      </section>
      {showBusinessLocation && <BusinessLocation />}
      <section className="why-quesec" aria-labelledby="whyTitle">
        <h2 id="whyTitle">Why Buy From Us?</h2>
        <ul>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="5" cy="16" r="4" />
              <circle cx="19" cy="16" r="4" />
              <path d="m5 16 5-9 5 9H5m5-9h6l3 9M8 7h4m3-3h3" />
            </svg>
            <h3>Find your kind of bike</h3>
            <p>Browse by terrain and check wheel size, gearing and other specs before you choose.</p>
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 3h8l10 10-8 8L3 11Z" />
              <circle cx="7.5" cy="7.5" r="1" />
            </svg>
            <h3>See the price upfront</h3>
            <p>See the selling price and any savings against MRP on featured bikes.</p>
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m3 7 9-4 9 4v10l-9 4-9-4Zm0 0 9 4 9-4m-9 4v10" />
            </svg>
            <h3>Check stock before you order</h3>
            <p>Open a product to see how many units are available.</p>
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <circle cx="12" cy="12" r="3" />
              <path d="M5 12h1m12 0h1" />
            </svg>
            <h3>Pay on delivery</h3>
            <p>Choose your bike online and pay in cash when your order arrives.</p>
          </li>
        </ul>
      </section>
    </>
  );
}
