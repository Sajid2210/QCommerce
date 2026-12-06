import Head from 'next/head';
import { Hero, Featured, Categories } from '../components/HomeShelves';
import { useStore } from '../components/Storefront';
import HomeInfo from '../components/HomeInfo';
import { storeProps } from '../lib/store-props';
import {homeShelves} from '../lib/shelves.mjs';
export async function getServerSideProps(context) {
  const result = await storeProps(context);
  const {products, content} = result.props;
  if (content) result.props.shelves = homeShelves(products, content);
  return result;
}
export default function Home({ content }) {
  const { show } = useStore();
  function openInfo(e) {
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;
    const id = link.hash.slice(1);
    if (id === 'guide') {
      e.preventDefault();
      show('guide');
    }
  }
  return (
    <main onClick={openInfo}>
      <Head>
        <meta name="description" key="description" content="Shop foldable bicycles, dirt bikes and ATVs online in India at Quesec Rides. Compare models, colours and prices for your daily commute or next off-road ride." />
      </Head>
      <Hero banners={content.banners} />
      <Featured id="featured" title="Featured Picks for Your Ride" />
      <Categories content={content}>
        <Featured id="bestSeller" title="Best Seller" />
        {content.categories.filter(c=>c.homeSlider).map(category=>(
          <Featured key={category.id} id={'category-'+category.id} title={category.title} category={category} />
        ))}
      </Categories>
      <HomeInfo blogs={content.blogs.filter(b=>b.featured)} />
    </main>
  );
}
