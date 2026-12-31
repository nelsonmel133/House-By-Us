import { Ionicons } from "@expo/vector-icons";
import { createUserWithEmailAndPassword, onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, type User } from "firebase/auth";
import { useEffect, useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { auth } from "./api";
import { AddHouse, Browse, Messages } from "./screens";
import { Btn, C, Field, s } from "./ui";

function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState("");
  const run = (task: () => Promise<unknown>, ok = "") => task().then(() => setMsg(ok)).catch((e) => setMsg(
    e.code === "auth/invalid-credential" ? "Incorrect email or password." : e.code === "auth/email-already-in-use" ? "That email already has an account." : e.code === "auth/weak-password" ? "Use at least 6 characters." : `Could not continue (${e.code}).`));
  const need = (task: () => Promise<unknown>, ok = "") => (!email.trim() || !password ? setMsg("Fill in your email and password before proceeding.") : run(task, ok));
  return (
    <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
      <Image source={require("./assets/icon.png")} style={{ width: 130, height: 130, alignSelf: "center" }} />
      <Text style={[s.h, { textAlign: "center" }]}>Your room near campus starts here</Text>
      <Field placeholder="Email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <Field placeholder="Enter your password" autoCapitalize="none" secureTextEntry={!show} value={password} onChangeText={setPassword} />
      <View style={[s.row, { alignItems: "center" }]}><Switch value={show} onValueChange={setShow} /><Text>Show password</Text></View>
      <Btn title="Sign in" icon="log-in-outline" onPress={() => need(() => signInWithEmailAndPassword(auth, email.trim(), password))} />
      <Btn title="Create account" icon="person-add-outline" onPress={() => need(() => createUserWithEmailAndPassword(auth, email.trim(), password))} />
      <Text style={s.link} onPress={() => (email.trim() ? run(() => sendPasswordResetEmail(auth, email.trim()), "If you have an account, check your email and Spam folder.") : setMsg("Fill in your email first."))}>Forgot password?</Text>
      <Text>Used Google on the website? Enter that email, press Forgot password and set a password here.</Text>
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
          {user && <Pressable accessibilityLabel="Sign out" onPress={() => signOut(auth)}><Ionicons name="log-out-outline" size={26} color={C.navy} /></Pressable>}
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
