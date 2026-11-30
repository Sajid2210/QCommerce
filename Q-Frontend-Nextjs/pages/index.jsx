import { Hero, Featured, Categories } from '../components/HomeShelves';
import { useStore } from '../components/Storefront';
import HomeInfo from '../components/HomeInfo';
import { storeProps } from '../lib/store-props';
export const getServerSideProps = (context) => storeProps(context);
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
      <Hero banners={content.banners} />
      <Featured id="featured" title="Featured Picks for Your Ride" />
      <Categories content={content}>
        <Featured id="bestSeller" title="Best Seller" />
      </Categories>
      <HomeInfo blogs={content.blogs.filter(b=>b.featured)} />
    </main>
  );
}
