import {
  businessAddressLines, businessDirectionsUrl, businessMapEmbedUrl, contactPhone,
} from '../lib/company.mjs';

export function BusinessAddress({ className }) {
  return <address className={className}>
    {businessAddressLines.map(line => <span key={line}>{line}</span>)}
  </address>;
}

export default function BusinessLocation() {
  return (
    <section className="business-location" aria-labelledby="businessLocationTitle">
      <h2 id="businessLocationTitle">Our Business Location</h2>
      <div className="business-location-card">
        <div className="business-location-details">
          <h3>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/>
              <circle cx="12" cy="10" r="2.5"/>
            </svg>
            Quesec Rides
          </h3>
          <BusinessAddress className="business-location-address" />
          <p className="business-location-phone">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 3h4l2 5-3 2a15 15 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2Z"/>
            </svg>
            <a href={'tel:' + contactPhone.replace(/-/g, '')}>{contactPhone}</a>
          </p>
          <a className="cta business-location-directions" href={businessDirectionsUrl}
            target="_blank" rel="noopener noreferrer">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m21 3-7 18-3-8-8-3 18-7Z"/>
            </svg>
            Get Directions
          </a>
          <p className="business-location-note">Please call us to confirm the exact location before visiting.</p>
        </div>
        <div className="business-location-map">
          <iframe title="Google Maps: Quesec Rides business address in Surat"
            src={businessMapEmbedUrl} loading="lazy" width="600" height="300"
            referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
        </div>
      </div>
    </section>
  );
}
