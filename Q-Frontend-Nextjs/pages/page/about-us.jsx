import Head from 'next/head';
import BusinessLocation from '../../components/BusinessLocation';
import { storeProps } from '../../lib/store-props';
import { getAboutMetrics } from '../../lib/about-metrics.mjs';
import styles from '../../styles/AboutUs.module.css';

export function getServerSideProps(context) {
  return storeProps(context, { slug: 'about-us' });
}

const icons = {
  bike: 'M5 20a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM19 20a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 16l5-9 5 9H5m5-9h6l3 9M8 7h4m4-3h3',
  box: 'M3 7 12 3l9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4m-9 4v10M7.5 5l9 4',
  support: 'M3 13v-2a9 9 0 0 1 18 0v2m-18 0v3a2 2 0 0 0 2 2h2v-7H5a2 2 0 0 0-2 2Zm18 0v3a2 2 0 0 1-2 2h-2v-7h2a2 2 0 0 1 2 2Zm-2 5c0 2-2 3-5 3h-2',
  people: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2',
  calendar: 'M3 5h18v16H3zM3 10h18M7 3v4m10-4v4M8 15l3 3 5-5',
  location: 'M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  truck: 'M3 5h12v12H3zM15 9h4l3 4v4h-7M9 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm11 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  shield: 'M12 3 3 7v5c0 5 4 8 9 10 5-2 9-5 9-10V7l-9-4Zm-4 9 3 3 5-6',
};
const team = [
  {icon:'bike', title:'Product guidance', text:'Helping riders compare wheel sizes, gearing, frame types and models that fit their needs.'},
  {icon:'box', title:'Orders & delivery', text:'Coordinating orders and shipments through Delhivery and helping with delivery enquiries.'},
  {icon:'support', title:'Customer care', text:'Assisting with product questions, wholesale enquiries and support after your purchase.'},
];
const values = [
  {icon:'people', title:'Customer first', text:'Helpful guidance before you buy and clear communication after you order.'},
  {icon:'shield', title:'Trust & transparency', text:'Straightforward product information, pricing and store policies.'},
  {icon:'bike', title:'Passion for riding', text:'Making it easier to find a ride that fits your lifestyle.'},
];

function Cards({items}) {
  return <ul className={styles.cards}>
    {items.map(item => <li className={styles.card} key={item.title}>
      <span className={styles.icon}><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={icons[item.icon]} /></svg></span>
      <h3>{item.title}</h3><p>{item.text}</p>
    </li>)}
  </ul>;
}

function JourneyMetrics() {
  const { items, updatedLabel } = getAboutMetrics();
  return <section className={styles.metrics} aria-labelledby="about-metrics">
    <p className={styles.kicker}>BUILT ON TRUST. DRIVEN BY PASSION.</p>
    <h2 id="about-metrics">Our journey in numbers</h2>
    <p className={styles.intro}>Real riders. Real milestones. A growing journey.</p>
    <ul className={styles.metricsGrid}>
      {items.map(item => <li className={styles.metricCard} key={item.id}>
        <span className={styles.metricIcon}><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={icons[item.icon]} /></svg></span>
        <strong className={item.numeric ? styles.metricNumber : styles.metricWord}>{item.value}</strong>
        <h3 className={styles.metricLabel}>{item.label}</h3>
        <p className={styles.metricDetail}>{item.detail}</p>
      </li>)}
    </ul>
    {updatedLabel && <p className={styles.metricsNote}>Customer and delivery figures as of {updatedLabel}.</p>}
  </section>;
}

