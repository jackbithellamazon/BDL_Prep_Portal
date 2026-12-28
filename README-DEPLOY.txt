b716 (28 Dec 2026) — v58.7
On top of b715. No SQL.
- PLUB orders stay by supplier. Each row says what the order is for and who else to order from before that product can be built.
- Show parts for: pick a product and see only its parts, by supplier, with how many are ordered.
- Mark ordered opens a tick list: untick what you could not get, or change the amount. What is left stays on the list.
- A row says when an order takes 30 days or more, or costs a lot and little is lost by waiting.

b715 (28 Dec 2026) — v58.6
On top of b714. No SQL.
- PLUB Action centre: Becki's order list sits beside Build & send. Receive deliveries moves underneath, beside Jack's orders. The tiles and buttons on top follow the same order.
- PLUB Action centre: every send and every order is one short row. Press it for the working, press again to close, or Open all. Seven sends show at once on a laptop, it was one.
- An order with no price says so instead of £0.00.

b714 (28 Dec 2026) — v58.5
On top of b713. Four files changed: index.html, js/plub.js, tests/checks.js and this note. No SQL.
- PLUB Planner: sales a day count only the days a product could really be bought. A day is out of stock when Amazon had 0 and nothing sold that day. A day with a sale is always in stock.
- The September and October pace used for gift lines after Christmas now leaves out the days they were sold out (Hot Chocolate Gift Hamper 2.3 to 2.8 a day, Tea & Biscuits 3.6 to 4.2 for September).
- Lines new in October are counted from their first sale, not from a guess at when the box landed.
- 7 to 11 days in stock in the last 30: the sales are no longer shared over all 30 days.

