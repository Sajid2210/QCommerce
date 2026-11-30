import Head from 'next/head';
import { contactPhone, whatsappUrl } from '../../lib/company.mjs';
import { storePages } from '../../lib/store-pages.mjs';
import { storeProps } from '../../lib/store-props';

export function getServerSideProps(context) {
  const { slug } = context.params;
  if (!Object.hasOwn(storePages, slug)) return { notFound: true };
  return storeProps(context, { slug });
}

function ContactLink() {
  return <a href="/page/contact-us">contact Kai Trading</a>;
}

function Terms() {
  return <>
    <p>Kai Trading owns and operates Quesec Rides. These terms apply to orders placed through this store.</p>
    <h2>Placing an order</h2>
    <p>Review the product, quantity, delivery address, contact number and total before placing your order. For semi cash on delivery, check the advance payable at checkout and the balance due on delivery.</p>
    <h2>Shipping within India</h2>
    <p>We ship across India through Delhivery. Delivery takes about four days on average. The actual time depends on the destination and courier transit time.</p>
    <h2>Changes to your order</h2>
    <p>To request a cancellation, <ContactLink /> with your order number. The refund depends on whether the parcel has shipped. Read our <a href="/page/refund-policy">Refund Policy</a> for cancellation charges, transit damage and incorrect parcels.</p>
  </>;
}

function Refunds() {
  return <>
    <h2>Cancellation before dispatch</h2>
    <p>If you cancel before your order ships, we will refund the full amount you paid. For a semi cash on delivery order, this means the full advance.</p>
    <h2>Cancellation after dispatch</h2>
    <p>If you cancel after the parcel ships, we will deduct shipping charges from the amount you paid and refund the balance. The same rule applies to the advance on a semi cash on delivery order.</p>
    <h2>Parts damaged in transit</h2>
    <p>Please <ContactLink /> within five days of delivery if a part arrives damaged in transit. Tell us your order number and which part was damaged so we can arrange a replacement part.</p>
    <h2>Received the wrong parcel?</h2>
    <p>Contact us within five days of delivery with your order number and a description of what arrived. If we sent the wrong parcel, we will ship the correct one.</p>
  </>;
}

function Privacy() {
  return <>
    <p>Kai Trading uses information you provide to process orders on Quesec Rides and respond to your requests.</p>
    <h2>Orders and delivery</h2>
    <p>We use your name, phone number, email, delivery address and order details to confirm your purchase, arrange payment, ship your parcel and handle order support. We share the delivery details needed by Delhivery to deliver your order. Online payments are processed through the payment provider used at checkout.</p>
    <h2>Accounts and shopping preferences</h2>
    <p>We use your email to verify access to your account and order history. The store also uses browser storage to remember your shopping session and wishlist.</p>
    <h2>Your phone number and marketing</h2>
    <p>To remove your number from marketing, <ContactLink /> and tell us which number to remove. You can also ask us to stop using it for another purpose by specifying that use. If you have an open order, we may still need your number to arrange delivery or resolve an order issue.</p>
  </>;
}

function Contact() {
  return <>
    <p>For product advice, wholesale enquiries, order support or privacy requests, get in touch with Kai Trading, the business behind Quesec Rides.</p>
    <h2>Business details</h2>
    <p><strong>Trade name</strong> Kai Trading</p>
    <p><strong>Proprietor</strong> Sajid Asif Puthawala</p>
    <p><strong>GSTIN</strong> 24EKDPP2233K1Z6</p>
    <p><strong>Principal place of business</strong><br />
      2nd Floor, Sy.No.-25 Plot-B/52, B/93, Shabri Nagar Society,<br />
      Bharimata Road, Katargam, Surat, Surat, Gujarat, 395004
    </p>
    <h2>Call or message us</h2>
    <p>Phone <a href={'tel:'+contactPhone.replace(/-/g,'')}>{contactPhone}</a></p>
    <p>WhatsApp <a href={whatsappUrl}>+91-7046624986</a></p>
    <h2>Help with an order</h2>
    <p>Have your order number handy. If you received the wrong parcel or a part was damaged in transit, please tell us within five days of delivery. See our <a href="/page/refund-policy">Refund Policy</a> for replacement and cancellation details.</p>
  </>;
}

const sections = { 'terms-and-conditions': Terms, 'privacy-policy': Privacy, 'refund-policy': Refunds, 'contact-us': Contact };
export default function StorePage({ slug }) {
  const Section = sections[slug];
  return <main className="store-policy">
    <Head><title>{storePages[slug]} | Quesec Rides</title></Head>
    <h1>{storePages[slug]}</h1>
    <Section />
  </main>;
}
