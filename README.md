# mark-mowahed-el-katren

## Server setup

From the `server` directory, copy `.env.example` to `.env` and set `MONGO_URI` to your MongoDB connection string and `JWT_SECRET` to a long random value. The database name should be `university_scheduling`.

Run the API with `npm run dev`. The health endpoint is `GET /api/health`; authentication endpoints are `POST /api/auth/login`, `POST /api/auth/logout`, and `GET /api/auth/me`.

To create development accounts, run `npm run seed` from `server`. The seed clears the `users` collection before inserting test accounts. All seeded accounts use the development-only password `Password123!`; do not use it outside local testing.