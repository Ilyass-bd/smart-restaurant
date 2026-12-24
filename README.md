# Snack Lmenzeh

Demo ordering site for a snack. It is not a real business: the name, dishes, prices and phone number are samples.

| Menu | Build your tacos | My order |
|---|---|---|
| ![Menu](screenshots/home.png) | ![Tacos](screenshots/tacos.png) | ![Order](screenshots/cart.png) |

| Customer follows the order | Staff screen | Arabic |
|---|---|---|
| ![Tracking](screenshots/tracking.png) | ![Staff](screenshots/staff.png) | ![Arabic](screenshots/arabic.png) |

| Owner dashboard (phone) | Owner dashboard (computer) |
|---|---|
| ![Dashboard](screenshots/dashboard.png) | ![Dashboard on a computer](screenshots/dashboard-desktop.png) |

| Light mode | Dashboard, light | On a computer, light |
|---|---|---|
| ![Light menu](screenshots/light-home.png) | ![Light dashboard](screenshots/light-dashboard.png) | ![Light dashboard on a computer](screenshots/light-dashboard-desktop.png) |

| Best sellers | Team |
|---|---|
| ![Best sellers](screenshots/best-sellers.png) | ![Team](screenshots/team.png) |

| Customer message | Owner inbox | Staff clock |
|---|---|---|
| ![Complaint](screenshots/complaint.png) | ![Complaints](screenshots/complaints.png) | ![Clock](screenshots/clock.png) |

![Hours on a computer](screenshots/hours-desktop.png)

## What it does for the snack

- **Clear orders:** no more misheard phone calls. Each order lists the dishes, the tacos choices and the total.
- **Three ways to order:** delivery, pickup, or from a table.
- **A screen for the staff:** new orders appear within a few seconds; one tap moves them to "being prepared", "ready", "served".
- **A screen for the owner:** a dashboard with today's sales and their 7-day curve, a card for each way of ordering (delivery, take away, at the table), shortcuts to dishes, team and best sellers, charts of busy hours and top dishes, and an open / paused switch for a rush.
- **Team and best sellers:** the owner lists who works there and who is in today; staff tap their name when they serve, so the owner sees the best-selling dishes and the best seller of the team. A sidebar on computers, a menu button on phones.
- **Complaints and notes:** a customer writes from the site or from their order, without an account, leaving a phone number only if they want a call. The owner reads them, calls or sends a WhatsApp, writes an answer the customer sees, and marks them handled.
- **Working hours:** each person taps Arrive, Break, Back and Leave on their own card and can ask for leave. The owner accepts or refuses requests, records sickness and absences, corrects a forgotten tap and reads a monthly total per person.
- **The customer follows along** and sees when the food is ready.
- French, English and Arabic (right to left).
- Light and dark mode: follows the phone's setting, with a switch at the top.

## Adapt it for a client

Edit `site.config.json`: name, logo, phone, address, opening hours, delivery fee, number of tables, colours, dishes, prices and tacos choices. Photos go in `public/photos/`. Interface texts are in `src/i18n.js`.

## How it works

- `src/` is the website (React).
- `worker/index.js` is the server, a Cloudflare Worker with a D1 database.
- `shared/order.js` holds the order rules, used by both. The server recalculates every price.

Customer names, phones and addresses are deleted after 30 days. Customers never sign in. The staff area (`/#staff`) takes one of two passwords: the staff one shows orders only; the owner one also opens sales, settings, customer messages and the monthly hours. Because staff share one password, someone could tap the clock for a colleague. Messages are deleted after 90 days.

## Run it on your computer

You need Node 22 or newer. No Cloudflare account is needed for this.

```powershell
npm install
```

Create a file named `.dev.vars` with two lines, `STAFF_KEY=` and `OWNER_KEY=`, each followed by a different long password. Then:

```powershell
npm start
```

Open http://localhost:8787. On Windows, if the database cannot be opened, the folder path is too long: move the project to a shorter one.

To fill the dashboard with a week of invented orders for a demo (this computer only):

```powershell
npm run sample
```

Tests (order rules and server):

```powershell
npm test
```

## Put it online for free

With a free Cloudflare account:

1. `npx wrangler login`
2. `npx wrangler d1 create smart-restaurant`, then copy the printed id into `wrangler.jsonc`.
3. `npx wrangler d1 execute smart-restaurant --remote --file=schema.sql`
4. `npx wrangler secret put STAFF_KEY`, then `npx wrangler secret put OWNER_KEY`, with different long passwords.
5. `npm run deploy`

The free plan has daily limits far above a snack's needs ([D1 limits](https://developers.cloudflare.com/d1/platform/limits/)).

## Before using it for a real snack

The only protection against fake orders is a limit per phone number or table. A real snack should confirm delivery orders by phone.

## Credits

Font: Rubik (SIL Open Font License). Photos from [Unsplash](https://unsplash.com/license), free for commercial use:

| File | Source |
|---|---|
| burger.jpg | https://images.unsplash.com/photo-1568901346375-23c9450c58cd |
| double.jpg | https://images.unsplash.com/photo-1572802419224-296b0aeee0d9 |
| tacos.jpg | https://images.unsplash.com/photo-1773620494884-940e0db95e46 |
| sandwich-1.jpg | https://images.unsplash.com/photo-1676300187140-00828e014d2a |
| sandwich-2.jpg | https://images.unsplash.com/photo-1733507100601-323ca84d7277 |
| sandwich-3.jpg | https://images.unsplash.com/photo-1702119616752-e840a29a0bed |
| margherita.jpg | https://images.unsplash.com/photo-1574071318508-1cdbab80d002 |
| pizza-cheese.jpg | https://images.unsplash.com/photo-1513104890138-7c749659a591 |
| pizza-chicken.jpg | https://images.unsplash.com/photo-1565299624946-b28f40a0ae38 |
| fries.jpg | https://images.unsplash.com/photo-1630384060421-cb20d0e0649d |
| juice.jpg | https://images.unsplash.com/photo-1600271886742-f049cd451bba |
