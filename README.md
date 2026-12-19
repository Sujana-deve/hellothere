# hellothere

Real-time chat app. Django + DRF + Channels backend, React (Vite) frontend, PostgreSQL.

## Features

- Register and login with token auth
- Create rooms, join by invite code, delete rooms (owner only)
- Live messaging over WebSockets
- Paginated message history (cursor pagination)
- Automatic reconnect with backoff

## Security decisions

- **Membership is the only access gate.** Non-members get 404 on history and a closed socket.
- **WebSocket auth uses one-time tickets.** `POST /api/ws-ticket/` returns a token valid for 30 seconds and usable once. The long-lived auth token never appears in a URL.
- **Invite codes are random** (`secrets.token_urlsafe`), not sequential ids.
- **Rate limits.** Throttles on register, login, join, and ticket endpoints. WebSocket messages are limited to 10 per 10 seconds per connection.
- **Delete is owner-only**, enforced in the queryset. Everyone else gets 404.
- **Input is validated server-side.** Message body is capped at 2000 chars. React escapes all rendered text.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register/` | Create account |
| POST | `/api/auth/login/` | Get token |
| GET, POST | `/api/rooms/` | List your rooms, create a room |
| DELETE | `/api/rooms/<id>/` | Delete a room (owner only) |
| POST | `/api/rooms/join/` | Join with `invite_code` |
| GET | `/api/rooms/<id>/messages/` | History, newest first, cursor-paginated |
| POST | `/api/ws-ticket/` | One-time WebSocket ticket |
| WS | `/ws/rooms/<id>/?ticket=...` | Live chat |

## Run locally

Backend (from `backend/`):
```
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

Frontend (from `frontend/`):
```
npm install
npm run dev
```

Open the URL Vite prints. The dev server proxies `/api` and `/ws` to Django on port 8000, so no CORS setup is needed.

## Tests

From `backend/`:
```
python manage.py test
```
20 tests cover auth, membership rules, pagination, invite codes, deletion, the WebSocket flow, ticket single-use, and rate limits.

## Known limitations

- The WebSocket rate limit is per connection, not per user. A shared counter (cache or Redis) would fix it.
- The auth token is stored in `sessionStorage`, readable by any script on the page.
- No "leave room" action, and no live notice when a room is deleted.
- Not deployed.