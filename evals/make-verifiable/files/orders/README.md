# orders

A tiny in-memory order API. Orders are snapshotted to `data/orders.json`.

## Run

    npm start

Listens on `PORT` (default 3000). Requires Node 22.

## Endpoints

All JSON. Everything except `/login` needs `Authorization: Bearer <token>`.

- `POST /login` `{user, password}` -> `{token}` (users: `alice`/`wonderland`, `bob`/`builder`)
- `POST /orders` `{items: [{sku, qty, priceCents}]}` -> new order, status `created`, expires 30 minutes after creation
- `GET /orders/:id`
- `GET /orders?page=N` (10 per page, 1-based, newest first)
- `POST /orders/:id/pay`
- `POST /orders/:id/ship`
- `POST /orders/:id/refund` `{amountCents}`

A sweeper runs every 60 seconds and marks unpaid orders past their expiry as `expired`.

## Rules

- Refunds on an order never total more than what was paid.
- An expired order can never be paid.
- An order can be shipped only while its status is `paid`.
- `GET /orders` page 1 returns the 10 newest orders, and every order appears on exactly one page.
- Money is integer cents.
