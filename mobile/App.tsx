import { Ionicons } from "@expo/vector-icons";
import { GoogleSignin, GoogleSigninButton } from "@react-native-google-signin/google-signin";
import { createUserWithEmailAndPassword, GoogleAuthProvider, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail, signInWithCredential, signInWithEmailAndPassword, signOut, type User } from "firebase/auth";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Linking, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { auth } from "./api";
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from "./config";
import { AddHouse, Browse, Messages } from "./screens";
import { Btn, C, Field, s } from "./ui";

if (GOOGLE_WEB_CLIENT_ID) GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID || undefined });

/** Creates the account straight away; the confirmation link is sent by Firebase, so the app needs no Gmail access. */
async function register(email: string, password: string) {
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  await sendEmailVerification(user).then(() => Alert.alert("Account created", "We sent a confirmation link to your email. Check Spam too."), () => {});
}

function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState("");
  const run = (task: () => Promise<unknown>, ok = "") => task().then(() => setMsg(ok)).catch((e) => setMsg(
    e.code === "auth/invalid-credential" ? "Incorrect email or password." : e.code === "auth/email-already-in-use" ? "That email already has an account. Use the Google button or Sign in." : e.code === "auth/weak-password" ? "Use at least 6 characters." : `Could not continue (${e.code}).`));
  const need = (task: () => Promise<unknown>, ok = "") => (!email.trim() || !password ? setMsg("Fill in your email and password before proceeding.") : run(task, ok));
  async function google() {
    setMsg("");
    if (!GOOGLE_WEB_CLIENT_ID) return setMsg("Google sign-in is not set up yet.");
    try {
      await GoogleSignin.hasPlayServices();
      const result = await GoogleSignin.signIn();
      if (result.type !== "success" || !result.data.idToken) return;
      await signInWithCredential(auth, GoogleAuthProvider.credential(result.data.idToken));
    } catch (e) {
      setMsg(`Google sign-in failed (${(e as { code?: string }).code ?? "unknown"}).`);
    }
  }
  return (
    <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
      <Image source={require("./assets/icon.png")} style={{ width: 130, height: 130, alignSelf: "center" }} />
      <Text style={[s.h, { textAlign: "center" }]}>Your room near campus starts here</Text>
      <GoogleSigninButton style={{ width: "100%", height: 52 }} size={GoogleSigninButton.Size.Wide} color={GoogleSigninButton.Color.Light} onPress={google} />
      <Field placeholder="Email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <Field placeholder="Enter your password" autoCapitalize="none" secureTextEntry={!show} value={password} onChangeText={setPassword} />
      <View style={[s.row, { alignItems: "center" }]}><Switch value={show} onValueChange={setShow} /><Text>Show password</Text></View>
      <Btn title="Sign in" icon="log-in-outline" onPress={() => need(() => signInWithEmailAndPassword(auth, email.trim(), password))} />
      <Btn title="Create account" icon="person-add-outline" onPress={() => need(() => register(email.trim(), password))} />
      <Text style={s.link} onPress={() => (email.trim() ? run(() => sendPasswordResetEmail(auth, email.trim()), "If you have an account, check your email and Spam folder.") : setMsg("Fill in your email first."))}>Forgot password?</Text>
      {!!msg && <Text style={{ color: C.orange, fontWeight: "600" }}>{msg}</Text>}
    </ScrollView>
  );
}

const TABS = [["Houses", "home"], ["Messages", "chatbubbles"], ["List", "add-circle"]] as const;

export default function App() {
  const [user, setUser] = useState<User | null>();
  const [tab, setTab] = useState<string>("Houses");
  const [house, setHouse] = useState("");
  useEffect(() => onAuthStateChanged(auth, (u) => { setTab("Houses"); setHouse(""); setUser(u); }), []);
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.sand }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 12, backgroundColor: "#fff" }}>
          <Image source={require("./assets/icon.png")} style={{ width: 34, height: 34 }} />
          <Text style={[s.h, { flex: 1 }]}>House-By-Us</Text>
          {user && <Pressable accessibilityLabel="Sign out" onPress={() => { if (GOOGLE_WEB_CLIENT_ID) GoogleSignin.signOut().catch(() => {}); signOut(auth); }}><Ionicons name="log-out-outline" size={26} color={C.navy} /></Pressable>}
        </View>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          {user === undefined ? <ActivityIndicator style={{ flex: 1 }} /> : !user ? <SignIn />
            : tab === "Messages" ? <Messages house={house} />
            : tab === "List" ? <AddHouse />
            : <Browse chat={(id) => { setHouse(id); setTab("Messages"); }} />}
        </KeyboardAvoidingView>
        <Text style={{ textAlign: "center", color: C.navy, padding: 4 }} onPress={() => Linking.openURL("tel:+263774497837")}>Support: 0774497837 · 0781482977</Text>
        {user && (
          <View style={{ flexDirection: "row", backgroundColor: "#fff", paddingVertical: 8 }}>
            {TABS.map(([name, icon]) => (
              <Pressable key={name} style={{ flex: 1, alignItems: "center" }} onPress={() => { setHouse(""); setTab(name); }}>
                <Ionicons name={icon} size={22} color={tab === name ? C.orange : C.navy} />
                <Text style={{ color: tab === name ? C.orange : C.navy, fontSize: 12 }}>{name}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
