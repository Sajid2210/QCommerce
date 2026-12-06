import test from 'node:test';
import assert from 'node:assert/strict';
import { homeShelves } from './shelves.mjs';

test('homepage shelves balance eligible variation groups within each category', () => {
  const products = Array.from({length:17}, (_,id) => ({
    id, categoryId:id<14?'foldable':'electric', seriesId:'series',
    featured:id!==0, bestSeller:id!==1
  }));
  const content = {
    groups:[{ids:products.slice(0,10).map(p=>p.id)}, {ids:[10,11,12,13]}],
    categories:[{id:'bikes',homeSlider:true},{id:'foldable',parent:'bikes',homeSlider:true},
      {id:'electric',parent:'bikes'}, {id:'empty',homeSlider:true}]
  };
  const result = homeShelves(products,content);
  for (const key of ['featured','bestSeller','category-foldable']) {
    const ids = result[key].filter(id=>id<14);
    assert.equal(new Set(ids).size,5);
    assert.equal(ids.length,5);
    assert.ok([2,3].includes(ids.filter(id=>id<10).length));
  }
  assert.ok(!result.featured.includes(0));
  assert.ok(!result.bestSeller.includes(1));
  assert.equal(result.featured.length,8);
  assert.equal(result.bestSeller.length,8);
  // The parent has two groups and three standalone products, one slot each.
  assert.equal(result['category-bikes'].length,5);
  assert.equal(result['category-bikes'].filter(id=>id>=14).length,3);
  assert.deepEqual(result['category-empty'],[]);
  assert.ok(!('category-electric' in result));
});
