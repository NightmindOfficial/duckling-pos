# Settings and daily use

New installations have an empty menu. Guest ordering, public access and all feature packages start disabled. Set up your products and business details before opening guest ordering. Existing installations retain their saved settings.

## Products and categories

Create a category under **Products** before adding the first product. Categories and products follow their configured menu order. Drag the handles to reorder them; keyboard users can pick up a handle with Space, move it with arrow keys and press Space again to drop it.

Product editing separates basic details, options, highlights and **Order restrictions**. Options can have positive or negative price adjustments, availability switches, default selections and product-property tags. Group minimum/maximum selections are checked before adding the product. Drag groups or their options to reorder them.

Use the availability switches to pause a product or a whole category. Category availability is also available under **POS → Availability → Categories**; pausing a category preserves each product's individual setting. Right-click a product, or use Shift+F10, to duplicate, archive, restore or delete it. Duplicates start unavailable. Deleting a non-empty category requires confirmation that its products will also be deleted. Past orders retain their saved product details.

### Photos, tags and highlights

Product photos accept PNG, JPEG and WebP up to **15 MiB**. The image editor supports crop, focus, touch zoom and 4:3, 1:1 or 16:9 ratios. Without a photo, cards use a category/accent gradient and the small business logo when configured.

Product and option tags include Gluten-free, Lactose-free, Contains alcohol, Contains quinine, Vegetarian, Vegan, Spicy, Organic and Decaf. Guests can filter by these properties, including products that support the property through an available option; those are marked with a dashed “possible” tag. Product details show complete tags. Image tags stay compact until the image is hovered; touch layouts include a legend below product selection. Unavailable cards keep their tags compact and behind the availability overlay.

Enable **Signature Pick** for the guest spotlight. Its size, copy and presentation are configurable under **Appearance → Guest ordering interface**. Picks remain in their normal categories and are omitted from the spotlight while outside their ordering period. **New**, **Bestseller** and **Limited** are independent highlights shown at the lower left of the product image.

### Order restrictions

Products and categories can each have ordering periods. No periods means unrestricted hours; when both define periods, both must match. Rules use the business timezone, can cross midnight/week boundaries and reject overlaps. Closed categories explain their hours and can show an opening countdown. POS staff can override ordering periods after explicitly confirming the affected products; guests cannot.

With **Order methods** enabled, restrict a product to **For here**, **To take away**, or both. A single-method product applies that method to its options, hiding conflicting option-level controls. Otherwise, individual options can have their own method restrictions.

Quantity limits combine every configuration of the same product in an order, including approved additions. A general limit is available for all products. Products supporting both methods can optionally have separate limits by method; a disabled method limit is unlimited. Single-method products use one visible limit. Disabling the methods package restores the general limit while retaining the method-specific configuration.

Guests can always open order review. Incompatible methods are disabled with an explanation; an impossible basket identifies the affected items and offers changes. POS highlights conflicting positions and explains the required correction above Submit. Menu changes require an explicit cart update rather than silently dropping items.

## Guest access and order acceptance

Under **Access**, create personalized invitation links or enable public access without a link. Invitations have an internal name, optional display name and pickup prefix, plus an order count. The display name enables the time-of-day greeting. Copy an active link again when needed; revoked links stop working and are hidden from the active list. Invitation sessions expire after ten minutes without ordering or interaction.

**Settings → Order acceptance** separates public ordering and invitation-link policies. Invitations can share the public rules or use independent rules. Public controls are hidden when public access is disabled. Choose manual acceptance, automatic acceptance or a schedule for each audience.

A schedule rule has a weekday/day group, start/end time and automatic, manual or closed mode. Day groups include Mon–Thu, Mon–Fri, Mon–Sat, Fri–Sun and Sat–Sun. Rules may cross midnight; overlaps are rejected, including week boundaries. Configure automatic, manual or closed behavior outside all rules. Guests view the sorted opening periods through the header chip.

The global **Accept new guest orders** switch pauses both audiences, regardless of schedules. Administrators and baristas can also use it under **POS → Operations controls**. Closed guest ordering hides the cart and prevents additions. Direct POS orders remain possible after a separate confirmation. An uncertain submission keeps its original retry action and payload.

**Automatically decline unanswered orders** sets an optional deadline from 1 to 1440 minutes after submission. Only pending requests qualify; an active guest edit may finish or its lease expire first. POS pending tickets show the countdown and warn visually and audibly before expiry.

## Feature packages

