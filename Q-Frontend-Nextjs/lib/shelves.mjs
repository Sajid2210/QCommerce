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

export function homeShelf(products, flag) {
  const categories = new Map();
  for (const product of products.filter(p => p[flag])) {
    if (!categories.has(product.categoryId)) categories.set(product.categoryId, []);
    categories.get(product.categoryId).push(product);
  }
  return [...categories.values()].flatMap(group => sample(group, 5).map(p => p.id));
}

export function relatedShelf(products, current) {
  const others = products.filter(p => p.id !== current.id);
  const same = sample(others.filter(p => p.categoryId === current.categoryId), 5, true);
  const rest = sample(others.filter(p => p.categoryId !== current.categoryId), 5 - same.length, true);
  return [...same, ...rest].map(p => p.id);
}
