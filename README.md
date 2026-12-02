# Secure Connect and Communication Platform (Lab 4)

Node.js + Express + JWT + bcrypt + dotenv + Socket.IO + EventEmitter.

## Run
```bash
npm install
cp .env.example .env      # then set JWT_SECRET to a long random string
npm start                 # http://localhost:3000  (chat + notes demo page)
npm test                  # automated end-to-end check (uses a temp database)
```

## API
| Method | Route | Auth | Purpose |
|---|---|---|---|
| POST | /api/auth/signup | – | `{username,email,password}` |
| POST | /api/auth/login | – | returns `{token}` |
| GET | /api/auth/me | JWT | current user |
| GET/POST | /api/notes | JWT | list own / create |
| GET/PUT/DELETE | /api/notes/:id | JWT (owner or admin) | read / update / delete |
| GET | /api/admin/users, /api/admin/stats | JWT + admin | RBAC demo |

Send the token as `Authorization: Bearer <token>`.
The user who signs up with `ADMIN_EMAIL` from `.env` gets the `admin` role.

## Socket.IO
Connect with `io({ auth: { token } })`. Events: `chat_message`, `join_room`, `typing`
(client -> server); `history`, `chat_message`, `system`, `online_users`, `typing`,
`joined_room` (server -> client).

## Events (EventEmitter)
`src/events.js` emits and logs signup, login, failed login, note CRUD and chat messages.

## Storage
A tiny JSON-file store (`src/db.js`) keeps setup to zero. It exposes
`all/find/findOne/insert/update/remove`, so swapping in MongoDB is a one-file change.