Enable packages under **Settings → Feature packages**, then save. Disabling a package preserves its settings and previously confirmed orders.

| Package                   | Behavior                                                                      |
| ------------------------- | ----------------------------------------------------------------------------- |
| Prices                    | Product prices, currency, totals and receipt pricing; no payment collection   |
| Discounts, under Prices   | Manual position/order discounts and optional automatic order-method discounts |
| Promo codes, under Prices | Multiple configured offers; Manage opens their own settings section           |
| Order methods             | Required for-here/takeaway choice and method-specific restrictions            |
| Pickup display            | Read-only paired room display; Configure opens its own settings section       |
| Receipt printing / Taxes  | Coming-soon placeholders; no integration is enabled                           |

### Promo codes and discounts

Create fixed-amount or percentage codes with a minimum basket value, maximum deduction, redemption limit, date range and optional product/category, invitation or order-method restrictions. Category scopes include future products. Each code can allow or prevent combination with other promo codes. Offer visibility on guest cards and automatic application both default to off.

Guests enter codes below the order note. Advertised product offers can be selected in the configurator, enabled by default when compatible. Category offers appear beside category headings. POS shows product offer indicators and an eligibility-aware code dropdown beside the manual-discount icon. Private or invitation-ineligible offers are not exposed in the guest catalog.

Automatic codes apply first and cannot be removed by guests; manual codes follow in their selected order. A conflicting manual code identifies the offer preventing combination and does not displace an automatic code. Next comes the configured dine-in/takeaway discount, then manual position discounts and the manual order discount. Deductions cannot make totals negative. Minimum basket values use the basket before discounts; product scopes limit which positions receive a reduction.

A code below its minimum or for another order method can stay selected without blocking checkout. The cart shows the missing amount or applicable method. Dormant codes grant no reduction, consume no redemption and do not appear on the receipt. Removing the last POS basket position also clears selected codes.

Submitting reserves a use of each effective code atomically. Cancellation/rejection releases it; collected orders still count. Existing orders retain their offer snapshots when codes change, expire or are deleted. Edits and approved additions recalculate those retained offers and their redemption eligibility. Deleted code names remain reserved. After changing currency, review and save codes before offering them again. Date inputs use the administrator device's timezone and are stored as UTC.

## POS, kitchen and accounts

**New order** records counter orders. Reopen configured basket positions with their edit icon; saving replaces that position and consolidates identical configurations. On phones, configuration uses the full screen. Notes/options scroll, while quantity and confirmation controls remain reachable above the keyboard. Compact cart warnings expand when needed without displacing all product positions.

**Orders** accepts/rejects pending requests and shows status, cancellation, receipt and tracking actions for active orders. **Kitchen** advances preparation and collection. Kitchen accounts cannot accept/reject new guest requests. Tickets normally follow arrival order; near-due and overdue preparation tickets take priority. The optional preparation queue separates accepted orders from preparation.

Cancellation/rejection requires confirmation and can include a preset or free-text reason. Empty reasons are omitted. Test order is available for cancellation; Not collected is available only for ready orders. Staff actions use order versions to protect against competing updates.

Sound starts enabled; the first touch/click/key press unlocks it if browser autoplay is blocked. The POS remembers mute on that device. Incoming/changed orders, cancellations and preparation/acceptance deadlines have distinct alerts. Overdue warnings can repeat; pickup and collection do not play POS sounds. Guests can enable a repeating pickup alert in tracking. Speaker output needs a check on the intended device.

The account menu offers account settings, sign-out and, in native Android, server changes. Staff sessions last 12 hours. PIN sign-in locks that IP for 24 hours after five failed attempts; password sign-in stays available. Native sessions are encrypted and scoped to the selected server. See [Android](android.md) for connection and receipt behavior.

**Operations controls** includes the guest-ordering switch and a keep-display-awake switch. The latter is a device preference, active while the signed-in POS is visible; it is released when leaving the app or signing out. Administrators can open administration and POS appearance settings here. The theme toggle is next to sound and the account menu.

## Preparation, tracking and history

**Settings → Preparation estimates** sets a target service time. Estimates account for volume, complexity, options/notes and active workload, rather than multiplying a product duration by quantity. The observed preparation average is shown as a reference and can be copied into the target. An estimate does not change order status automatically.

Tracking shows approximate remaining minutes and eased progress. The indicator slows near the estimate and retains a small remainder when overdue. Ready/collected are green; declined/cancelled are red. Guests can return to active orders from the menu's floating order control.

