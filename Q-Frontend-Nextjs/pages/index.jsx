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
        <title>Quesec Rides | Buy Foldable Cycles &amp; Dirt Bikes ATVs in India</title>
        <meta name="title" content="Buy Foldable Cycles &amp; Dirt Bikes in India | Quesec Rides" />
        <meta property="og:title" content="Buy Foldable Cycles &amp; Dirt Bikes in India | Quesec Rides" />
        <meta name="twitter:title" content="Buy Foldable Cycles &amp; Dirt Bikes in India | Quesec Rides" />
        <meta name="description" key="description" content="Shop foldable bicycles, dirt bikes and ATVs online in India at Quesec Rides. Compare models, colours and prices for your daily commute or next off-road ride." />
        <meta name="keywords" key="keywords" content="Foldable Cycle, Foldable Bicycle, Folding Cycle, Folding Bicycle, Foldable Cycle in India, Buy Foldable Cycle Online, Foldable Cycle Price in India, Folding Bike India, Foldable Gear Cycle, Best Foldable Cycle in India, 26 Inch Foldable Cycle, 21 Gear Foldable Cycle, Foldable Mountain Bike, Foldable Cycle for Adults, Folding MTB Cycle, Dirt Bike, Dirt Bike India, Dirt Bike Price in India, Buy Dirt Bike Online, Mini Dirt Bike, Kids Dirt Bike, 49cc Dirt Bike, 50cc Dirt Bike, Petrol Dirt Bike, Mini Dirt Bike Price in India, Kids Petrol Bike, Dirt Bike for Kids, Off Road Dirt Bike, Mini Petrol Bike, Kids Dirt Bike India, ATV Bike, ATV Bike India, ATV Bike Price in India, Quad Bike, Quad Bike India, Buy ATV Bike Online, Mini ATV Bike, Kids ATV Bike, Petrol ATV Bike, Four Wheeler ATV Bike, Off Road ATV, Quesec Rides, Quesec Bikes, Quesec Cycle, Quesec Foldable Bicycle" />
      </Head>
      <Hero banners={content.banners} />
      <Featured id="featured" title="Featured Picks for Your Ride" />
      <Categories content={content}>
        <Featured id="bestSeller" title="Best Seller" />
      </Categories>
      {content.categories.filter(c=>c.homeSlider).map(category=>(
        <Featured key={category.id} id={'category-'+category.id} title={category.title} category={category} />
      ))}
      <HomeInfo blogs={content.blogs.filter(b=>b.featured)} />
    </main>
  );
}
