# Seat Map Booking Engine

Open `index.html` in a browser. No install, no server.

- `logic.js`  seat-finding, validation, safe loading (pure functions, tested)
- `app.js`    page, saving, keyboard, tab sync
- `test.js`   run with `node test.js`

## How it works
- One source of truth: the saved list of bookings in `localStorage`. Seat colours are computed from it.
- Best seats: every row and start column is scored (distance from centre + distance from ideal row + penalty for leaving a lonely single seat). Lowest score wins. Blocks never cross the aisle.
- Fallback: if no block fits, the best split is suggested (for example 3 + 2).
- Double booking: at Confirm the latest saved data is re-read; if any seat was taken, nothing is booked (all or nothing) and new seats are suggested. Other tabs update live through the `storage` event.
- Keyboard: arrow keys move, Space/Enter selects, Esc clears. Screen reader labels and live messages included.

## Limits (honest)
Bookings live in one browser. Real multi-device protection needs a server database.