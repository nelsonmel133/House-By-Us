# House-By-Us

Two services from one repo: the public site and a separate admin panel. MySQL holds everything, photos included.

## Deploy on Railway
1. Push this folder to GitHub. New project > Deploy from repo (the Dockerfile is detected).
2. Add a MySQL service. On the web service set `DATABASE_URL=${{MySQL.MYSQL_URL}}`. Tables are created on start.
3. Generate a domain, then set every variable in `backend/server/.env.example` and the `VITE_FIREBASE_*` ones in `client/.env.example`. Redeploy.
4. Firebase > Authentication: enable Google and Email/Password, and add your domain under Authorized domains.
5. Paynow: create a merchant account and a 3rd party integration, and ask for Express Checkout (EcoCash, OneMoney, InnBucks).

## Admin service
In the same Railway project add a second service from the same repo. Give it the same variables plus `SERVICE=admin`, generate its own domain, and add that domain to Firebase Authorized domains. Only ADMIN_EMAIL signing in with Google can read or change anything there. Admin needs `DATABASE_URL`, `FIREBASE_PROJECT_ID`, `ADMIN_EMAIL`, both `PAYNOW_*` keys and the `VITE_FIREBASE_*` values.

## Test before going live
- In Paynow test mode, pay with EcoCash and confirm a $2 payment gives 20 houses.
- Landlord applies > you approve > landlord adds a house > you approve > a student opens it.
- Ask Paynow to set the integration live, then make one real payment with each method.

## Local
`npm install` in `client` and `backend/server`; copy both `.env.example` files to `.env`; `npm run dev` in each.
