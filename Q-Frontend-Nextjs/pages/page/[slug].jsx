import Head from 'next/head';
import { contactPhone, whatsappUrl, businessDirectionsUrl } from '../../lib/company.mjs';
import { BusinessAddress } from '../../components/BusinessLocation';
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
    <p>Kai Trading owns and operates Quesec Rides. These terms explain how we handle orders for bicycles, parts and accessories placed through our store. You can find our business address, GSTIN and support numbers on the <a href="/page/contact-us">Contact Us page</a>.</p>
    <h2>Choosing a product and placing an order</h2>
    <p>Please check the model, colour, size and quantity in your cart. Different versions of the same bicycle may have different prices and specifications. If a detail matters to your purchase, such as wheel size or frame type, ask us about that specific model before ordering.</p>
    <p>At checkout, review the delivery address, PIN code, phone number and final total after offers and coupons. Keep your order reference. If you spot an address or product-selection error after payment, contact us promptly so we can check whether the parcel has already been handed to Delhivery.</p>
    <h2>Availability, pricing errors and cancellation by Kai Trading</h2>
    <p>Kai Trading reserves the right to cancel an order when there is a genuine reason we cannot fulfil it as placed. This includes an order for a model or colour that has sold out, an inventory error, or an item found damaged during packing when no suitable stock is available.</p>
    <p>We may also cancel an order affected by a material pricing or checkout error. Examples include a missing digit in the listed price, a price assigned to the wrong variant, or a technical fault that applies the same discount twice. An advertised sale price or a correctly applied coupon is a valid discount.</p>
    <p>If we cancel, we will contact you using the details on your order, explain the reason and refund the full amount collected, including any semi-COD advance. If another model or a corrected price is available, you can decide whether to place a new order. A substitution or additional payment requires your agreement.</p>
    <h2>Payment and delivery</h2>
    <p>For semi cash on delivery, the advance is part of the order total. The balance shown at checkout is payable on delivery. If you are unsure how much remains due, give us your order reference before making a further payment.</p>
    <p>We ship across India through Delhivery. Transit takes about four days on average after dispatch. The destination, courier serviceability and local conditions can affect delivery time. If the parcel is delayed or tracking shows an unexpected delivery status, contact us so we can check with the courier. Read our <a href="/page/shipping-policy">Shipping Policy</a> for delivery and tracking information.</p>
    <h2>Problems with an order</h2>
    <p>Our <a href="/page/refund-policy">Refund Policy</a> explains customer cancellations, shipping charges, transit damage and wrong parcels. For help, <ContactLink /> with your order number. These terms apply alongside your rights under applicable Indian consumer law.</p>
  </>;
}

function Refunds() {
  return <>
    <p>The amount refundable depends on who cancels the order and whether the parcel has shipped. For a delivery problem, the remedy also depends on what arrived. Please keep your order reference so we can identify the payment, product and shipment.</p>
    <h2>If you cancel before dispatch</h2>
    <p>Call or message us as soon as you decide to cancel. If the parcel has yet to be handed to the courier when you request cancellation, we will refund the full amount you paid. This includes the entire advance on a semi-COD order. You owe no balance on the cancelled order.</p>
    <h2>If you cancel after dispatch</h2>
    <p>Once Delhivery has the parcel, shipping costs may already have been incurred. For a customer-requested cancellation after dispatch, we deduct the applicable shipping cost from the payment received and refund the balance, subject to applicable law. We will explain the amount paid, shipping deduction and resulting refund for your shipment.</p>
    <p>The same calculation applies to a semi-COD advance. Only money already collected enters the refund calculation. If a parcel is on its way and you wish to cancel, contact us with the tracking or order number so we can coordinate with Delhivery.</p>
    <h2>Refund Processing Timeline</h2>
    <p>Eligible refunds, including semi-COD advance payments, will be initiated within 2–3 business days of cancellation confirmation or refund approval.</p>
    <p>Once initiated, the refund is expected to be credited to the customer's original payment method or verified bank account within 5–7 business days, depending on the bank or payment service provider.</p>
    <p>If you have not received your refund within the stated timeframe, please contact us at support@quesecrides.com or +91-7043464986 with your order reference.</p>
    <h2>If Kai Trading cancels</h2>
    <p>If we cancel because stock is unavailable, the listed price was entered incorrectly, or another fulfilment issue prevents us from supplying the order, we will explain the reason and refund everything we collected. Kai Trading bears the applicable shipping costs in this case. This also applies if you decline an alternative offered after we discover an inventory or pricing error.</p>
    <h2 id="transit-damage">If a part arrives damaged in transit</h2>
    <p>Please contact us within five days of delivery. Tell us which part is damaged and describe what you found. If available, photos of the part, packaging and shipping label help us identify the correct replacement. We will arrange a replacement for the damaged part or complete product, as appropriate, at no additional cost for verified transit damage. See our <a href="/page/warranty-policy">Warranty Policy</a> for coverage details. Avoid riding the bicycle if the damage could affect safe use.</p>
    <h2>If we sent the wrong parcel</h2>
    <p>Contact us within five days of delivery with your order number, the item you ordered and the item you received. We will arrange to ship the correct parcel and explain what to do with the one delivered in error. Please get our instructions before sending it back so the return can be matched to your order.</p>
    <h2>Following up on a refund or replacement</h2>
    <p>To check progress, <ContactLink /> with your order number and the date of your request. For a payment query, include the transaction reference if available. We can check the amount and status for that transaction. The five-day reporting window helps us investigate delivery problems promptly. Your rights under applicable consumer law continue to apply.</p>
  </>;
}

