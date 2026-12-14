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
        <h2 id="whyTitle">Why Shop With Quesec Rides?</h2>
        <ul>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M5 18H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v13H9m7-10h3l3 4v5a1 1 0 0 1-1 1h-1m-4 0h-1" />
              <circle cx="7" cy="18" r="2" />
              <circle cx="18" cy="18" r="2" />
            </svg>
            <h3>Pan India Delivery</h3>
            <p>Reliable shipping</p>
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M12 22c5-2 9-5 9-11V5l-9-3-9 3v6c0 6 4 9 9 11Z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
            <h3>Secure Payments</h3>
            <p>Safe checkout</p>
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="m12 2 9 5-9 5-9-5 9-5Zm-9 5v10l9 5v-10m9-5v5M7.5 4.5l9 5v4" />
              <path d="m15 18 2.5 2.5L22 16" />
            </svg>
            <h3>Quality Checked</h3>
            <p>Before dispatch</p>
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M20 8V5a2 2 0 0 0-2-2H5a3 3 0 0 0 0 6h15a2 2 0 0 1 2 2v1m0 5v2a2 2 0 0 1-2 2H5a3 3 0 0 1-3-3V6" />
              <path d="M22 12h-5a2.5 2.5 0 0 0 0 5h5v-5Z" />
            </svg>
            <h3>Transparent Pricing</h3>
            <p>No unexpected charges</p>
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M3 14v-2a9 9 0 0 1 18 0v2" />
              <rect x="3" y="12" width="5" height="9" rx="2" />
              <rect x="16" y="12" width="5" height="9" rx="2" />
            </svg>
            <h3>After-Sales Support</h3>
            <p>Real customer assistance</p>
          </li>
          <li>
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <circle cx="12" cy="12" r="10" />
              <path d="m8 12 3 3 5-6" />
            </svg>
            <h3>Warranty Support</h3>
            <p>Clear warranty terms</p>
          </li>
        </ul>
      </section>
    </>
  );
}
