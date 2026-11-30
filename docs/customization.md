# Customize and operate your café

## Business identity and presentation

Use **Settings → Business details** for the name, subtitle, address, contact information and two independent logo uploads. SVGs are parsed and reduced to static SVG elements; scripts, embedded HTML, external resources and entities are removed or rejected. PNG, JPEG and WebP are also accepted, up to 2 MiB. Product photography remains raster-only.

**Appearance** controls the common accent colour. Button text adapts to the colour for contrast. **Receipts** controls the selected logo, paper width, logo/font sizes, alignment, dividers, header/footer text, business fields, modifiers, notes, prices, source and tracking link. The preview uses the same renderer as actual confirmations. Browser print settings still determine physical paper and printer output.

**Pickup display** controls the title, subtitle, footer, background, split/ready-only layout, maximum columns, number size, clock and highlight duration. The layout adapts to portrait and large screens. Read-only displays use single-use pairing links.

## Opening hours and acceptance

Choose the schedule mode in **Settings → Order acceptance**. Each rule has one weekday or a day group, a start/end time and its own automatic/manual/closed mode. Add adjacent rules for different modes during the same day, for example Monday–Friday 09:00–12:00 automatic and 12:00–18:00 manual. The fallback outside all rules can be manual, automatic or closed.

Times use the configured business timezone. A period ending before it starts continues into the following day. Overlapping rules, including collisions after midnight and across Sunday/Monday, are rejected. Turning guest ordering off overrides all rules. The guest footer opens the public opening-hours overview.

## Staff and order handling

Set an optional unique six-digit PIN per account under **Team**. PINs are stored as Argon2id hashes; login attempts are limited by address, with a persistent lock after repeated failures. Password login remains available. Usernames accept Unicode letters and are normalized for case-insensitive login, including umlauts.

**Orders** accepts/rejects pending requests and shows the status, cancellation, receipt and private tracking actions for other active orders. **Kitchen** advances preparation and collection, and can cancel preparation orders. The additional queue is optional. The kitchen badge counts accepted, preparing and ready orders; the orders badge counts requests awaiting acceptance.

Products can have a preparation duration in seconds. The estimate is the sum of quantity × duration for all positions with a duration; unspecified positions contribute zero. Values are frozen in the order snapshot and recalculated when the guest edits it. These estimates are approximate and do not model parallel work or waiting behind other orders. The timer starts on actual preparation, including automatic/POS acceptance when the separate queue is disabled. During preparation, timed tickets count down, pulse amber in the final 20% (at least 5, at most 60 seconds), then pulse red after the estimate. Other tickets retain an elapsed MM:SS timer. The tracker shows a circular remaining-time indicator only when an estimate exists. It never automatically completes an order.

Drag menu cards by their handle to change their order, using a mouse or touch. Focus a handle and use arrow keys for keyboard reordering. Changes are saved atomically; stale grids must refresh before overwriting another device's changes. Option groups may have zero or more default-active options, up to their maximum. Guests and POS can change those selections. History loads 30 records initially and fetches older records as you scroll or select **Load more orders**.

Audio is enabled by default. Browsers may require the first click/touch/key press before allowing sound; the speaker control shows the unlock state and can mute audio. Arrival, edits, acceptance, preparation, readiness, collection, cancellation and rejection have distinct tone sequences. New guest orders generate a toast even while the POS is taking another order. New/updated tickets are highlighted visually. Reduced-motion preferences turn urgency pulses into static coloured borders.

The POS pickup display can create a one-use pairing link, valid for ten minutes, for another device. Pairing replaces that browser's current session with read-only display access. Fullscreen hides POS navigation; leaving fullscreen restores it. Browser tabs retain the prefixes **Admin Interface** and **Operations**.

PIN login accepts the physical number keys and the on-screen keypad, and submits automatically after six digits. If the server becomes unreachable, every interface shows a blocking reconnect dialog and preserves its current input. Health checks recover automatically; failed checkouts keep their original idempotency key for safe retry. The dialog disappearing confirms connectivity, not that an interrupted write succeeded.

## Guest editing and tracking

Guests can change a pending order, and an accepted order that is still in the optional queue. The private tracking URL is sufficient; a guest cookie is not required, and an existing staff session does not prevent editing. Starting editing takes a 60-second server lease renewed every 20 seconds. Staff status actions are blocked while that lease is active. Closing the editor releases it; abandoned leases expire automatically. Once preparation begins, the edit button remains visible and explains why editing has ended. Tracking animations crossfade; ready/collected are green and rejected/cancelled red, independently of the business accent.

The shop remembers up to ten unfinished orders on that browser profile for seven days. Its small active-orders window links back to private tracking pages. **Order again** opens another tab. Clearing browser storage also clears this local list; possession of the tracking URL still grants access to that order.

Revoked invitations disappear from the active list and stop working for both new redemption and existing guest sessions. Existing private tracking URLs remain valid. New invitations can be copied again from the list. Old rc.1 invitations require **Renew and copy link**, because their original random token was deliberately not stored.
