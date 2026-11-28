<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Quesec Bikes storefront design

Use Carbon Performance for every new or edited customer-facing screen. The approved reference is Quesec Bikes Frontend Design System AI Handoff v2, design system 1.1 dated 23 November 2026. The shared CSS tokens in `dist/style.css` are the implementation source for components.

- Use carbon #0D1013 for the hero and footer, warm white #F7F7F5 for the canvas, and white cards. Use racing red #C9271C for primary commerce actions, #A91F17 for hover, and #FDEDEC for selected filters. Reuse the existing text, border, price, and semantic state variables.
- Use Barlow Condensed 600/700 for display headings and navigation. Use Manrope 400–700 for product-card titles, prices, body copy, buttons, labels, inputs, tables, and the entire checkout. Load fonts through the shared storefront entry point.
- Use the responsive type scale defined at the root. The hero is 64/68 on desktop and 40/44 on mobile. Product titles on cards are 16/23. PDP headings are 42/46 on desktop and PDP prices are 26/32 on desktop and 24/30 on mobile.
- Keep product listings, detail panels, cart, and checkout light and readable. Use visible keyboard focus, persistent form labels, textual statuses, and generous touch targets. Show actual data from the store API for stock, prices, supported payment methods and orders.
- Keep the customer-facing brand Quesec Bikes. Q-central is the separate admin app. Apply admin visual changes only when explicitly requested.

## Spacing across the project

For every new or edited UI section, reuse the spacing rules of comparable sections on that screen. Check both the gap from the preceding block to the heading and the gap from the heading to its content. Keep equivalent sections on a shared responsive rule so future additions inherit the same spacing.

On product pages, use the existing section spacing of 24px on desktop and 16px on mobile, with 12px between the heading and its content. Other screens follow their own established layout.

Before finishing a UI change, inspect the affected section together with its neighbors at desktop and phone widths, including expanded content when applicable. Report any visual check that could not be completed.

## Internal project vocabulary

Velora is Vikas's private shorthand for the animated "Featured Picks for Your Ride" product carousel directly below the Quesec Bikes hero. It shows two featured cards on desktop and one on mobile, with faded side previews, category filters, swipe, arrows and dots. Use the name only in project conversations and internal notes. The storefront label is "Featured Picks for Your Ride".

Reuse the shared Velora productCard renderer for every storefront product listing, including search, category grids and carousels. Subcategory URLs use /<category-slug>/<subcategory-slug>.
