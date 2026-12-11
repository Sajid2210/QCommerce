// Public, audited aggregate figures only. Update from your order records.
// Leave unknown values null; the page displays factual, non-numeric alternatives.
// Count unique verified customers with a completed delivery; count delivered orders
// once per order (exclude cancelled, failed and returned orders); count distinct
// destination cities from those deliveries. Never use registered accounts as orders.
// Set asOf to the date the figures were verified (YYYY-MM-DD).
export const aboutMetrics = {
  verifiedCustomers: 2321,
  deliveredOrders: 3558,
  citiesReached: 1524,
  asOf: null,
};

const countFormat = new Intl.NumberFormat('en-IN');
const isCount = value => Number.isSafeInteger(value) && value > 0;
const formatDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
};

function metric(id, count, label, detail, fallback) {
  return isCount(count)
    ? { id, icon: fallback.countIcon || fallback.icon, value: countFormat.format(count), label, detail, numeric: true }
    : { id, icon: fallback.icon, value: fallback.value, label: fallback.label, detail: fallback.detail, numeric: false };
}

export function getAboutMetrics(data = aboutMetrics) {
  const items = [
    metric('customers', data.verifiedCustomers, 'Verified customers', 'Unique verified customers served', {
      icon: 'people', value: 'India', label: 'Rider community', detail: 'Bicycles and accessories for riders across India',
    }),
    { id: 'experience', icon: 'calendar', value: '2024', label: 'In business since', detail: 'The year our journey began', numeric: true },
    metric('orders', data.deliveredOrders, 'Orders delivered', 'Successfully delivered orders', {
      icon: 'truck', countIcon: 'box', value: 'Delhivery', label: 'Delivery partner', detail: 'Shipping to serviceable locations',
    }),
    metric('cities', data.citiesReached, 'Cities reached', 'Distinct delivery destinations', {
      icon: 'location', value: 'Surat', label: 'Our home in India', detail: 'Based in Gujarat',
    }),
  ];
  const hasCounts = [data.verifiedCustomers, data.deliveredOrders, data.citiesReached].some(isCount);
  return { items, updatedLabel: hasCounts ? formatDate(data.asOf) : null };
}
