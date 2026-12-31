import { Ionicons } from "@expo/vector-icons";
import { type ComponentProps, useCallback, useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput } from "react-native";

export const C = { navy: "#173A73", orange: "#C4621A", sand: "#FAF6EF", ink: "#222", line: "#ddd" };
export const s = StyleSheet.create({
  screen: { padding: 16, gap: 12, paddingBottom: 40 },
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 14, gap: 6, borderWidth: 1, borderColor: C.line },
  h: { fontSize: 22, fontWeight: "700", color: C.navy },
  input: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 12, color: C.ink },
  btn: { backgroundColor: C.orange, borderRadius: 24, paddingVertical: 11, paddingHorizontal: 18, flexDirection: "row", gap: 8, justifyContent: "center", alignItems: "center" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  link: { color: C.navy, textDecorationLine: "underline", paddingVertical: 6 },
  photo: { width: 260, height: 180, borderRadius: 12, marginRight: 8 },
});

export function Btn({ title, icon, onPress, off }: { title: string; icon?: ComponentProps<typeof Ionicons>["name"]; onPress: () => void; off?: boolean }) {
  return (
    <Pressable accessibilityRole="button" style={[s.btn, off && { opacity: 0.5 }]} disabled={off} onPress={onPress}>
      {icon && <Ionicons name={icon} size={18} color="#fff" />}
      <Text style={{ color: "#fff", fontWeight: "700" }}>{title}</Text>
    </Pressable>
  );
}
export const Field = (p: ComponentProps<typeof TextInput>) => <TextInput placeholderTextColor="#888" {...p} style={[s.input, p.style]} />;
export const Chips = ({ all, on, toggle }: { all: string[]; on: string[]; toggle: (v: string) => void }) => (
  <>{all.map((v) => (
    <Pressable key={v} onPress={() => toggle(v)} style={{ borderWidth: 1, borderColor: C.navy, borderRadius: 20, padding: 8, backgroundColor: on.includes(v) ? C.navy : "#fff" }}>
      <Text style={{ color: on.includes(v) ? "#fff" : C.navy, fontSize: 12 }}>{v}</Text>
    </Pressable>
  ))}</>
);
export const oops = (e: unknown) => Alert.alert("House-By-Us", e instanceof Error ? e.message : "Something went wrong.");

/** Loads data, and reloads every `every` ms when given. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = [], every = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const reload = useCallback(() => load().then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message)), deps);
  useEffect(() => {
    reload();
    if (!every) return;
    const t = setInterval(reload, every);
    return () => clearInterval(t);
  }, [reload, every]);
  return { data, error, reload };
}
