# Customize and operate your café

In **Settings → Business details → Link preview**, set the title and description used when sharing café links in chat apps. Empty fields fall back to the business name and subtitle. The server includes Open Graph and Twitter metadata in the initial HTML, including invitation pages, without exposing order details or private link fragments. Saving takes effect on the next page request; chat apps may retain their own cached preview. Browser tabs still distinguish administration from operations.

## Product quantity limits

In **Products → Edit product → Order restrictions**, configure the permitted order methods, quantity limits and ordering periods together. Optionally set a maximum per product and order. The count combines every configuration, note and basket position, including accepted additions to a running order. Declined additions do not consume the allowance. Existing products remain unlimited unless configured.

With **Order methods** enabled, turn on **Separate limits by order method** for independent For here and Takeaway limits. A disabled method limit means unlimited for that method; it does not inherit the general cap. Disabling the package restores the general limit and preserves the method settings for later use. Product method restrictions still apply.

A product with only one permitted order method uses one visible quantity limit. Switching from two methods to one preserves the selected method's active allowance as that general limit; separate method controls disappear. Re-enabling both methods leaves the simplified limit active until separate limits are explicitly enabled again.

Guest checkout explains unavailable methods or excessive quantities and keeps the basket editable. POS checks the selected method and shows a notice when a method change makes the basket exceed its allowance. The server independently validates checkout, replacement edits and additions. Existing confirmed orders and idempotent retries are preserved; changing limits does not rewrite a confirmed order.

## Business identity and presentation

Use **Settings → Business details** for the name, subtitle, address, contact information and two independent logo uploads. SVGs are parsed and reduced to static SVG elements; scripts, embedded HTML, external resources and entities are removed or rejected. PNG, JPEG and WebP are also accepted, up to 2 MiB. Product photography remains raster-only.

When set, the small logo is also used as the browser favicon in guest, admin and operations interfaces. Removing it restores the default icon. Guest/admin footers show a linked nightmind.dev copyright with the current year.

**Appearance** controls the common accent colour, including staff navigation. Button text adapts to the colour for contrast. Separate guest/POS sections configure columns, spacing, text size, product images/descriptions, search and category filters. Guest settings also cover welcome text, list/grid layout, card style, background and image shape; POS settings add compact navigation, category colours, prices and a header clock. Large-screen column counts adapt down on smaller screens, and touch targets keep their minimum size. Each section has an independent reset.

Products without photos use gradients blending their category colour with the theme accent and the small business logo when configured. No full-logo fallback is used for product placeholders. **Receipts** controls the selected logo, paper width, logo/font sizes, alignment, dividers, header/footer text, business fields, modifiers, notes, prices, source and tracking link. The preview uses the same renderer as actual confirmations. Browser print settings still determine physical paper and printer output.

**Pickup display** controls the title, subtitle, footer, background, split/ready-only layout, maximum columns, number size, clock and highlight duration. The header shows the configured logo, falling back to the business name when no logo is enabled. The layout adapts to portrait and large screens. Read-only displays use single-use pairing links. Optional motion inside the preparation and ready panels shows that the display is running and respects reduced-motion preferences. Enable language rotation, choose German/English and a 5–120 second interval. System text fades completely out before the next language fades in; custom title, subtitle and footer have separate English fields, falling back to the original custom text if empty.

## Opening hours and acceptance

**Settings → Appearance** uses separate Theme, Guest ordering interface, Guest placeholders and POS tabs. Placeholder settings cover the empty basket, invitation prompt, invalid invitation, empty search and ordering pause: German/English heading and text, symbol, alignment and soft/outlined/minimal style. Empty text hides that element; missing English copy uses the German copy. The save bar remains available while scrolling and saves all settings tabs.

**Settings → Feature packages** contains optional workflows. **Prices** enables menu prices, totals and receipt pricing without collecting payments. Existing price preferences and stored prices remain intact when switching the package off; completed orders keep their pricing snapshot.

