# Quesec storefront

Double-click the workspace Start-Q-Backend.cmd to run Q-Backend-Nodejs on port 3000. Start-Q-Frontend.cmd can also start both services. In this folder, use Node.js 22.13 or newer and run:

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:3001. For a production preview use `npm run build` followed by `npm start`. Set `STORE_ORIGIN` before building and running if the commerce server uses another origin.

For Google Analytics, set `NEXT_PUBLIC_GA_MEASUREMENT_ID` to the storefront web stream's `G-` ID in the frontend production build environment (`.env.production.local` on the deployment server). Rebuild and deploy the storefront, then visit a product page and check for `page_view` and `view_item` in GA4 Realtime. Leave the variable unset for previews that should not send analytics.

Next.js serves the homepage, /catalog, /bikes, /bikes/<category>-bikes, /accessories the product URLs under both collections, /cart and /checkout. Other storefront pages and /api requests pass through to the commerce server. Prices and stock come from its live catalog. Cart, saved-address and COD requests keep their guest cookie on the storefront host.

Wishlist data uses the original quesec.saved localStorage key. Browser storage is origin-specific. At cutover, serve Next.js at the original storefront origin and move the commerce server to a separate internal origin. The preview on port 3001 has its own wishlist and sessionStorage.
