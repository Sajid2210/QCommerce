import '../styles/store.css';
import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { storeSeo } from '../lib/seo.mjs';
import {rememberAdClick} from '../lib/meta-events';
import {startGoogleAnalytics} from '../lib/google-analytics.mjs';
import Head from 'next/head';
import { Storefront } from '../components/Storefront';
export default function App({ Component, pageProps }) {
  const router = useRouter();
  const seo = storeSeo(router.pathname, pageProps);
  useEffect(() => {
    startGoogleAnalytics();
    rememberAdClick();
    let previousPath = window.location.pathname;
    function trackPageView() {
      rememberAdClick();
      const path = window.location.pathname;
      if (path === previousPath) return;
      previousPath = path;
      window.fbq?.('track', 'PageView');
    }
    router.events.on('routeChangeComplete', trackPageView);
    return () => router.events.off('routeChangeComplete', trackPageView);
  }, [router.events]);
  return (
    <>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content={seo ? 'index,follow' : 'noindex,follow'} />
        {seo && <link rel="canonical" href={seo.url} />}
        {seo && <script type="application/ld+json" dangerouslySetInnerHTML={{__html:
          JSON.stringify({'@context':'https://schema.org','@graph':seo.nodes}).replace(/</g,'\\u003c')
        }} />}
        <title>Quesec Rides</title>
      </Head>
      <Storefront key={['/cart','/checkout'].includes(router.pathname)?router.pathname:'store'} shelves={pageProps.shelves} purchase={pageProps.purchase} isProductPage={pageProps.productId != null} content={pageProps.content} products={pageProps.products || []}>
        {pageProps.unavailable ? (
          <main className="catalog">
            <h1>Store unavailable</h1>
            <p>Reload the page to try again.</p>
          </main>
        ) : (
          <Component {...pageProps} />
        )}
      </Storefront>
    </>
  );
}
