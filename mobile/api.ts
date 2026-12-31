import AsyncStorage from "@react-native-async-storage/async-storage";
import { initializeApp } from "firebase/app";
// @ts-ignore getReactNativePersistence exists in the React Native build but is missing from its types
import { initializeAuth, getReactNativePersistence } from "firebase/auth";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import type { AppRouter } from "../backend/server/src/router";
import { API, FIREBASE } from "./config";

export const auth = initializeAuth(initializeApp(FIREBASE), { persistence: getReactNativePersistence(AsyncStorage) });
export const api = createTRPCClient<AppRouter>({ links: [httpBatchLink({ url: `${API}/trpc`, async headers() {
  const token = await auth.currentUser?.getIdToken();
  return token ? { authorization: `Bearer ${token}` } : {};
} })] });
