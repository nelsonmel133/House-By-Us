FROM node:22-alpine
WORKDIR /app
COPY client/package.json client/
COPY backend/server/package.json backend/server/
RUN cd client && npm install && cd ../backend/server && npm install
COPY client client
COPY backend backend
# Firebase web config is baked into the site at build time
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID
ARG VITE_FIREBASE_STORAGE_BUCKET
ARG VITE_FIREBASE_MESSAGING_SENDER_ID
ARG VITE_FIREBASE_APP_ID
RUN cd client && npm run build
ENV NODE_ENV=production
# Set SERVICE=admin on the admin service; leave unset on the public one
WORKDIR /app/backend/server
CMD ["sh","-c","if [ \"$SERVICE\" = admin ]; then npx tsx src/admin.ts; else npm start; fi"]
