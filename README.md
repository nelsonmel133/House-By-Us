# House-By-Us

One service: Express + tRPC serves the API and the built React site. MySQL holds everything, photos included.

## Deploy on Railway
1. Push this folder to GitHub. New project > Deploy from repo (the Dockerfile is detected).
2. Add a MySQL service. On the web service set `DATABASE_URL=${{MySQL.MYSQL_URL}}`. Tables are created on start.
3. Generate a domain, then set every variable in `backend/server/.env.example` and the `VITE_FIREBASE_*` ones in `client/.env.example`. Redeploy.
4. Firebase > Authentication: enable Google and Email/Password, and add your domain under Authorized domains.
5. Paynow: create a merchant account and a 3rd party integration, and ask for Express Checkout (EcoCash, OneMoney, InnBucks).

Sign in with **Google** as ADMIN_EMAIL to get the Admin page (an unverified password account is refused).

## Test before going live
- In Paynow test mode, pay with EcoCash and confirm the counter goes to 10.
- Landlord applies > you approve > landlord adds a house > you approve > a student opens it.
- Ask Paynow to set the integration live, then make one real payment with each method.

## Local
`npm install` in `client` and `backend/server`; copy both `.env.example` files to `.env`; `npm run dev` in each.