**Order methods** asks guests to choose **For here** or **To take away** at checkout; POS staff use the segmented control above the basket heading. The choice is required by the server while the package is enabled and is saved with the order, including uncertain checkout retries. Tickets, tracking, receipts and history show it. Existing orders retain their choice after disabling the package; additions inherit the original order's method.

Package controls and direct catalog availability/Signature Picks controls are switches. Product cards have a right-click context menu for duplication, archiving/restoration and confirmed deletion; Shift+F10 also opens it from the keyboard. Duplicates receive a new product identity and fresh option/group IDs while retaining their configuration. Highlights have a separate product-editor tab.

Products and categories have independent **Ordering periods**. No periods means unrestricted availability. When both define periods, both must match. These rules use the business timezone, support midnight/week boundaries and reject overlaps. Guests, edits and additions remain restricted to these periods, including carts created before a window ended. POS staff can submit an exception after explicitly confirming the affected products. This confirmation is separate from confirming paused guest ordering. Manual unavailability, archived products and unavailable options cannot be overridden.

During a guest-ordering pause, POS shows a notice and requires an extra confirmation before submitting. If the pause begins between browsing and checkout, the server requests confirmation as well. Ambiguous submissions retain the original confirmation, body and idempotency key for safe retries.

Enable **Pickup display → Outside opening hours** to show a pause notice whenever effective guest ordering is closed, including manual pauses. The notice uses the main display area without active orders and an information area above tickets while orders remain active. Pending orders count as active even though they are not yet shown as preparation tickets. German and English copy are configurable and participate in language rotation.

## Product presentation and images

Mark **Signature Picks** beside availability to feature a product in the guest menu's spotlight section. The section follows the current category and search, stays hidden without matching picks, and leaves each product in its normal category as well. **New**, **Bestseller** and **Limited** badges can be combined independently. Under **Appearance → Guest ordering interface**, configure the spotlight's bilingual heading/text, colour, background/border style, horizontal or grid layout, compact/regular cards, maximum products, images, descriptions, highlight badges and symbol. A live preview uses the same component as the guest menu; a single featured product keeps its compact size.

**Appearance → Guest placeholders → Closed category** controls the closed-category heading, explanation, symbol, style and alignment in German and English. Its opening countdown can be enabled independently. Product dietary tags appear over images, or in the card body when images are hidden.

The **Prices** feature package contains the currency setting. With Prices disabled, guest checkout shows neither free-of-charge nor payment copy.

Product and category editors offer permanent deletion. A non-empty category lists all affected products and requires the additional cascade checkbox. Confirmation is checked against current product IDs and versions, so newly added or changed products cannot be deleted by an older dialog. Existing orders and receipts retain their saved details. In the product editor, drag group/option handles with a mouse or touch; keyboard users can press Space to pick up a handle, use arrow keys to move it, then Space to drop or Escape to cancel. Reordering preserves option IDs and defaults.

**Product tags** offers Gluten-free, Lactose-free, Alcohol-free, Contains quinine, Vegetarian, Vegan, Spicy and Organic. Choose the applicable tags on the product and/or its options. Product details combine the product's tags with selected options, without inferring claims from a recipe. The earlier allergen/additive editor is no longer shown; historical stored declarations remain compatible.