export default function AboutUs() {
  return <main className={styles.page}>
    <Head>
      <title>About Us | Quesec Rides</title>
      <meta name="description" content="Meet Sajid Puthawala, founder of Quesec Rides, established in 2024 in Surat, Gujarat. Discover our story, team and commitment to riders across India." />
    </Head>
    <section className={styles.hero} aria-labelledby="about-title">
      <div className={styles.heroInner}>
        <p className="eyebrow"><i aria-hidden="true" /> EST. 2024 · SURAT, INDIA</p>
        <h1 id="about-title">About Quesec Rides</h1>
        <p className={styles.tagline}>Built with passion. Driven by adventure.</p>
        <p className={styles.heroDescription}>An online bicycle store by Kai Trading, helping riders across India discover their next ride.</p>
      </div>
    </section>

    <div className={styles.container}>
      <section className={styles.story} aria-labelledby="about-story">
        <div className={styles.copy}>
          <p className={styles.kicker}>THE JOURNEY SINCE 2024</p>
          <h2 id="about-story">Our story</h2>
          <p>Quesec Rides was founded in 2024 by Sajid Puthawala in Surat, Gujarat. Operated by Kai Trading, our online store brings bicycles and cycling accessories to customers across India.</p>
          <p>Every rider has different needs, whether it is a bicycle for a daily commute, a foldable model for easy storage or a ride for the weekend. Our goal is to make choosing the right bicycle simpler through clear product information and practical guidance.</p>
          <p>As we continue our journey, we aim to earn our customers' trust through honest communication, thoughtful product selection and dependable support.</p>
        </div>
        <aside className={styles.fact} aria-label="Quesec Rides at a glance">
          <span className={styles.year}>2024</span>
          <span className={styles.factCaption}>The year our journey began</span>
          <div><strong>Surat, Gujarat</strong><span>Our home in India</span></div>
          <div><strong>Kai Trading</strong><span>The business behind Quesec Rides</span></div>
        </aside>
      </section>

      <JourneyMetrics />

      <section className={styles.founder} aria-labelledby="about-founder">
        <figure className={styles.portrait}>
          <img src="/media/sajid-puthawala-founder.webp" alt="Sajid Puthawala, founder of Quesec Rides" width="768" height="960" loading="lazy" decoding="async" />
        </figure>
        <div className={styles.copy}>
          <p className={styles.kicker}>MEET OUR FOUNDER</p>
          <h2 id="about-founder">Sajid Puthawala</h2>
          <p className={styles.designation}>Founder, Quesec Rides</p>
          <p>Sajid Puthawala founded Quesec Rides in 2024. Based in Surat, he leads the business with a focus on making bicycle shopping simpler and helping customers make informed choices.</p>
          <p>His vision for Quesec Rides is to build a customer-focused brand that values trust, clear communication and the joy of riding.</p>
        </div>
      </section>

      <section aria-labelledby="about-team">
        <p className={styles.kicker}>THE PEOPLE BEHIND THE BRAND</p>
        <h2 id="about-team">Meet our team</h2>
        <p className={styles.intro}>Behind Quesec Rides is a team working together to support riders at every step — from finding the right bicycle to getting help with an existing order.</p>
        <Cards items={team} />
      </section>

      <section aria-labelledby="about-mission">
        <p className={styles.kicker}>WHAT DRIVES US</p>
        <h2 id="about-mission">Our mission &amp; values</h2>
        <p className={styles.intro}>Our mission is to make riding more accessible and enjoyable through thoughtful product choices, straightforward information and customer-focused service.</p>
        <Cards items={values} />
      </section>

      <section className={styles.service} aria-labelledby="about-service">
        <h2 id="about-service">From our store to your door</h2>
        <p>We ship with Delhivery. If a part arrives damaged in transit or you receive the wrong parcel, get in touch within five days of delivery with your order number. Our <a href="/page/refund-policy">Refund Policy</a> explains how we arrange replacements and handle cancellations.</p>
        <p>For product advice, wholesale enquiries, order support or our registered business details, <a href="/page/contact-us">contact Kai Trading</a>.</p>
      </section>

      <div className={styles.location}><BusinessLocation /></div>

      <section className={styles.callout} aria-labelledby="about-next">
        <div><h2 id="about-next">Your journey. Your ride.</h2><p>Find your next bicycle or talk to us for help choosing one.</p></div>
        <div className={styles.actions}>
          <a className="cta" href="/catalog">Explore our bikes <span aria-hidden="true">→</span></a>
          <a className={styles.secondary} href="/page/contact-us">Contact us</a>
        </div>
      </section>
    </div>
  </main>;
}
