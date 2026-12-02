const enabled = () => Boolean(process.env.META_PIXEL_ID && process.env.META_CAPI_ACCESS_TOKEN);

export function metaContext(req, tracking) {
  if (!enabled() || req.headers['sec-gpc'] === '1' || !tracking ||
      !/^[a-f0-9-]{36}$/i.test(tracking.id || '') || typeof tracking.path !== 'string' ||
      !/^\/(?!\/)[\w/%.,~+-]{0,500}$/.test(tracking.path)) return null;
  const user = {client_user_agent: (req.headers['user-agent'] || '').slice(0, 512)};
  for (const name of ['fbp', 'fbc']) {
    const value = (req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)_' + name + '=([^;]+)'))?.[1];
    if (value && /^fb\.\d+\.\d+\.[\w.-]{1,480}$/.test(value)) user[name] = value;
  }
  const origin = process.env.CHECKOUT_PUBLIC_ORIGIN || 'https://quesecrides.com';
  return {id: tracking.id, url: origin.replace(/\/$/, '') + tracking.path, user};
}

export async function queueMetaEvent(sql, context, name, lines, value, orderId) {
  if (!context || !lines.length) return;
  const contents = lines.map(line => ({id: String(line.id), quantity: line.quantity, item_price: line.unitPrice}));
  const data = {content_type: 'product', currency: 'INR', value};
  const categories=[...new Set(lines.map(l=>l.category).filter(Boolean))];
  if(categories.length)data.category_keys='|'+categories.join('|')+'|';
  if (name === 'ViewContent') data.content_ids = contents.map(item => item.id);
  else data.contents = contents;
  if (name === 'InitiateCheckout') data.num_items = contents.reduce((sum, item) => sum + item.quantity, 0);
  if (orderId) data.order_id = orderId;
  const id = orderId || context.id;
  const event = {event_name: name, event_id: id, event_time: Math.floor(Date.now()/1000),
    action_source: 'website', event_source_url: context.url, user_data: context.user, custom_data: data};
  await sql('INSERT INTO meta_event_queue(id,payload,next_attempt) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING',
    [id, JSON.stringify(event), Date.now()]);
}

export async function dispatchMetaEvents(db) {
  if (!enabled()) return;
  const now = Date.now();
  const due = await db.sql('SELECT id FROM meta_event_queue WHERE next_attempt<=? ORDER BY next_attempt LIMIT 40', [now]);
  for (const {id} of due) {
    const [row] = await db.sql('UPDATE meta_event_queue SET attempts=attempts+1,next_attempt=? WHERE id=? AND next_attempt<=? RETURNING payload,attempts',
      [Date.now()+60000, id, now]);
    if (!row) continue;
    const event = JSON.parse(row.payload);
    if (Date.now()/1000 - event.event_time < 7*86400) {
      try {
        const payload = {data: [event]};
        if (process.env.META_TEST_EVENT_CODE) payload.test_event_code = process.env.META_TEST_EVENT_CODE;
        const response = await fetch('https://graph.facebook.com/v27.0/' + process.env.META_PIXEL_ID + '/events', {
          method: 'POST', signal: AbortSignal.timeout(5000),
          headers: {'Content-Type':'application/json', Authorization:'Bearer ' + process.env.META_CAPI_ACCESS_TOKEN},
          body: JSON.stringify(payload)
        });
        if (!response.ok || (await response.json()).events_received !== 1) throw new Error('Event rejected');
      } catch {
        console.warn('Meta event delivery pending', event.event_name, row.attempts);
        await db.sql('UPDATE meta_event_queue SET next_attempt=? WHERE id=? AND attempts=?',
          [Date.now()+Math.min(3600000, 15000*2**Math.min(row.attempts,8)), id, row.attempts]);
        continue;
      }
    }
    await db.sql('DELETE FROM meta_event_queue WHERE id=?', [id]);
  }
}

export function startMetaEvents(db) {
  let active;
  const tick = () => {
    active ??= dispatchMetaEvents(db).catch(() => console.warn('Meta event queue unavailable')).finally(() => { active = null; });
  };
  const timer = setInterval(tick, 5000);
  timer.unref();
  return async () => { clearInterval(timer); await active; };
}
