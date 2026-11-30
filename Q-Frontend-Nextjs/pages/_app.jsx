import '../styles/store.css';
import { useRouter } from 'next/router';
import { storeSeo } from '../lib/seo.mjs';
import Head from 'next/head';
import { Storefront } from '../components/Storefront';
export default function App({ Component, pageProps }) {
  const seo = storeSeo(useRouter().pathname, pageProps);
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
      <Storefront isProductPage={pageProps.productId != null} content={pageProps.content} products={pageProps.products || []}>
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
