import { analyticsScript } from '../lib/google-analytics.mjs';
import { Html, Head, Main, NextScript } from 'next/document';
export default function Document() {
  return (
    <Html lang="en-IN">
      <Head>
        {analyticsScript && <script id="google-analytics" dangerouslySetInnerHTML={{ __html: analyticsScript }} />}
        <meta name="theme-color" content="#0D1013" />
        <link rel="preload" href="/fonts/qr-header.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </Head>
      <body>
        <Main />
        <script dangerouslySetInnerHTML={{ __html: `
          !function(f,b,e,v,n,t,s)
          {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
          n.callMethod.apply(n,arguments):n.queue.push(arguments)};
          if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
          n.queue=[];t=b.createElement(e);t.async=!0;t.fetchPriority='low';
          t.src=v;s=b.getElementsByTagName(e)[0];
          s.parentNode.insertBefore(t,s)}(window,document,'script',
          'https://connect.facebook.net/en_US/fbevents.js');
          fbq('init', '1470754998529398');
          fbq('track', 'PageView');
        ` }} />
        <noscript>
          <img height="1" width="1" style={{ display: 'none' }} alt="" src="https://www.facebook.com/tr?id=1470754998529398&ev=PageView&noscript=1" />
        </noscript>
        <NextScript />
      </body>
    </Html>
  );
}