Guests may edit pending orders and accepted orders still in the optional queue, including the method when allowed. An edit takes a renewable lease that temporarily blocks staff status changes. During preparation, guests can only request additions; existing items are read-only, and the barista must approve the additions regardless of acceptance policy. Ready is blocked during that request. Declining additions keeps the original order running.

**History** supports pickup/order reference, product text, status, source, method and date filters, with 10/25/50/100 entries per page. Apply filters explicitly. Pages retain a newest-order boundary until filters change or Refresh is used, so incoming orders do not shift existing pages.

## Pickup codes and receipts

**Settings → Pickup codes** chooses numbers or phrases. Numeric codes have 1–4 digits, an optional global prefix and hourly/daily/weekly/no reset. They wrap without adding a digit and skip codes held by active orders. POS and guest defaults can override the global prefix; an invitation can override the guest prefix. Explicitly clearing a prefix removes it; inheritance keeps the parent setting.

Phrase codes use the selected German/English phrase list, avoid duplicate active codes and balance reuse across the list. Prefixes are disabled in this mode. Every order also has a permanent order reference, shown in history, POS details and tracking; the room display only shows the pickup code.

**Settings → Receipts** controls paper width, logo selection/size, pickup-code and order-reference visibility, type sizes, alignment, dividers, business details, modifiers, notes, prices, tracking link and header/footer copy. Long pickup phrases shrink to fit one line. The application logo is never used on receipts. Screen previews update with the order; printed status appears only for collected, cancelled or declined orders when configured. Documents are order confirmations, not payment receipts.

## Branding and appearance

Use **Business details** for the name, subtitle, address, contact and separate full/small logos. SVG, PNG, JPEG and WebP logos are supported up to 2 MiB and can be cropped. SVG uploads are sanitized. The small logo is the favicon and POS mark; the app mark is their fallback. Administration uses the full business logo or app mark. Guest pages and receipts retain venue-only visible branding.

Under **Business details → Link preview**, set the title and description used by chat previews. Empty fields fall back to the business name/subtitle. Changes apply to the next page request; chat apps may cache earlier previews. Browser tabs distinguish Admin Interface and Operations.

**Appearance** uses tabs for theme, guest ordering, placeholders, POS and tracking. Configure accent, typography, spacing, product images, category filters, layouts and guest copy. Guest controls also cover Signature Picks, menu headings, greetings and order-review text. Each section can be reset independently, and the floating save bar saves all tabs.

**Placeholders** covers empty baskets, invitations, invalid links, empty search, ordering pauses, closed categories and 404 pages. Set German/English heading, text, action, symbol, alignment and style; closed categories also offer a countdown. The neutral 404 supports orbit, search and floating motion. Missing pages return HTTP 404. Saved settings are loaded before page content appears, avoiding a flash of default copy.

**Order tracker** controls status copy, animation/text size, colours, background/card style, details, status steps, approximate progress/time, history and receipt/new-order actions. Semantic success/error colours retain their meaning. **Order confirmation** offers Coffee ritual, Stamped ticket and Little celebration with duration, background, branding, pickup code and bilingual copy. It can be disabled or skipped and fades into the loaded tracker. Reduced-motion preferences are respected.

### Pickup display

Enable the package before opening its settings. Configure layout, background, title/subtitle/footer, logos, columns, code size, clock, motion, highlight duration and an outside-opening-hours notice. The header uses either the logo or the business name. The closed notice can fill an idle screen or remain an information area beside active orders.

Create a one-use pairing link in administration or **POS → Pickup display → Pair a display**. Open it within ten minutes on a separate device/browser profile. Fullscreen hides POS navigation. Optional German/English rotation uses a 5–120-second interval and fades the old text out fully before the next language appears. Custom text has separate English fields.

Disabling the package hides its POS/settings destinations and revokes existing display sessions and pairing links. Re-enabling requires fresh pairing. The paired interface remains read-only.

### Application artwork

The Duckling POS intro runs once while the staff interface initializes. A loading loop continues only while needed, then fades into the interface. Standalone loading indicators have no wordmark. Android bundles the animations; reduced-motion and playback-error paths have static fallbacks.

Original assets are in `assets/branding`. Run `node scripts/branding.mjs` after artwork changes; use `--animations` with FFmpeg for new video derivatives. The startup wordmark uses bundled Outfit outlines under the SIL Open Font License, credited in `NOTICE`. Regenerate it with `python scripts/branding/wordmark.py` (fontTools required), then rerun the branding script. No wordmark font is downloaded at runtime.
