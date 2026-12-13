BDL PrepHub — how to update the live app
1. Open the GitHub repo → Add file → Upload files.
2. Drag the WHOLE contents of this folder in (index.html, css/, js/, tests/).
3. Commit. GitHub Pages serves it within a minute. Same URL, same logins.
Rollback: upload the previous dated folder the same way.
b669: four files were renamed (Lavarion → PLUB): js/plub.js, js/plub-bridge.js, css/plub.css, css/plub-overrides.css.
The old js/lavarion.js, js/lavarion-bridge.js, css/lavarion.css and css/lavarion-overrides.css on GitHub are no longer
loaded — leave them or delete them, nothing changes either way (they are what a rollback to b668 would use).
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
Build: v56.6 · lav3 · 2026-12-13 · b695
