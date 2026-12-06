function sample(products, limit, alwaysShuffle = false) {
  const pool = products.slice();
  if (alwaysShuffle || pool.length > limit) {
    for (let i = 0; i < Math.min(limit, pool.length); i++) {
      const j = i + Math.floor(Math.random() * (pool.length - i));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
  }
  return pool.slice(0, limit);
}

function balancedShelf(products, groupByProduct) {
  const buckets = new Map();
  for (const p of products) {
    const key = groupByProduct.get(p.id) ?? (!p.seriesId && p.type
      ? JSON.stringify([p.categoryId, p.type]) : p.id);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(p.id);
  }
  let remaining = [...buckets.values()];
  const picks = [];
  while (picks.length < 5 && remaining.length) {
    // Draw once from each group before giving a group another slot.
    for (const bucket of sample(remaining, 5 - picks.length, true)) {
      const index = Math.floor(Math.random() * bucket.length);
      picks.push(bucket[index]);
      bucket[index] = bucket[bucket.length - 1];
      bucket.pop();
    }
    remaining = remaining.filter(bucket => bucket.length);
  }
  return picks;
}

export function homeShelves(products, content) {
  const groupByProduct = new Map();
  for (const group of content.groups || []) {
    for (const id of group.ids) groupByProduct.set(id, group);
  }
  const byCategory = new Map();
  for (const product of products) {
    if (!byCategory.has(product.categoryId)) byCategory.set(product.categoryId, []);
    byCategory.get(product.categoryId).push(product);
  }
  const shelves = {};
  for (const flag of ['featured','bestSeller']) {
    shelves[flag] = [...byCategory.values()].flatMap(pool =>
      balancedShelf(pool.filter(p => p[flag]), groupByProduct));
  }
  for (const category of content.categories.filter(c => c.homeSlider)) {
    const pool = content.categories.filter(c => c.id === category.id || c.parent === category.id)
      .flatMap(c => byCategory.get(c.id) || []);
    shelves['category-' + category.id] = balancedShelf(pool, groupByProduct);
  }
  return shelves;
}

export function relatedShelf(products, current) {
  const others = products.filter(p => p.id !== current.id);
  const same = sample(others.filter(p => p.categoryId === current.categoryId), 5, true);
  const rest = sample(others.filter(p => p.categoryId !== current.categoryId), 5 - same.length, true);
  return [...same, ...rest].map(p => p.id);
}