function WarrantyIcon({ type }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {type === 'frame' ? <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></> : <><path d="m12 2 9 5v10l-9 5-9-5V7l9-5ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5"/></>}
  </svg>;
}

function Warranty() {
  return <>
    <p className="warranty-intro">Ride with confidence. Quesec Rides, operated by Kai Trading, stands behind the quality of its products and is here to help if something goes wrong.</p>
    <div className="warranty-benefits">
      <div className="warranty-benefit">
        <span className="warranty-icon"><WarrantyIcon type="frame" /></span>
        <div><h2>1 Year Frame Warranty</h2><p>Manufacturing defects in bicycle frames.</p></div>
      </div>
      <div className="warranty-benefit">
        <span className="warranty-icon"><WarrantyIcon type="transit" /></span>
        <div><h2>Free Replacement</h2><p>Products damaged during courier delivery.</p></div>
      </div>
    </div>
    <h2>1. One-year bicycle frame warranty</h2>
    <p>Every bicycle purchased from Quesec Rides includes a one-year warranty on the bicycle frame, starting from the date of delivery. It covers manufacturing defects, including structural and welding defects, under normal use.</p>
    <p>If a covered defect is identified during the warranty period, we will arrange a replacement of the defective frame after verification. Stop riding the bicycle if a suspected defect could affect safe use.</p>
    <h2>2. Courier and transit damage protection</h2>
    <p>All products purchased through Quesec Rides, including bicycles, parts and accessories, are protected against damage during courier transportation. For verified transit damage, we will replace the damaged part or the complete product, as appropriate, at no additional cost.</p>
    <p>Please report transit damage within five days of delivery, in line with our <a href="/page/refund-policy">Refund Policy</a>. Keep the original packaging if possible. Photos of the damage, packaging and shipping label, or an unboxing video if available, help us verify the claim.</p>
    <h2>3. Frame warranty exclusions</h2>
    <p>The one-year bicycle frame warranty does not cover:</p>
    <ul className="warranty-exclusions">
      <li>Damage from accidents, falls or misuse.</li>
      <li>Normal wear and tear or cosmetic damage caused after delivery.</li>
      <li>Damage resulting from improper assembly or unauthorised modifications.</li>
      <li>Tyres, tubes, brakes, gears, chains and other non-frame components under this frame warranty.</li>
    </ul>
    <p>These exclusions do not affect valid transit damage claims or rights under applicable consumer law.</p>
    <h2>4. How to claim your warranty</h2>
    <ol className="warranty-steps">
      <li><strong>Contact us</strong><p>Share your order number or purchase invoice and product name or model.</p></li>
      <li><strong>Describe the issue</strong><p>Tell us what happened and share photographs or videos of the damage, if available.</p></li>
      <li><strong>Get replacement assistance</strong><p>Our team will review your claim and help arrange the applicable replacement after verification.</p></li>
    </ol>
    <h2>5. After-Sales Service, Repair and Replacement</h2>
    <p>For after-sales assistance, customers can contact Quesec Rides regarding product defects, repairs, replacement parts and general servicing enquiries.</p>
    <h3>Service Request Process</h3>
    <ol className="warranty-steps">
      <li><strong>Contact our customer support team</strong><p>Share your order number, purchase invoice and product model.</p></li>
      <li><strong>Describe the issue</strong><p>Provide relevant photographs or videos, if available.</p></li>
      <li><strong>Get service assistance</strong><p>Our team will review the request and provide guidance on the available repair, replacement or servicing options.</p></li>
      <li><strong>Warranty replacements</strong><p>Eligible warranty replacements will be handled in accordance with our Warranty Policy.</p></li>
      <li><strong>Services outside warranty coverage</strong><p>Applicable charges, parts availability, transportation costs and estimated completion time will be communicated before proceeding.</p></li>
    </ol>
    <p>Please contact our support team before sending any product or component for repair or replacement.</p>
    <h3>Spare Parts Availability &amp; Service Assistance</h3>
    <p>Customers can contact Quesec Rides for spare parts and replacement component enquiries for their bicycles and dirt bikes.</p>
    <p>Spare parts availability depends on the product model, component compatibility and current stock.</p>
    <p>To request a spare part, please share your product model, order number, required part name and photographs, if available.</p>
    <p>Our support team will confirm the availability, compatibility, applicable charges and estimated delivery time before proceeding with your request.</p>
    <p>Parts covered under a valid warranty claim will be handled in accordance with our Warranty Policy. Charges may apply to parts outside warranty coverage.</p>
    <section className="warranty-support" aria-labelledby="warranty-support-title">
      <div>
        <h2 id="warranty-support-title">6. Contact warranty and after-sales support</h2>
        <p>Quesec Rides – Kai Trading</p>
        <p>Phone: <a href={'tel:'+contactPhone.replace(/-/g,'')}>{contactPhone}</a></p>
        <p>Email: <a href="mailto:support@quesecrides.com">support@quesecrides.com</a></p>
        <p>WhatsApp: <a href={whatsappUrl}>+91-7046624986</a></p>
        <p>See our <a href="/page/contact-us">Contact Us page</a> for business and support details.</p>
      </div>
      <a className="warranty-support-action" href={whatsappUrl} target="_blank" rel="noopener noreferrer">Message on WhatsApp</a>
    </section>
    <p className="warranty-note">This policy applies alongside our <a href="/page/terms-and-conditions">Terms and Conditions</a>, <a href="/page/refund-policy">Refund Policy</a> and your rights under applicable Indian consumer law.</p>
  </>;
}