b713 (28 Dec 2026) — v58.4
Push this whole folder on top of what's live. It includes everything in b707 to b712. No SQL.
Live before 31 December: without it the Planner carries Christmas sales into January.
- Prep Sheet: one button per row says the next step (All 4 in, +3 in, Send 5) in place of the plane and the tick. Clicking a number box selects the old number, so typing replaces it. Dates read 11 Aug. No sideways scrolling on a laptop, one toolbar line, no purple or teal.
- Prep Sheet: a sent row no longer clears itself while Amazon's shipment is short of it.
- Shipments: a filter by number of boxes. Each shipment is compared with the last Amazon check that saw it (it was only the newest check), with product names and what PrepHub still thinks is on the shelf.
- PLUB, from the 10 agents' audit: sending exactly what it asks clears the line; a few units landing after a gap no longer halves the plan; Ordered remembers how many until the sheet line lands; a send nobody typed in stays on screen; orders rank by what a week's wait costs; each send names every order it waits for; the last order shows under each part; pick list; Products and the Action centre give the same send date; supplier times are never cut below the saved figure; no blue in PLUB.
- PLUB Planner: a line that was already slowing while it had plenty of stock is not lifted for low stock (Polyfilla 78 to 43).
- PLUB: the Action centre no longer stops when a product has no sales figure or the nightly check has been missing for a week.
- PLUB: an Ordered tick lasts until the order is due, takes each box off as it lands, and adds up when more is ordered.
- PLUB: no small extra sends when the box on its way already covers three quarters. Polyfilla stays near 0.7 a day once its box lands.
- PLUB: order cards are numbered, show the money they are ranked by, have a Copy button, and show a date per part when the times differ.
- PLUB: products waiting for parts are named under the send list. Order rows are shorter, and a shop run says how little the shop gave lately.
- PLUB: a box landing after a gap no longer doubles the pace, and a slow box at Amazon no longer changes October's pace.
- PLUB: the diary shows what a low Christmas target cost, in its own row.
- Jack's Admin: the planner diary fills the page (three panels side by side, one line a miss), and the header is black and orange, no blue.
- PLUB: Record the send keeps the day it really went, not today.
- PLUB: no blue left on any tab. Action centre top is shorter, so the first job sits higher. Planner says parts when it counts parts.
- PLUB: the order list says Minimum and the amount. Planner wording in plain English.
- PLUB Planner: gift lines go back to their normal pace after Christmas. Send dates skip weekends and bank holidays. A part marked short no longer counts as coming.
- PLUB order list: every part on its own row with cases and last price. Buy first, buy now, can wait and do not buy yet. Ordered is remembered for each part.
- PLUB Action centre: "being lost now" is only what is empty today. Deliveries a send is waiting for come first. Your place on the page is kept.
- January pace: gift lines start from their pre-Q4 pace, then real sales since Christmas move it up or down each day. Before, sales could only push it up. 24 to 26 December are ignored.
- Short shared parts: every product gets 10% of its plan first, then the best earner by profit a day.
- Supplier delivery times are learned from our own deliveries. Orders cover 60 days in stock plus the build and the trip to Amazon.
- Under 60 days: a product still in its buffer is topped back up to 60 days once a quarter of that has gone. Products running out get the parts first.
- Pace: a line that sagged on low stock, sold more this time last year, or has only a few days back in stock is planned half way to its fuller record. Empty spells the record missed are counted from Amazon's own counts.
- Planner diary (new, js/diary.js), on Jack's Admin only: planned against sold, what ran out, what it cost and why, and a .md download. Slow check-in at Amazon counts as our buffer being too short. It saves one small row of its own (app_settings, plub_diary). It starts the day this goes live.
- Shipments: Amazon opens the shipment in Seller Central, Copy link copies the address (for the box count).
- + Order fills in the Planner's number. Target and Restocks use the Planner's pace.
- Jack's Admin: Undo puts the units back after a write-off or a refund. A refund that never landed goes back to Sarah still owed. A PLUB answer reaches Sarah's page. Past dates are refused.
- Search finds order numbers, and words in any order.
- About 55 smaller faults on the Prep Sheet, Ship pop-up, stock counts and PLUB.
- Jack's Admin: Undo on an approval puts it back on Jack's list. The counts at the top match the buttons. The sort works in Today's 10.
- Laptop: PLUB Purchases, both Admin pages, Products and Components fit at 1280 wide. Light mode is readable on PLUB, Recovery and both Admin pages.
Files: index.html, css/*, js/* (see tests/checks for what each one covers), tests/checks.

b712 (27 Dec 2026) — v58.3
Push this whole folder on top of what's live. It includes everything in b707 to b711. No SQL.
- Part send: a blank, a 0 or too many keeps the pop-up open and says what to change. The shipment ID and boxes are not lost.
- Amazon file: stock nobody has counted in is left out, and named.
- 2027 orders: 3 in and 2 of 5 cancelled settles itself.
- PLUB: a part opened from a hamper has a Back button.
- Qty Received takes a whole number, +2 or -2. Anything else keeps the old count.
- Booking in more than was ordered is asked first (sheet, bundle box, Edit Row).
- PLUB Components: Receive books in the real order. With several open, it asks which.
- Bulk Clear puts the shipment type back to Standard.
- Edit Row: the Prep Status box is gone. It was never saved.
- Keyboard help corrected.
Files: index.html, js/core, plub, prep, sheet-sync, stock-moves, tests/checks.

b711 (26 Dec 2026) — v58.2
Push this whole folder on top of what's live. It includes everything in b707 to b710. No SQL.
Ready for the barcode scanner:
- Codes with capital letters (Amazon labels, some tracking numbers) now count as scans. b710 only knew number-only barcodes.
- The barcode on a case finds the single item. A product QR code works. A web-link QR is refused with a message.
- A scan that finds nothing says why: finished already, on hold with Jack, hidden by a filter, an Amazon label, or not on the sheet.
- Scanning works on the Dashboard, Prep Sheet, Shipments and Find any order. No count box on any page takes a barcode.
- Shipments and Find any order can be searched by barcode.
Files: index.html, js/closeoff, prep, scan, shipments, tests/checks.

b710 (26 Dec 2026) — v58.1
Push this whole folder on top of what's live. It includes everything in b707, b708 and b709. No SQL.
- Search: words in any order (ssd sandisk), and the account in the same box (eu3 sonicare). Clicking the box selects what is there, so the next search replaces it.
- The account is in big letters on every line, to match the parcel label.
- Booking in: a button that hides everything from Shipped Qty on. A note on a line still shows, under the product. Remembered on each laptop.
- Tick counted today: one press ticks every line counted in today that is still here.
- Counts: two laptops booking in the same line no longer lose one of the counts. If PrepHub can't be sure, it says so and changes nothing.
- A barcode typed or scanned into a count box is refused. A scan on the Prep Sheet goes to the search.
- Orders dated 2027 on: CANCELLED on the sheet comes off the list, 2 of 5 cancelled leaves 3, and taking the mark off puts it back. If some are already in or sent, or there is an open case, nothing changes and it is listed in Sync issues.
- Prep Sheet tidied: one set of text sizes, the product name lines up with its heading, SAS sits beside the ASIN, narrower headings, and Jack's order check is said once instead of twice.
- Booking in also hides the big number tiles and shows the newest line of a note.
Files: index.html, css/followup, js/core, db, prep, scan (new), sheet-sync, stock-moves, tests/checks.

b709 (26 Dec 2026) — v58.0
Push this whole folder on top of what's live. It includes everything in b707 and b708. No SQL.
Ready for the 2027 purchase sheet:
- A tab with only its headings is a good read. Sync Now used to say it failed.
- Subscribe & Save orders are read as Subscribe & Save again (35 days before late, not 20). The heading had changed on the Q4 tab.
- Settings no longer warns that the 2026 and 2027 sheets clash. It warns only if the same tab is added twice.
- A new sheet starts with the right tick column filled in.
- If a sheet is locked, Sync says PrepHub is not allowed to open it, on the Prep Sheet and in PLUB.
Files: index.html, js/plub, js/sheet-sync, tests/checks.

b708 (26 Dec 2026) — v57.9
Push this whole folder on top of what's live. It includes everything in b707. No SQL.
- Prep Sheet: the second tile is now Delivered Today: units, SKUs, ASINs, orders and COG booked in today. It used to repeat the £ from the In Transit tile.
  An order that comes in two goes counts only the part that came today. Press the tile to see just those rows.
Files: index.html, js/core, js/db, js/plub, tests/checks.

b707 (23 Dec 2026) — v57.8
Push this whole folder on top of what's live. No SQL.
- Orders stop getting stuck. A late Amazon order comes straight to Jack; a shop goes to him after 2 chases or 7 days; Becki gets 7 days
  to find a delivery, then it goes to Jack to claim. Each card says "Came by itself" and why. Days are in Settings.
- "Already sent" only closes once SellerFuse shows the shipment; until then the card says it is waiting.
- "Have you seen the money?" before anything goes to Sarah as cancelled or refunded. Not yet = stays on Jack's list.
- Jack's Admin shows today's 10 biggest first. Show all is one press; search and filters still look at everything.
- 32-inch screen: bigger text, no stretched rows. Laptops are unchanged.
Files: index.html, css/unify, js/admin-queue, boot, closeoff, jack-admin, plub, prep, prep-cost, recovery, rules, sarah-admin, tests/checks.

b706 (22 Dec 2026) — v57.7
- Jack's Admin: "Old refunds — did the money come back?" lists closed claims nobody ticked as paid. Money's back / Nothing owed / Ask Sarah to chase (shops only) / Write it off. Undo on each. Same total as the Dashboard's "£ still owed".
Files: index.html, css/unify, js/jack-admin, plub, tests/checks. No SQL.

b705 (22 Dec 2026) — v57.6
- Dashboard Sent Mix adds up to Sent This Week / Month (an order sent in two halves was counted whole).
- Dashboard "Stock vs PLUB" £ now adds up to its total (same cause).
- Dashboard "Stuck in transit" matches the Prep Sheet's Late tile, and each line shows what is still missing (14 of 30), not the whole order.
- "£ reimbursed" counts claims closed with "Refund received", not only ones ticked Yes.
Files: index.html, js/admin-queue, dashboard, insights, jack-admin, plub, rules, tests/checks. No SQL.

b704 (22 Dec 2026) — v57.5
Push this whole folder on top of what's live. It includes everything in b700 to b703. No SQL. Two new files: js/prep-cost.js, css/prep-cost.css.
- Prep cost is one window instead of three popups: the month's bill, its shipments and every month, with a chart that switches
  between cost, per unit and stock sent per £1 of prep. Press a bar, or use the left and right arrow keys, to change month.
- The Dashboard card and the Insights panel are drawn from the same pieces (Insights had two prep panels with the same figures).
- Shipments opens on This Week when nothing has gone out today. Bigger + issue / ? ask / SAS buttons on the Prep Sheet.
  One sort control on Sarah's page. Undo after Ignore on a PLUB purchase takes the line back off the ignore list.
Checks: 226 of 226 passed.

b703 (22 Dec 2026) — v57.4
Push this whole folder on top of what's live. It includes everything in b700, b701 and b702. No SQL.
- Bundles: 50p + VAT (60p) a unit, never the normal rate, back-dated to every month. PLUB already was; Prep Sheet lines marked
  Bundle were at 45p. June +£5.34, August +£25.32, September +£8.64 = £39.30. One bundle rate in Settings now, not two.
- Prep cost popups agree with each other. The Prep Fee Explorer compared 22 days of December with all of November ("down 13%")
  while the month-by-month popup said "up 23%" on pace. This Month vs Last Month now compares the same days.
- Month by month: each rate said both ways (50p + VAT = 60p), how many more units reach the cheaper band, "Other bundles" on its
  own line, the newest 12 shipments with a button for the rest.
Checks: 223. Full run 222 passed; the last looked for an old label, corrected and passed on a re-run.

b702 (22 Dec 2026) — v57.3
Push this whole folder on top of what's live. It includes everything in b700 and b701. No SQL.
The visual pass — every page looked at on a laptop screen:
- PLUB: the top bar fits. Deliveries and Data ran off the right edge; tab names broke onto two lines.
- Dashboard: the alerts sit side by side instead of six deep. "Empty at Amazon" uses the Action centre's own £-a-day figure
  (it used Christmas pace for lines that are nearly over), and says "ran out today" instead of tomorrow's date.
- Money owed (Dashboard, Issues, Insights): gated stock, eBay stock and refunds already received no longer count.
  £1,677 -> £476 on the day.
- History Lookup: redesigned, and it finds by product name too, newest first.
- Insights: this month is compared with the same number of days last month, not the whole month. "Lav" now says PLUB.
- Audit Log: lines the app writes by itself are hidden; tick "Show automatic lines" to see them. A search looks at everything.
- Returns: proper margins; a return whose name sits in the SKU box says so. Prep Sheet: the "?" no longer covers your initial.
- Side bar icons say their page on hover. Sarah's first card no longer touches the top bar.
Checks: 221 of 221 passed.

b701 (22 Dec 2026) — v57.2
Push this whole folder on top of what's live. It includes everything in b700. No SQL.
Fixed in b701 (two full reviews: Admin pages; Returns, Issues, Recovery, Insights, Sheet Sync):
- PLUB: "Fix the link" on a split order moves later boxes and units already counted; taking back an old send uses the
  build list from the day it went.
- Prep Sheet: bulk All Arrived leaves Damaged / Returned / over-received rows alone and names them; Undo for 10 seconds.
- Sheet Sync: a re-order of the same SKU on a new tab or the 2027 sheet comes in as its own row (it could write over the
  old order). Line breaks inside a cell no longer lose the row. "All synced" only shows when it really synced. Two lines
  with the same SKU and order number are flagged. A sheet still being set up is not lost on a refresh.
- Failed saves: claim buttons, Send to Jack, Jack's answers, Recovery, Returns, undo a send — each now says so and puts
  things back, instead of showing "done". Error messages stay 7 seconds (was 3).
- Raise Issue: "book it in" adds to the count (6 in + 4 more = 10, not 4); no double issues on a double click; missing and
  damaged on one row hold back only the damaged.
- Editing an Action changes it (it used to add a second copy). A refunded claim comes off its row once.
- Undo after "ask Jack again" brings his earlier answer back. Undoing a close clears the jobs it made.
- PLUB settings: one failed save could stop every later save on that laptop until a refresh. Fixed.
- PLUB: if somebody else's change arrived while you had a popup open, your laptop stopped picking up everyone's PLUB
  changes until a refresh. Fixed (it catches up once the popup shuts).
- Dashboard "vs last week" no longer counts PLUB twice. Insights custom dates keep both boxes; supplier issue rate uses the
  same period as the units.
Checks: 217. Full run 216 passed; the last was a fault in the check itself, corrected and passed on a re-run.

b700 (20 Dec 2026) — v57.1
Push this whole folder on top of what's live (b697). It includes b698 + b699. No SQL.
NEW in b700 (from the 20 Dec planner audit):
 - Action centre: "Opened today" line replaced by: Stock at Amazon counted <when> · sales up to <when> · next count.
   Warns when the count is 2+ days old.
 - Stock on the way is dated per shipment (SellerFuse's created day + the send setting), not one lump from the last
   PLUB send. A date already gone counts from the next working day and is marked late. Moving stock is dated from
   the day it was first seen moving.
 - Build & send: a line empty at Amazon that the planner still wants more of goes to the top, never folded away.
   Empty lines with nothing to send are named in a grey note under the list.
 - Buying: no parts for a Christmas-only line once a send can no longer land in time.
Files changed since b699: index.html, js/plub.js, tests/checks.js.
Checks: 186 of 186. The six old failures were gaps in the checks, not app bugs: five assumed Q4 work was still left
(the Q4 page now reads Complete 100%), one read the wrong scroll area. All six fixed.

ALSO IN b700 (added 20 Dec evening) — adding a shipment
- New Shipment popup: wider; the FBA ID box is first with the cursor in it (paste and go); Boxes beside it;
  today's send-list products are buttons (tap = product on a line, you type the units); it says straight away
  if the ID is already in PrepHub and what is on it; a blank Boxes box no longer wipes an existing box count.
- Prep Sheet "All Shipped" / "Partial Send" popups now ask for Boxes, so no second trip to the Shipments page.
- Shipment IDs starting FBA16 to FBA19 are accepted (was FBA15 only).
- The mixed-cost block is unchanged (Jack: it stays).
- Prep Sheet shipped popups: the app remembers the shipment type per product from its past shipments
  (e.g. a monitor that went as Oversize opens on Oversize, with a line saying why). No SQL — it reads the rows.
Checks after this: 186 of 186.

BDL PrepHub — how to update the live app
1. Open the GitHub repo → Add file → Upload files.
2. Drag the WHOLE contents of this folder in (index.html, css/, js/, tests/).
3. Commit. GitHub Pages serves it within a minute. Same URL, same logins.
Rollback: upload the previous dated folder the same way.
b669: four files were renamed (Lavarion → PLUB): js/plub.js, js/plub-bridge.js, css/plub.css, css/plub-overrides.css.
The old js/lavarion.js, js/lavarion-bridge.js, css/lavarion.css and css/lavarion-overrides.css on GitHub are no longer
loaded — leave them or delete them, nothing changes either way (they are what a rollback to b668 would use).
b699 goes on top of b697 (live since ~14 Dec; b699 includes b698, never pushed). Files changed vs b697: index.html, js/plub.js, css/plub.css, tests/checks.js. NO SQL.
b699 = purchase-sheet links (Becki, 15 Dec: "PLUB read this wrong off the purchase sheet — both down as English Breakfast"):
  - The sheet spells it "Clipper Everday Teabag". On 2 Oct that name was linked to English Breakfast, and PLUB kept
    linking every later Everday line there by itself. A remembered link now stays automatic only while the name
    doesn't plainly point at another part ("Everday" reads as Everyday now, one-letter typos count); otherwise it is
    an amber "check it" suggestion and "Link this order" waits for a person.
  - Fixing a link in the Allocate box now teaches PLUB the right part (before, only the quick buttons did, so a
    corrected line came back wrong on the next order). A link a person picked is trusted from then on.
  - Checks: new b699 check passes.
Build: v57.0 · lav3 · 2026-12-18 · b699
(older:) b698 goes on top of b695 (b695 is live since 13 Dec 15:57; b698 includes b696 + b697, never pushed). Six files changed: index.html, js/plub.js, js/recovery.js, js/jack-admin.js, css/plub.css, tests/checks.js. NO SQL.
b698 = Products table fixes (Jack, 14 Dec: "fix the bugs and readability" + "still buggy on my mac"):
  - Ideal at Amazon is judged by what is still there when a send made today lands — the same sum as Next step
    (Hot Choc said "354 over" while Stock needed said "short 195").
  - Christmas Eve Box / Reindeer Food: "0 · Christmas only" (not "no sales figure"); Next step "TOO LATE — a send today lands ~30/12".
  - Empty spells shown: Days left, Stock needed and WAIT say "empty dd/mm–dd/mm" — units moving between Amazon's
    warehouses count as on the shelf, so Hot Choc no longer hides its gap behind "9d incl. on the way".
  - Nothing clipped on a laptop/Mac: higher column floors (it scrolls sideways sooner) and long text wraps.
  - "checked 1d ago" under At Amazon; "empty · for ~7d more" instead of "0d".
  - Checks: new b698 check passes; b666, b681, b691 fail the same as on b695.
Build: v56.9 · lav3 · 2026-12-14 · b698
(older:) b697 goes on top of b695 (b695 is live since 13 Dec 15:57; b697 includes b696, which was never pushed). Five files changed: index.html, js/plub.js, js/recovery.js, js/jack-admin.js, tests/checks.js. NO SQL.
b695 goes on top of b694. (If b694 never went live, b695 includes it and everything from b676 - it simply goes on top of b675.)
b676 = cases on the On order list, Receive and Receive several; a part with no case size asks once at check-in.
b677 = every count box has a CASES box beside the units box, kept in step both ways.
b678 = smoother order checks on Jack's Admin (the card opens where the row was, every order of the product joins it,
a delivered order with nothing booked in joins by itself, ticks don't move the page) + a send that was still
"ready to ship" when SellerFuse counted now counts as on the way.
b679 = the part popup redone: units AND cases everywhere, a case's price from every supplier, used-up batches
folded away; the Components list's To buy says it in cases too.
b680 = the order-check cards opened on the old version fix themselves: an order outside the card that is short
too joins it by itself (no yellow box, no grey Send). Plus Jack's Admin audit fixes: Not delivered yet parks (never
"cancelled"), Undo puts a card back on his list, escalations clear, ticks show, honest wording, search by order number.
b681 = stock on its way to us, every day: each booking-in on the Prep Sheet gets its own dated line, a close with
units never arrived says so, and once a day PrepHub saves the day before (one small line in the activity log).
PLUB → Data → "Every day since we started (Excel)" downloads the lot.
b682 = the first run backdates and saves every day back to the first order (16 Jan 2026); a missed day is filled.
b683 = Jack's CHECK card: "Some still coming, the rest delivered…" — the row waits for the part coming on Amazon's
date; the moment it is booked in, the rest come to Jack as check every order (date passes first = Sarah chases).
b684 = a LATE tile on the Prep Sheet (between COG In Transit and Sent Today; click it for those rows); an open
shelf check is always Becki's even on a row closed earlier (the Canon SELPHY); Send on an order-check card never
puts an older copy back over another laptop's change when a save fails.
b695 (Jack, 13 Dec) = LOSSES + STOCK COUNT. PLUB tab "Corrections" is now "Losses": Lost / Got back / Still owed by
suppliers / Found extra, any dates (month, 3 months, year, financial year from 1 May, all, or two dates), with or without
VAT (the purchase sheet's VAT column), bars by month or week, split by why / supplier / part / hamper, "how late we find
out", every line with who + when, Edit and "Found it again" (stock goes back, the loss stays on record as found),
Record a loss, Download (CSV). STOCK COUNT (its own PLUB tab, next to Losses): "Start counting" opens one part at a time, best sellers
first - big Full cases + Loose boxes, Tab moves down (cases -> loose -> saves and next), Enter saves, reason buttons when
short, a big difference needs a second press, "None on the shelf". Saving a count SETS PLUB's stock to what was counted:
short -> Losses, extra -> Found extra. Same-day undo puts stock back exactly. Results tab: every count, who, when, PLUB
had, counted, £, why - everyone sees it. Typed-but-not-saved numbers stay on that computer. STOCK VALUE: saved once a
week (the first time PLUB opens each Monday-to-Sunday week), shown as weekly bars. HISTORY: every PLUB action also goes
into PrepHub's permanent audit_log (the 300-line log cap no longer loses anything).
Bug fixes: changes on the allocation popup/quick link/clear now save; short deliveries being chased are NOT counted as
coming (unless a replacement is promised); a written-off line can't be marked arrived; over-sent ledger settles per
shipment on a restore; a miscount ending books the units in; sheet price fixes reprice the batches made from them;
stale "not selling" marks clear themselves when SellerFuse sees sales; Planner/Health use UK months; untracked parts
no longer block restocks; the send popup's Undo (which could undo the wrong thing) is gone - remove a line on Shipments.
Seven files: index.html, js/plub.js, js/plub-bridge.js, js/returns.js, js/sfcheck.js, css/plub.css, tests/checks.js. NO SQL, no settings.
Checks: 177 of 181 pass; the 4 that fail (b645, b666, b681, b691) fail the same way on b694 with today's data - not from b695.
After it is live, reload PrepHub once (Cmd+R) on every laptop.

b694 = Becki's three (Discord #ppc-app, 4/7/9 Dec). PLUB -> Purchases: FIND AN ORDER box at the top - paste the order
number off the parcel (any part of it, dashes optional) and every PLUB line on that order shows, with the account
(Biz 01 / 02 / 03 in yellow), what is in, what is still owed and a Check it in button. "Biz accounts only" with the box
empty lists every Biz order still to come in. A Prep Sheet order (OA stock) says so instead of finding nothing.
Check-in popup: the order number big and copyable at the top (to match the slip); with a case size the first box is
the question - "How many arrived? Count the cases" - and the units follow; "+ Some are damaged" is a button; anything
else on the same order still to check in is listed. Q4 card: "To reach 550, buy" now says "For the last 21, buy" with
"2 a set" beside each part - it was only ever the parts for the last ones, never stock for the full target again.
Also in b694 (Jack, 9 Dec): BLENDED COG = THE DEARER PRICE (Option 2). When a send straddles two purchase prices
and someone ticks Blend, every unit goes out at the dearest price really paid inside that send (rounded up a
penny), not the average - never too low. The message names the part that changed ("Exfoliating Glove went from
39p to 43p") and no longer shows the made-up "next lot" price (the old £9.50). Same on the Lavarion send screen.
SUPPLIER SPELLINGS: "Pak Cosmetics" / "PakCosmetics" etc. are one supplier - a route or "always for" saved under
one spelling counts for every spelling (capitals, spaces and dots ignored), and saving one sets the others too.
Four files: index.html, js/plub.js, js/plub-bridge.js, css/plub.css. No SQL, no settings.

b693 = PLUB against Amazon's shipment plan goes on SARAH'S Admin page (and stays on PLUB Overview). Missed send ->
Record the send; recorded on the wrong shipment ID -> Move it (stock unchanged); more than the plan -> Set to the plan
(extra parts back on the shelf) or type the shipment they went on and Move; recorded twice -> Remove the copy. Every
press has a 7-second Undo. (26 Nov: 36 Christmas Eve Box on FBA15MZLFM4F unrecorded; 80 Reindeer Food on the wrong ID.)

b692 = Planner after Christmas: Christmas lines drop to their SEPTEMBER sales a day from 24 Dec (was only −10%
of today's pace — the Hot Chocolate Hamper was planned at 13.8 a day in January against 2.3 in September). A line
with no September sales plans at 25% of today's pace; Reindeer Food and the Christmas Eve Box at none. After
Christmas the Planner follows each line's own sales since 24 Dec (never the Christmas days); from ~23 Jan it is the
normal Planner. Charlie Fragrance Set added to the Christmas lines. Settings → Christmas uplift lists each line's figure.

b691 = Products tab on a laptop: the filter strip and the column headings freeze under the tab bar again (they had
dropped down inside the table, over the first row). The table still scrolls sideways when the screen is narrow, by the
scrollbar pinned to the bottom of the screen or a sideways swipe, with names pinned left and Ship/Open pinned right.

b690 = New PLUB tab 'Corrections': every time the shelf and PrepHub disagreed, when it happened, why, who, and what it
cost (missing / extra / net for the month). Correct stock now asks 'When did it happen?' so a correction can be
backdated, and the reasons are split into missing and extra. The staff's past corrections are brought in. No SQL.
Q4 page: Hours of prep left also says it in weeks (13 build days · 2.6 weeks; 15 working days · 3 weeks left).

b689 = Products tab: the product names are back on laptops. Product always keeps 240px; on a narrower screen the
other columns shrink evenly so everything still fits with Ship/Open on screen, and on a very narrow one the table
scrolls sideways with the names pinned on the left. (Since b685 the names went to 0px on a ~1,700px laptop.)

b688 = Q4 'Complete, day by day' chart redesigned: no empty run-out after the finish, the pace line ends on a
ringed 100% finish marker, the last send day and the finish are named under the axis, the daily bars are a
'Sent each day' strip scaled to an ordinary day with the need and pace levels across it (weekend sends shaded as a
bonus), and the key is three figures in one row.

b687 = Q4 Realistic finish: the middle of three paces (this week, last 2 weeks, last 4 weeks) in units a working day,
hours only as a one-person check on the timed lines (a weekend
send is a bonus, never a day; a day with nothing sent counts), each morning starts without today and every send brings it in, Mon–Fri only; needed a working day from today; a Today figure; the
graph's lines step over the working days and run into Feb/Mar if needed; 22 Dec – 4 Jan are days off. No line for this week alone any more.
Sends recorded on one laptop now show on the others without a reload.

b686 = Q4 chart: the weekly average updates every day (this week counts as it goes, Mon–Fri; a weekend send
counts to its week), this week's pace + its finish date, one 'needed a week' figure, green only with 3+ days spare,
daily bars under the chart and a band between the two paces.

b685 = Lavarion: a send made earlier on the day of the count stays counted (Gluten Free Tea said Send 114 with 54
already gone); 0 on the shelf while stock moves between Amazon's warehouses and still sells is no longer "EMPTY";
Products table: Stock needed drawn wide (need, have, short or spare, Q4 target) and a Profit a day column.
No SQL, no settings. After it is live, reload PrepHub once (⌘R) on every laptop.
b696 = smarter, still cautious, send-to-sellable time + Planner parts audit (Jack, 13 Dec):
  - A send's "sellable from" date no longer uses the single slowest send (one stray unit checked in 3 weeks late made it
    18 working days → "a send today sells from 11 Jan"). It uses the 90th percentile of the last 60 days' sends, counting
    sends still on their way as at least their age, and never less than the oldest send stuck at Amazon right now.
    Jack's own figure (Engine numbers, 10 working days) stays the floor → today a send is sellable ~29 Dec.
  - From now on each SellerFuse check also records the day a send's FIRST unit is checked in (= sellable).
  - After Christmas, a hamper sells at the higher of its August or September pace (was September only).
  - "empty X of 7 days" agrees with "empty since" on the Build & send cards.
  - Planner: parts count the hampers already at Amazon or on the way there (× recipe) as stock already built,
    so Q4 parts are not bought twice for hampers sitting in Amazon's warehouse. Shown as "+ N already in hampers at Amazon".
  - Checks 179/182: new b696 check passes; b645 now passes; b666, b681 (today's data), b691 fail the same on b695.
b697 = Jack's Admin + Receive audit (Jack, 13 Dec):
  - Gated cards: new "Ungated — already sent" button closes the claim as resolved (nothing back to Sarah, Undo on the toast);
    "Ungate" renamed "Get it ungated" (it sends Sarah off to GET it ungated). PrepHub now spots a gated product that went out in
    a shipment after it was gated: "Looks sent: N units of this product went out in FBA… on dd/mm" + the button reads
    "Ungated & sent — close it" (Olay B0DTV3CC18: sent 04/12 in FBA15N17RKR5).
  - PLUB Receive cards say when an order on its way looks wrong: the count found extra about its size after it was ordered
    ("May have arrived / Probably arrived — receive it or it is counted twice"), ordered over 21 days ago ("chase, receive or
    cancel"), or the purchase sheet name doesn't match the linked part ("Linked to the right part?" + Fix the link) — caught
    Clipper Everyday booked to English Breakfast; 484 links checked, no false alarms.
  - STOCK SAFETY (13 Dec, Becki's Subscribe & Save check-in: 12 Horlicks batches + 1 Pedigree came back with 2× what
    arrived, +1,650 Horlicks / +32 Pedigree that don't exist): a stock change is saved as "add N", so a save that timed
    out after it went through, then retried, added N twice. Now: (1) after an error PrepHub reads the database before
    retrying and never repeats a change that landed; (2) a batch can never be saved above what came in — if the database
    answers higher, the excess is taken straight back off and logged ("Stock safety: …"); (3) a new batch whose insert
    errored is looked for and adopted instead of inserted twice; (4) Receive lists any batch above what came in, with
    "Set to what arrived" (tonight's 13 show there — Jack's reset or one press each fixes them).
  - Checks: new b696 + b697 checks pass; b666, b681 (today's data), b691 fail the same on b695.
Build: v56.8 · lav3 · 2026-12-13 · b697

ALSO IN b700 (added 20 Dec, late evening) — buying + Ship popup
- Buy cards say CASES first, then units: "81 cases of 3 (243 units) × Always Ultra Size 2",
  with one line of working under it ("Minimum to order. Need 247 … − 5 here … = 242").
- An order more than 14 days past its due date stops counting as stock coming
  (the buy card says how many were left out). Changes nothing on today's list.
- Ship popup redesigned, compact: Units / Shipment ID / Can build in one row.
  * Not enough parts: one line saying what is short, one row per part with
    "It arrived — book in N" and "Correct stock", or "the extra is on the bench" with a one-tap reason.
  * Two purchase prices: "They went together" or "Split it", reason is one tap.
    The block stays. A mixed send goes at the DEARER price (as before).
- Jack's Admin check cards: SellerFuse line now reads "Not sent to Amazon on the last check, so it is
  still in the warehouse or it has not arrived", or "SellerFuse has not looked at this order yet".
No SQL.

ALSO IN b700 (20 Dec, latest) — order-by dates + missed sends
- Order-by dates now allow for building and the trip to Amazon (uses Settings: Prep days + Amazon check-in days).
  The buy list gets longer today mostly because the Amazon check-in setting is 10 working days.
- Missed sends (SellerFuse cards on Sarah's Admin and the PLUB Action centre — whoever sees it first):
  * "Record the send" can't record it twice — a second press says "Already recorded".
  * If the database refuses a send, the parts go back on the shelf and it says so (it used to lose it quietly).
  * A send typed with a slightly wrong shipment ID shows "WRONG SHIPMENT ID — Move it", not a second missed send.
  * Shipment plans still being made in Seller Central (WORKING) are ignored; a shipment Amazon CANCELLED
    that PLUB still has units on now shows "AMAZON CANCELLED IT".
  * Sarah's "All clear" screen still shows the SellerFuse cards (they were hidden on a clear day).
Checks after all of this: 186 of 186. No SQL.

ALSO IN b700 (21 Dec) — box count on the Prep Sheet
- The big red "shipment has no box count" block is now one slim row with a box to type the number and a Save button (Enter works too). No trip to Shipments.
- Today's shipment = calm amber ("Boxes for today's shipment"). Red only once a shipment from an earlier day still has none.
- Files: js/core.js, css/base.css. No SQL.

ALSO IN b700 (21 Dec) — Bulk Shipment ID on a part-sent row (found on FBA15N4D2S59)
- A ticked row with nothing booked in left to send is now LEFT ALONE and a box says why ("5 of 10 booked in, all already sent — book in the other 5 first"). Before, it got the new ID with no units.
- A new shipment's date can no longer be taken from an old row's sent date (the shipment showed as 11 Nov).
- File: js/stock-moves.js. No SQL.
- KNOWN, not from these changes: check b681 fails by £4 (PLUB on order vs Warehouse tile) on today's data — not looked into yet.

ALSO IN b700 (21 Dec) — "Cancelled → Sarah" on the Prep Sheet (Jack only)
- A small button on any Prep Sheet row with units still owed. Only Jack sees it; anyone else is refused.
- One confirm ("All 1 cancelled?" / "3 arrived — the other 2 cancelled?"), then the row goes to Sarah's Admin as "Jack answered" with the one-tick cancelled close. Nothing closes from the sheet. A parked date comes off.
- Files: js/prep.js, js/jack-admin.js, css/unify.css. No SQL.

UPDATE (21 Dec, later) — the Prep Sheet button is now "Jack ▾" with two choices (Jack only):
- "I'll chase this" → the row comes to Jack's Admin (Sarah sees With Jack; a parked date comes off).
- "Cancelled" → goes to Sarah as the one-tick cancelled close.

--- Ship popup: parts table (21 Dec, later) ---
Part names no longer cut off (they wrap, and the name column is wider).
"Batches used": batches bought at the SAME price now show as one figure
(was "3 @ £0.82 + 32 @ £0.82 + 32 @ £0…" cut off). Stock still comes off batch by batch.
The grey "same purchase price" note under a single-price send is gone (the green chip already says it).

--- Box count asked straight after Stamp ID (21 Dec, evening) ---
After "Stamp ID" on the Prep Sheet, a small box pops up bottom-centre:
"How many boxes went on FBA15…?" with the unit count. Type the number, Enter = saved.
"Later" closes it and the red no-box banner stays, as before. It doesn't ask again if the
shipment already has a box count (e.g. adding a forgotten row to it later).

--- Tick from list (21 Dec, evening) ---
New button on the Prep Sheet filter row: "☰ Tick from list". Paste the shipment contents from
Seller Central (or any list of SKUs / ASINs). It shows which rows it will tick, which are already
sent, and which aren't on the Prep Sheet. "Tick rows" ticks them — nothing is saved; you still
check and press Stamp ID / All Shipped as normal. Replaces searching each line one by one
(Becki: ~500 searches a month).

--- "The other 5 arrived" on a part-sent row (22 Dec) ---
Row: 10 ordered, 5 arrived and sent, then the other 5 turn up. The green arrived tick used to refuse
("undo the send first"). Now it asks "The other 5 arrived?" and books in the rest. What already went
is untouched; the row shows 5 ready to send (Send more, or tick into the next shipment).
If the rest is already booked in, the tick now says so and points at Send more instead of refusing.

PART-SENT ROWS — FOUR MORE FIXES (22 Dec)
- Bulk "All Arrived" no longer pulls sent rows back to "In Warehouse". A fully sent row is left alone;
  a part-sent row gets the rest booked in and stays Part Sent.
- "All Shipped" on a part-sent row whose rest has not arrived no longer flips it to "Sent to Amazon".
  It says "5 sent, 5 still to arrive".
- Typing a received count below what went out: clearer message (type the new total, or +2).
- Bulk "All Shipped" toast counts only the rows it shipped, not the ones it skipped.
Files: js/stock-moves.js, js/prep.js. Checks 186/186.

22 DEC, EVENING — JANUARY, SAFER SENDS, LESS SCROLLING
- January: December orders keep turning red after New Year (Prep Sheet, stuck badge, Dashboard, Insights averages).
- Stamp ID / bulk All Shipped: rows with 0 arrived are named first — "2 rows show 0 arrived … Really in the boxes?"
- Amazon file: a part-sent row asks for what is left (5), not everything booked in (10).
- Tick from list: with two orders of one product, the oldest is ticked first.
- Cancelled units are no longer counted as arrived when "all" are booked in or shipped.
- Bulk presses: a row that did not save is named, put back and left ticked.
- A send with units still owed reads Part Sent straight away. Backing out of the All Shipped box leaves received alone.
- Bulk "In Warehouse" on a part-sent row (after "they really came back") clears its shipment, like a sent one.
- "Already sent" (Sarah): on a part-sent row, adds only the units SellerFuse shows there; never a blank stamp.
- Bulk All Shipped also asks for the box count.
- Jack's Admin: "Short list" button — one line per order check, grouped by account, copy that account's order numbers.
- Prep Sheet on a laptop: search sits in the filter row; Issues column 290px (was 532px).
Files: css/unify.css, js/admin-queue, closeoff, core, dashboard, insights, jack-admin, prep, stock-moves, tests/checks.
Full checks 191/191, then 2 more added and passed.

22 DEC, NIGHT — FULL AUDIT: TWO PURCHASE SHEETS, SHIPMENTS PAGE, SAVES THAT TELL THE TRUTH
- PLUB reads the 2026 AND 2027 purchase sheets (PLUB Settings > "2027 sheet link"). Empty = exactly as before. A line on both counts once.
  Tabs may be called Lavarion Q1 or PLUB Q1. A filter left on in Google: that tab is left alone and named, nothing changes.
- Shipments: closed rows show what is in them; figures line up; "✓ Amazon" / "N lines differ" from the last SellerFuse check;
  a search finds other dates by itself; an empty day offers "Show this week".
- Edit Row: only what you changed is saved — a shipment stamped on another laptop meanwhile is kept.
- Bulk Set Status leaves rows with units already sent alone and names them. Rows with every unit held or cancelled are never marked sent.
- Count-in ignores cancelled units. Sends, arrivals and box counts say "done" only once saved, and go back if not.
- PLUB line edit / remove, Remove Shipment, New Shipment: database first, stock second.
- Rename Shipment: checks the ID, keeps DG / Oversize, asks before joining and adds the boxes. Dates move returns too.
- Returns: no double add on a double click; removing several removes all of them.
- PLUB: units that never came are no longer ticked in Receive several; one-click Receive records the day and the right purchase;
  a refresh or Undo no longer loses the other person's work; an old typed count is stopped if stock moved; archiving sticks;
  a taken-back send returns to the batch it left; the buy list counts sends and sales since the last Amazon count.
Files: index.html, css/unify, js/db, plub, prep, returns, sfcheck, shipments, stock-moves, tests/checks.
- Arrived tick: one press, no Confirm, Undo for 8 seconds. Still asks if the row has an issue on it, is marked Returned, or shows more in than are due.
Full checks 201/201.