Product photos accept PNG, JPEG and WebP up to **15 MiB**; logo uploads retain their 2 MiB limit. The built-in [react-easy-crop](https://github.com/ValentinH/react-easy-crop) editor supports drag, touch zoom, a zoom slider and 4:3, 1:1 or 16:9 crops. The server validates raster files and uses sharp to create an optimized WebP, keeping the original for **Adjust image focus**. Save the product after choosing its image.

Outside a product's ordering periods, tapping its muted card explains both product and category windows. Selecting a closed category displays a countdown until its next opening. Dates use the venue timezone and cover overnight and daylight-saving transitions.

## Connection recovery

Health probes are single-flight with at least ten seconds between attempts. Established API traffic postpones quiet heartbeats; startup failures and browser focus changes cannot create a burst of probes. A sustained outage blurs the current screen. Guest/admin pages center the cached application loading animation and readable status text directly over that backdrop, stop automatic API/socket reconnection after two minutes of uninterrupted failure and offer a page reload. POS reconnection continues every ten seconds without a deadline. Confirmed recovery before the deadline displays a green animated toast and refreshes the data. Pending checkout retries retain their original idempotency key and body.

## Account settings and dashboard

POS **Account → Account settings** lets every staff member change their own password or PIN after confirming their current password. A password change signs out that user's other sessions while preserving the current session. Administrators retain their separate team-management controls.

Account menus support hover as well as click/touch and keyboard use. The POS dark-mode control sits below **Open administration** and above the language selector, or in the header on narrow screens. It is stored on the signed-in user, rather than in browser preferences, and takes effect again on other devices after loading that account. Staff screens, forms and status surfaces adapt; pickup-display branding uses its separate appearance settings.

The dashboard shows today's orders and collections, current workload and overdue preparations, measured average preparation time, guest/POS distribution, popular products and the past seven days. Venue-local day boundaries apply. With Prices enabled it also shows order value in the configured currency; this is not payment reporting. Cancelled and declined orders do not count toward popular products or order value.

## Acceptance policies

Choose the schedule mode in **Settings → Order acceptance**. Each rule has one weekday or a day group, a start/end time and its own automatic/manual/closed mode. Add adjacent rules for different modes during the same day, for example Monday–Friday 09:00–12:00 automatic and 12:00–18:00 manual. The fallback outside all rules can be manual, automatic or closed.

Times use the configured business timezone. A period ending before it starts continues into the following day. Overlapping rules, including collisions after midnight and across Sunday/Monday, are rejected. Turning guest ordering off overrides all rules. The opening-hours chip beside the guest language selector opens periods sorted Monday to Sunday and then by start time.

## Menu organization and prices

Expand **Products → Categories** to drag categories into menu order. Handles also support Space, arrow keys and Space to confirm. Changes are saved atomically; refresh a stale catalog before retrying. New categories append to the current order. Category editing offers 24 pastel colours.

Guest category buttons wrap on desktop. Small screens use a button showing the current category and open a touch-friendly category chooser.

Product and option prices accept either a comma or a dot as decimal separator. Focusing a price selects its current value for replacement; formatting happens when leaving the field. Option adjustments also accept a leading minus sign or the ± button. Prices remain stored in currency minor units.

License buttons open the full project terms and third-party notices inside the app. In POS, use the account menu. Public interfaces do not link to the source archive. Returning from tracking or selecting a saved active order uses the current tab.

## Staff and order handling

**History** supports pickup-code/order-number/product search, status, source, order-method and date filters. Apply filters explicitly, choose 10/25/50/100 entries per page and navigate by page number. Date boundaries use the business timezone. A page sequence keeps its newest-order boundary until filters change or Refresh is used, so incoming orders do not shift existing pages.

Set an optional unique six-digit PIN per account under **Team**. PINs are stored as Argon2id hashes; login attempts are limited by address, with a persistent lock after repeated failures. Password login remains available. Usernames accept Unicode letters and are normalized for case-insensitive login, including umlauts.

**Orders** accepts/rejects pending requests and shows the status, cancellation, receipt and private tracking actions for other active orders. **Kitchen** advances preparation and collection, and can cancel preparation orders. Tickets normally follow their arrival sequence. Near-due tickets (the final 20%, at least 5 and at most 60 seconds) and overdue tickets get priority; within those urgency groups the earliest deadline leads. The additional queue is optional. The kitchen badge counts accepted, preparing and ready orders; the orders badge counts requests awaiting acceptance.

Set a target service time under **Settings → Preparation estimates**. New orders receive an estimate based on this base time, batched quantities, product variety, selected options, notes and the number of orders awaiting/preparing. Repeated items share work instead of multiplying a product duration. Ready orders do not add preparation load. The estimate is recalculated after a guest edit and at the actual start of preparation, then stays stable. Accepting an addition extends the estimate for the extra work. It is a heuristic, not a completion guarantee. Product durations are no longer configured; historical order estimates are preserved.

Staff tickets count down in MM:SS, pulse amber in the final 20% (at least 5, at most 60 seconds), then red when overdue. Guest tracking shows approximate minutes. Its ring slows towards the end and continues near 10% while preparation is still running; it never marks an order complete automatically.

Drag menu cards by their handle to change their order, using a mouse or touch. Focus a handle and use arrow keys for keyboard reordering. Changes are saved atomically; stale grids must refresh before overwriting another device's changes. Use the catalog search, category/status filters and product editor to manage the menu. The editor separates product details from option groups. Options have independent availability and optional defaults. Unavailable options cannot be selected or submitted; re-enable them in the editor or the POS availability mode using the options button on a product card. History loads 30 records initially and fetches older records as you scroll or select **Load more orders**.

Audio is enabled by default. Browsers may require the first click/touch/key press before allowing sound; the speaker control shows the unlock state and can mute audio. Arrival, edits, acceptance, preparation, cancellation and rejection have distinct staff sounds. Ready/collected transitions are quiet on staff screens. A near-due order sounds once; an overdue order sounds every 25 seconds until it leaves preparation. New/changed order toasts dismiss after four seconds, including when they have an action button. Guest tracking has its own sound control: ready-for-pickup reminders repeat every 25 seconds and stop when the order is closed. New/updated tickets are highlighted visually. Reduced-motion preferences turn urgency pulses into static coloured borders.

The speaker preference is stored on the current device/browser and survives reloads and sign-in changes. Muted devices do not initialize audio on startup.

Guest and POS carts combine identical products, selected options and notes into one position. The order of option selection does not matter. Saved drafts are consolidated as well; retries of an uncertain checkout keep their original body and key. Confirmed guest session expiry clears the cart, while connection failures preserve it for recovery.

The POS pickup display can create a one-use pairing link, valid for ten minutes, for another device. Pairing replaces that browser's current session with read-only display access. Fullscreen hides POS navigation; leaving fullscreen restores it. Browser tabs retain the prefixes **Admin Interface** and **Operations**.

PIN login accepts the physical number keys and the on-screen keypad, and submits automatically after six digits. If the server becomes unreachable, every interface shows a blocking reconnect dialog and preserves its current input. Health checks recover automatically within the interface's retry window; failed checkouts keep their original idempotency key for safe retry. The dialog disappearing confirms connectivity, not that an interrupted write succeeded.

## Guest editing and tracking

Guests can change a pending order, and an accepted order that is still in the optional queue. The private tracking URL is sufficient; a guest cookie is not required, and an existing staff session does not prevent editing. Starting editing takes a 60-second server lease renewed every 20 seconds. Staff status actions are blocked while that lease is active. Closing the editor releases it; abandoned leases expire automatically. Once preparation begins, the edit button remains visible and explains why editing has ended. Tracking animations crossfade; ready/collected are green and rejected/cancelled red, independently of the business accent.

The shop remembers up to ten unfinished orders on that browser profile for seven days. Its small active-orders window links back to private tracking pages. **Order again** opens another tab. Clearing browser storage also clears this local list; possession of the tracking URL still grants access to that order.

Revoked invitations disappear from the active list and stop working for both new redemption and existing guest sessions. Existing private tracking URLs remain valid. New invitations can be copied again from the list. Old rc.1 invitations require **Renew and copy link**, because their original random token was deliberately not stored.

## Pickup codes and order numbers

**Settings → Pickup codes** selects numeric or phrase codes. Numeric codes use 1–4 digits and a global prefix. A POS prefix or guest prefix overrides that default; an invitation-specific prefix overrides the guest prefix. An explicit empty prefix means no prefix, while inheriting keeps the parent setting. Counters reset hourly, daily, weekly (Monday) or never, in the business timezone. They wrap to zero without growing another digit and skip codes assigned to active orders.

Phrase mode disables prefixes and offers the supplied 250-city list in German or English. Each phrase is selected once per random round. Phrases still assigned to active orders are excluded, including after a language change. If a round cannot advance without violating those constraints, the server asks you to finish orders or try later.

Every order also has a permanent `YYYYMMDDHHMMSS-[pickup code]` order number, using the business timezone. Allocations are transactional and avoid timestamp/code collisions, even after numeric rollover. The internal archive sequence remains independent. The permanent number appears in history, staff tickets and tracking details; the pickup display shows only the pickup code. Receipt settings control the two identifiers separately. Existing orders retain their pickup labels and receive a permanent identifier during migration.

Invitations have a private management name, optional guest display name, optional pickup prefix and lifetime order count. The display name is used in a time-of-day greeting in the business timezone; leaving it empty hides the greeting. Counts include submitted orders, including later cancellations, and idempotent checkout retries do not increment them again.

## Additions during preparation and guest sessions

Guests can edit the whole order while it awaits acceptance or preparation. Once preparation has started, **Add more** opens an append-only editor: existing items, options and notes remain read-only. New items and their notes become a separate request. Automatic acceptance never applies to additions; an administrator/barista must accept or decline them in Orders or Kitchen. Kitchen-only accounts can see the request and wait for a barista. Readiness is blocked during editing and while a request awaits review. Declining a request preserves the original order and its preparation estimate; acceptance merges the new snapshots and extends the estimate. Cancelling the order also declines pending additions. Only one request can await review at a time.

Guest invitation sessions expire after ten minutes without a click, keypress or order. Background health checks, sockets and catalog refreshes do not renew them. Interaction is shared between tabs; after expiry the invitation must be opened again. Staff and paired display sessions keep their existing lifetime. Private tracking links continue working independently of the guest session.

## Discounts and order methods

Under **Feature packages → Prices**, enable **POS discounts** to reveal the percent icon above the POS order note. Choose the entire order or a single configured basket position, then a percentage or fixed monetary deduction with an optional description. The editor supports removing a discount. Position discounts apply to that position’s total quantity; a fixed position deduction is not multiplied by quantity. Identical configurations still merge into one position.

Under **Order methods**, optionally enable an automatic takeaway percentage. This requires both Order methods and Prices; manual POS discounts are independent. The server applies position deductions first, then the takeaway percentage, then the manual order deduction, rounding each percentage in currency minor units and capping deductions at the remaining amount. Receipts and tracking itemize deductions. Stored orders retain the original takeaway policy when settings change; accepted additions are repriced with that saved policy. Guests cannot grant manual discounts. Internally percentages use integer hundredths of a percent (1000 = 10%).

Product details and individual options offer **Available for → Both order methods / For here only / Takeaway only** while the methods package is enabled. Guests choose their method at review; incompatible choices must be corrected before submission. Staff see restriction hints in the product popup. Restrictions are checked by the server, including guest edits and additions, and cannot be bypassed by confirming a time-window exception. Pending guest orders may change their method while editing; conflicting items must be removed or the method changed back. Quantities are revalidated and takeaway discounts recalculated. Once accepted, edits and additions retain the original method. Disabling the package suspends restrictions without deleting them.

Options accept signed price adjustments, including a deduction for a reusable cup. A product’s configured price plus its selected adjustments has a minimum of zero.

Cancellation/rejection dialogs offer optional presets and free text. Leaving both empty stores and displays no reason. The uncollected preset is available only for ready orders. Reasons become part of the order history and appear in private tracking and receipts.

## Guest discovery and tracker appearance

Property filters are a collapsed accordion by default. Combined selections require a feasible option configuration that satisfies all chosen properties within each group’s selection limits. Unavailable options are excluded. Explicit product properties remain solid chips; properties achievable through available options use dashed “possible” chips. Filtering does not automatically select an option: guests still choose their configuration in the product details.

**Appearance → Guest ordering interface** includes bilingual menu heading, morning/day/evening greetings, saved-basket hint and checkout heading/text. Greetings replace `{name}` with the invitation display name. Empty copy hides the text; English uses its German counterpart if left empty.

**Appearance → Order tracker** configures bilingual headings/descriptions for every status, shared hint and action text, animation size, text size, background and card style. Toggle status art, estimated progress/time, status steps, details, permanent order number, history and receipt/new-order actions. A live status preview uses the same animation renderer as actual tracking. Functional editing/sound controls and cancellation reasons remain available. Semantic green/red status colours retain their meaning. History is hidden by default.

Receipt printing and additional tax controls are labelled **Coming soon**; they cannot be enabled yet.

## Resolving method conflicts and controlling guest ordering

Guest **Review order** stays available even if a cart is closed, unavailable or contains incompatible methods. Review chooses the only common method automatically and explains disabled alternatives. With no common method, guests can edit a position’s options or remove it directly, then continue with the same basket. Closing/reopening review does not discard anything. Optional option groups offer Clear selection, including single-choice groups. Product details remain unrestricted by a previous method choice; checkout computes the intersection of the actual selections.

POS menu and basket positions use violet for method conflicts, separately from red manual unavailability and amber ordering periods. Adding a product or choosing an option that needs another method offers Cancel/Change order method. Existing basket positions are rechecked and highlighted; an explanation above Submit identifies conflicting positions. Changing methods never silently removes basket items. Inside a new product configuration, incompatible selected options are cleared when switching for a new option; required groups must be selected again.

A product with one allowed method passes it to every option, so option method dropdowns are hidden. Saving such a product removes redundant option restrictions. Legacy contradictory option metadata is ignored in favour of the product restriction. Returning a product to both methods makes option method controls available again.

Image property chips show circular icons until image hover or keyboard focus. Touch devices retain the icons and display a legend beneath the product list. Dashed borders still indicate optional properties; product details and option/editor previews show full labels. Image rows keep a visible gap.

**Operations → Controls** (German: **Betrieb**) sits below Pickup display for administrators/baristas. Its **Accept new guest orders** switch controls the same manual pause as administration, without changing opening hours or automatic acceptance. Enabling the switch does not open a scheduled closed period. Existing orders continue; paused POS submissions retain their separate confirmation. Kitchen and paired-display accounts cannot change this setting.

With receipt status enabled, on-screen receipts display the current status. Printed copies show it only for collected, cancelled or declined orders.

## Guest checkout presentation

Guest basket positions and review rows use edit/trash icons with accessible names and tooltips. Quantity controls have separate decrease/increase labels. Unsupported method explanations name For here or To take away; native radio semantics remain available beneath the animated selection cards.

Image property labels are measured before expansion, keep a fixed height and reveal through clipping rather than rewrapping while growing. Position changes precede label expansion; reduced-motion preferences remove transitions. Highlight rows retain a visible gap. On touch devices, the property legend sits below the product list.

After a confirmed guest submission, a short full-screen coffee/check sequence shows the pickup code, then opens live tracking after the configured duration (three seconds by default). Continue to live status or Escape skips it. Reduced motion uses a static confirmation and a shorter delay. The order and private tracking link are stored before the sequence, and refreshing cannot resubmit that order. No extra audio is played.

Both private-link and staff receipt pages refresh on order events, reconnect and fallback polling. Current receipt settings also refresh live. Print status rules still apply: only configured collected/cancelled/declined status labels appear on paper.

## Display package and acceptance deadline

**Settings → Feature packages → Pickup display** controls the shared pickup screen. It starts disabled on new installations; existing installations retain their saved setting. Its Configure button opens the display settings, grouped under Feature packages in the settings navigation. Disabling it hides the POS destination and settings tab, closes display sockets, and deletes paired sessions and pending pairing links. Enabling it again requires fresh pairing. Staff cannot bypass this through a direct display URL.

**Order acceptance → Automatically decline unanswered orders** sets a deadline from 1 to 1440 minutes after submission; disabled means no deadline. Only pending requests qualify. The server checks every five seconds and at startup, records a localized reason and broadcasts the rejection. Accepted/preparing/ready orders continue normally. An active guest edit is allowed to finish or its existing lease to expire before automatic rejection.

## Checkout confirmation

**Appearance → Order tracker → Order confirmation** offers Coffee ritual, Stamped ticket and Little celebration. The sequence can be disabled or configured with a two-to-eight-second duration, dark/warm-white/theme background, optional branding and pickup code, and separate German/English heading, text and continue-button labels. Preview runs the selected variant. Continue or Escape skips the sequence. Reduced motion uses a short static confirmation. The overlay stays mounted across navigation and fades out over the loaded tracker; a bounded fallback still reveals tracking errors when loading fails.

Product highlights sit bottom-left in the image (or above the title when images are disabled). Method chips remain in product details and the basket. Signature Picks exclude products outside their ordering periods and unavailable products. Caffeine-free is a first-class property for products, options and guest filters.

Live catalog changes show a review prompt in guest and POS baskets. Updating is explicit: unavailable/deleted/archived products and unavailable options are removed, retained positions keep their notes and quantities, and remaining required choices can be corrected before submission. Ambiguous submissions retain the original retry body.

## Guest category and image overlays

The All category uses a neutral blue-grey tone and a layers icon. Category buttons retain their category colour, show an outline when selected and intensify on hover/selection. Text contrast follows each shade; the selection is also exposed to assistive technology.

Image overlays are ordered explicitly: photo/gradient and property icons, the grey availability veil, a subtle dark lower gradient, then readable highlight/status badges. Both manually unavailable and time-closed products keep their property icons compact, including during hover and keyboard focus.

Contains alcohol is an opt-in product/option property with its own identifier and wine-glass icon. Existing Alcohol-free declarations are removed from the live menu during migration, with a product-version update so open baskets require review. They are never inverted into an alcohol claim. Historical receipts/tracking keep the original declaration.

## Persistent administration workspace

The administration header stays visible while browsing. In Settings, the form content scrolls independently; section navigation and save controls stay in view. Narrow screens use a horizontal section strip. Switching sections resets the form scroll position without discarding unsaved values. Feature-package cards group status, primary switches, dependencies and coming-soon settings.

When automatic rejection is enabled, pending POS tickets show the acceptance countdown instead of elapsed age. The warning window is the final 20% of the deadline, capped at 60 seconds; the final five seconds are critical. Amber/red ticket pulses and separate one-shot warning/critical sounds draw attention. Muting and reduced-motion preferences still apply. Guest editing defers the sounds until staff can act; after the deadline the server rejects the request when its editing lease permits it. Disabling the policy restores elapsed age. Preparation timing and recurring preparation-overdue sounds remain independent.

## Application branding

The Duckling POS mark is distinct from venue branding. Favicons use the small venue logo, with the application mark as fallback. The POS uses the small logo or the app mark; administration uses the full logo or the app mark, retaining a small software credit when a full venue logo is present. The update section also identifies the software. Guest pages and receipts never use application artwork as their visible venue fallback.

The 1.4-second intro starts in a lightweight HTML shell before the staff interface loads, without first revealing the finished logo. Small, fast-start MP4 derivatives play while React/CSS or the Flutter engine initializes. A second, preloaded video takes over when the intro ends and loops for as long as initialization needs. The ready interface appears through a short fade. The intro is not replayed after framework initialization. Reduced motion and playback errors use an embedded static mark. Android bundles animated WebP derivatives so native loading works offline without a video-player dependency.

Administrators can open the POS appearance settings directly from **Controls → POS appearance settings**. Other staff roles do not see this shortcut. The theme toggle sits between the sound control and account menu in the POS header on both tablets and phones.

Original artwork and videos are in `assets/branding`; the 4096-pixel store artwork is retained there without loading it in the application. Run `node scripts/branding.mjs` after changing the logo to regenerate launcher and web icons and copy runtime assets. Use `node scripts/branding.mjs --animations` with FFmpeg installed when changing the MP4s. Commit the originals and generated runtime assets together.