function ShippingIcon({ type }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {type === 'truck' ? <><path d="M3 5h12v12H3zM15 9h4l3 4v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></> : <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>}
  </svg>;
}

function Shipping() {
  return <>
    <p className="warranty-intro">From our store to your door. Quesec Rides, operated by Kai Trading, ships bicycles, parts and accessories across India through Delhivery, subject to courier serviceability.</p>
    <div className="warranty-benefits">
      <div className="warranty-benefit">
        <span className="warranty-icon"><ShippingIcon type="truck" /></span>
        <div><h2>Pan-India Shipping</h2><p>Delivery through Delhivery to serviceable PIN codes.</p></div>
      </div>
      <div className="warranty-benefit">
        <span className="warranty-icon"><ShippingIcon type="clock" /></span>
        <div><h2>Approx. 4 Days</h2><p>Average transit time after dispatch, not a guaranteed delivery date.</p></div>
      </div>
    </div>
    <h2>1. Shipping coverage and order processing</h2>
    <p>We ship bicycles, parts and accessories to serviceable locations across India. Please provide a complete delivery address, correct PIN code and reachable phone number at checkout. Delivery availability depends on the destination and courier serviceability.</p>
    <p>Dispatch timing depends on order confirmation, product availability and preparation of the parcel. If you need an update before dispatch, contact us with your order number.</p>
    <h2>2. Estimated delivery time</h2>
    <p>Transit takes about four days on average after the parcel has been dispatched through Delhivery. This estimate does not include order processing or packing time. The actual delivery time may vary depending on the destination, courier operations, public holidays, weather or local conditions.</p>
    <h2>3. Shipping charges and payment</h2>
    <p>Please review the final order total and any applicable delivery charges before confirming your purchase. For semi cash on delivery (semi-COD), the advance forms part of your order total and the remaining balance shown at checkout is payable on delivery.</p>
    <h2>4. Order tracking and delivery assistance</h2>
    <ol className="warranty-steps">
      <li><strong>Keep your order number</strong><p>Save your order reference so we can identify your shipment.</p></li>
      <li><strong>Check your shipment status</strong><p>Use your courier tracking details when available, or contact us for an update.</p></li>
      <li><strong>Get delivery assistance</strong><p>Contact us if your parcel is delayed or tracking shows an unexpected status.</p></li>
    </ol>
    <h2>5. Address changes and cancellations</h2>
    <p>If your address or phone number is incorrect, contact us promptly. Changes may not be possible once the parcel has been handed to Delhivery.</p>
    <p>Customer-requested cancellations before dispatch receive a full refund. After dispatch, applicable shipping costs may be deducted from the payment received, subject to applicable law. If Kai Trading cancels an order, we refund the full amount collected and bear applicable shipping costs. See our <a href="/page/refund-policy">Refund Policy</a> for details.</p>
    <h2>6. Damaged or incorrect deliveries</h2>
    <p>If any product arrives damaged during courier transportation, report it within five days of delivery. For verified transit damage, we will arrange a replacement of the damaged part or complete product, as appropriate, at no additional cost. Keep the packaging if possible and share your order number and photographs or an unboxing video, if available.</p>
    <p>If you receive the wrong parcel, please contact us within five days of delivery so we can arrange to ship the correct item. Please obtain our instructions before returning anything. Read our <a href="/page/warranty-policy">Warranty Policy</a> and <a href="/page/refund-policy">Refund Policy</a> for more information.</p>
    <section className="warranty-support" aria-labelledby="shipping-support-title">
      <div>
        <h2 id="shipping-support-title">7. Contact shipping support</h2>
        <p>Quesec Rides – Kai Trading</p>
        <p>Phone: <a href={'tel:'+contactPhone.replace(/-/g,'')}>{contactPhone}</a></p>
        <p>See our <a href="/page/contact-us">Contact Us page</a> for business and support details.</p>
      </div>
      <a className="warranty-support-action" href={whatsappUrl} target="_blank" rel="noopener noreferrer">Message on WhatsApp</a>
    </section>
    <p className="warranty-note">This policy applies alongside our <a href="/page/terms-and-conditions">Terms and Conditions</a>, <a href="/page/refund-policy">Refund Policy</a>, <a href="/page/warranty-policy">Warranty Policy</a> and your rights under applicable Indian consumer law.</p>
  </>;
}

function Privacy() {
  return <>
    <p>Kai Trading operates Quesec Rides. This policy explains how information is used when you browse the store, place an order, post a review or ask us for help. You can also use our contact details to change how we use your phone number.</p>
    <h2>Information used for an order</h2>
    <p>At checkout we use the name, phone number, email and delivery address you provide, including your PIN code. We use these details with your selected products, quantities, discounts and order total to process the purchase, send confirmations and arrange delivery. If you order for another person, provide contact details that they have agreed can be used for the delivery.</p>
    <h2>Payments, shipping and order support</h2>
    <p>The payment provider selected at checkout processes your online payment. We use payment status, amounts and transaction references to match the payment to your order, check a semi-COD advance or investigate a refund. We share the recipient and shipment details needed by Delhivery to deliver the parcel or resolve a delivery problem.</p>
    <p>When you contact us about a cancellation, wrong parcel or damaged part, we use your order reference, messages and any photos you choose to send to investigate that request. An order number or transaction reference helps us find the purchase. Please keep passwords, payment PINs and one-time verification codes private.</p>
    <h2>Accounts, carts and public reviews</h2>
    <p>We use email verification to identify the person requesting access to account and order information. The store uses browser storage to remember shopping activity such as your guest session and wishlist. Clearing that storage can affect what you see when you return on the same device.</p>
    <p>If you submit a product review, the reviewer name, star rating and review text can appear on the product page. Choose a name you are comfortable displaying publicly and keep phone numbers, delivery addresses and order references out of your review. Use our support channels for a private order query.</p>
    <h2>Marketing preferences and your phone number</h2>
    <p>You can ask us to stop using your phone number for marketing. Call or message us, identify the number and say that you want it removed from marketing communications. You can also identify another use you want us to stop. We will remove the number from marketing and address any other requested restriction with you.</p>
    <p>If a delivery, replacement or refund is in progress, we may still need to contact you about that transaction. An opt-out from promotions can be requested while an order is open.</p>
    <h2>Corrections and privacy requests</h2>
    <p>If a contact detail is wrong, or you want to ask about information associated with an order, <ContactLink />. Tell us which detail needs attention and include an order reference if relevant. We may ask for information to verify the request before discussing personal order details. For an address correction, contacting us before dispatch gives us the best chance of updating the parcel.</p>
  </>;
}

function About() {
  return <>
    <p>Quesec Rides is the online bicycle store of Kai Trading, based in Surat, Gujarat. We sell bicycles and cycling accessories to riders across India.</p>
    <h2>Choosing your bicycle</h2>
    <p>A bicycle for a daily commute has a different job from one you fold away after a weekend ride. When you <a href="/catalog">browse our bicycles</a>, check the wheel size, frame and gearing for the model you like. If you are deciding between two models, tell us where you ride, how much space you have to store your bicycle and your budget. We can help you compare the details that matter to you.</p>
    <h2>From our store to your door</h2>
    <p>We ship with Delhivery. If a part arrives damaged in transit or you receive the wrong parcel, get in touch within five days of delivery with your order number. Our <a href="/page/refund-policy">Refund Policy</a> explains how we arrange replacements and handle cancellations.</p>
    <h2>Talk to Kai Trading</h2>
    <p>For advice on a bicycle, a wholesale enquiry or help with an existing order, <a href="/page/contact-us">contact us by phone or WhatsApp</a>. You can also find our registered business address and GST details there.</p>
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
    <h2>Business location</h2>
    <BusinessAddress className="business-location-address" />
    <p><a href={businessDirectionsUrl} target="_blank" rel="noopener noreferrer">Get Directions on Google Maps</a></p>
    <p>Please call us to confirm the exact location before visiting.</p>
    <h2>Call or message us</h2>
    <p>Phone <a href={'tel:'+contactPhone.replace(/-/g,'')}>{contactPhone}</a></p>
    <p>WhatsApp <a href={whatsappUrl}>+91-7046624986</a></p>
    <h2>Customer Support Hours</h2>
    <p><strong>Working Days:</strong> Monday to Saturday</p>
    <p><strong>Support Timings:</strong> 10:00 AM to 7:00 PM (IST)</p>
    <p><strong>Closed:</strong> Sundays and public holidays.</p>
    <p>Customers may send their enquiries via email or WhatsApp outside working hours. Our support team will respond during the next working day.</p>
    <h2>Help with an order</h2>
    <p>Have your order number handy. If you received the wrong parcel or a part was damaged in transit, please tell us within five days of delivery. See our <a href="/page/refund-policy">Refund Policy</a> for replacement and cancellation details.</p>
    <h2>After-Sales &amp; Service Support</h2>
    <p>For warranty claims, repair enquiries, replacement parts or servicing assistance, please contact our customer support team with your order number and product details.</p>
    <p>For eligibility and further assistance, please refer to our <a href="/page/warranty-policy">Warranty Policy</a>.</p>
    <h2>Spare Parts Assistance</h2>
    <p>For spare parts availability, pricing, compatibility and replacement component enquiries, please contact our customer support team with your product model and required part details.</p>
    <p><strong>Phone:</strong> <a href={'tel:'+contactPhone.replace(/-/g,'')}>{contactPhone}</a></p>
    <p><strong>WhatsApp:</strong> <a href={whatsappUrl}>+91-7046624986</a></p>
    <p><strong>Email:</strong> <a href="mailto:support@quesecrides.com">support@quesecrides.com</a></p>
    <p>Spare parts are subject to availability and model compatibility.</p>
  </>;
}

const sections = { 'about-us': About, 'terms-and-conditions': Terms, 'privacy-policy': Privacy, 'refund-policy': Refunds, 'warranty-policy': Warranty, 'shipping-policy': Shipping, 'contact-us': Contact };
export default function StorePage({ slug }) {
  const Section = sections[slug];
  return <main className={['warranty-policy', 'shipping-policy'].includes(slug) ? 'store-policy store-warranty' : 'store-policy'}>
    <Head>
      <title>{storePages[slug]} | Quesec Rides</title>
      {slug === 'warranty-policy' && <meta name="description" content="Quesec Rides offers a one-year bicycle frame warranty and free replacement for verified courier damage. Learn how to claim your warranty." />}
      {slug === 'shipping-policy' && <meta name="description" content="Learn about Quesec Rides shipping across India through Delhivery, estimated delivery times, tracking and free replacement for verified transit damage." />}
    </Head>
    <h1>{storePages[slug]}</h1>
    <Section />
  </main>;
}
