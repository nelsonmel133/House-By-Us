import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as Location from "expo-location";
import { useEffect, useState } from "react";
import { Alert, Image, Linking, ScrollView, Text, View } from "react-native";
import { api } from "./api";
import { API } from "./config";
import { INSTITUTIONS } from "../client/src/institutions";
import { Btn, C, Chips, Field, oops, s, useLoad } from "./ui";

const SERVICES = ["WiFi", "Backup power", "Geyser", "Gas stoves", "Kitchen", "Wardrobe", "Study desk", "Gazebo", "Security", "Laundry", "Maids", "Parking", "Transport"];
const TYPES = ["Single", "2 sharing", "3 sharing", "Self-contained", "Cottage"] as const;
const SCHOOLS = Object.values(INSTITUTIONS).flat();
const intl = (p: string) => p.replace(/^0/, "263").replace("+", "");
const Photos = ({ urls }: { urls: string[] }) => (
  <ScrollView horizontal>{urls.map((u) => <Image key={u} source={{ uri: API + u }} style={s.photo} />)}</ScrollView>
);

function Deposit({ onPaid }: { onPaid: () => void }) {
  const [method, setMethod] = useState<"" | "ecocash" | "onemoney" | "innbucks">("");
  const [amount, setAmount] = useState("");
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState("");
  const [id, setId] = useState("");
  useEffect(() => {
    if (!id) return;
    const t = setInterval(async () => {
      const status = await api.payStatus.query(id).catch(() => "pending");
      if (status === "pending") return;
      setId("");
      setMsg(status === "paid" ? "Deposit received." : "Your deposit was not completed. Please try again.");
      if (status === "paid") onPaid();
    }, 4000);
    return () => clearInterval(t);
  }, [id]);

  async function go() {
    const value = Number(amount), number = phone.replace(/\s/g, "");
    if (!amount) return setMsg("Fill in the amount you want to deposit before proceeding.");
    if (!Number.isInteger(value) || value < 1 || value > 1000) return setMsg("Enter a whole amount in US dollars, up to 1000.");
    if (!method) return setMsg("Choose EcoCash, OneMoney or InnBucks before proceeding.");
    if (!/^07[1378]\d{7}$/.test(number)) return setMsg(number ? "Your phone number should look like 0771234567." : "Fill in your phone number before proceeding.");
    setMsg("Starting your deposit…");
    try {
      const r = await api.pay.mutate({ method, phone: number, amount: value });
      setId(r.id);
      setMsg(r.code ? `Enter code ${r.code} in your InnBucks app.` : "Approve the prompt on your phone with your PIN.");
    } catch (e) { setMsg((e as Error).message); }
  }
  return (
    <View style={s.card}>
      <Field placeholder="Amount to deposit (USD)" keyboardType="number-pad" value={amount} onChangeText={setAmount} />
      <View style={s.row}><Chips all={["ecocash", "onemoney", "innbucks"]} on={[method]} toggle={(v) => setMethod(v as "ecocash")} /></View>
      <Field placeholder="Phone, e.g. 0771234567" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
      <Btn title="Deposit" icon="wallet-outline" onPress={go} off={!!id} />
      {!!msg && <Text style={{ color: C.orange, fontWeight: "600" }}>{msg}</Text>}
    </View>
  );
}

export function Browse({ chat }: { chat: (listingId: string) => void }) {
  const [school, setSchool] = useState("");
  const houses = useLoad(() => api.houses.query());
  const me = useLoad(() => api.me.query());
  const ads = useLoad(() => api.showcase.query());
  const reload = () => { houses.reload(); me.reload(); };
  useEffect(() => { api.recheck.mutate().then(reload).catch(() => {}); }, []);
  const list = (houses.data ?? []).filter((h) => !school || h.near.some((n) => n.toLowerCase().includes(school.toLowerCase())));
  return (
    <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
      <Text style={s.h}>Houses you can still view: {me.data?.credits ?? 0}</Text>
      <Deposit onPaid={reload} />
      <Field placeholder="Search by university or college" value={school} onChangeText={setSchool} />
      <Btn title="Refresh" icon="refresh" onPress={reload} />
      {!!houses.error && <Text>{houses.error}. The server may be waking up; press Refresh in a minute.</Text>}
      {houses.data && !list.length && <Text>No houses match yet.</Text>}
      {list.map((h) => (
        <View key={h.id} style={s.card}>
          <Photos urls={h.photos} />
          <Text style={s.h}>{h.details?.title ?? h.area}</Text>
          <Text>${h.price}{h.maxPrice > h.price ? ` to $${h.maxPrice}` : ""} a month, {h.area}</Text>
          {h.rooms.map((r, n) => <Text key={n}>{r.type}: ${r.price} ({r.count})</Text>)}
          <Text>Near {h.near.join(", ")}</Text>
          <Text>{h.services.join(" · ")}</Text>
          {h.details ? (
            <>
              <Text>{h.details.address}{"\n"}{h.details.description}{"\n"}{h.details.landlord}: {h.details.phone}{"\n"}{h.details.email}</Text>
              <View style={s.row}>
                <Btn title="Call" icon="call" onPress={() => Linking.openURL(`tel:${h.details!.phone}`)} />
                <Btn title="WhatsApp" icon="logo-whatsapp" onPress={() => Linking.openURL(`https://wa.me/${intl(h.details!.phone)}`)} />
                <Btn title="Map" icon="map" onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${h.lat},${h.lng}`)} />
                <Btn title="Message" icon="chatbubble" onPress={() => chat(h.id)} />
              </View>
            </>
          ) : <Btn title="View full house" icon="eye" onPress={() => api.unlock.mutate(h.id).then(reload, oops)} />}
        </View>
      ))}
      {!!ads.data?.length && <Text style={s.h}>Inside our rooms</Text>}
      {ads.data?.map((a) => <View key={a.id} style={s.card}><Photos urls={[a.photo]} /><Text>{a.services.join(" · ")}</Text></View>)}
    </ScrollView>
  );
}

export function Messages({ house }: { house: string }) {
  const [open, setOpen] = useState<{ listingId: string; studentUid?: string } | null>(house ? { listingId: house } : null);
  const [body, setBody] = useState("");
  const threads = useLoad(() => api.threads.query(), [], 10000);
  const chat = useLoad(async () => (open ? api.thread.query(open) : []), [open], 5000);
  const send = () => open && body.trim() && api.send.mutate({ ...open, body }).then(() => { setBody(""); chat.reload(); threads.reload(); }, oops);
  return (
    <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
      {open ? (
        <>
          <Text style={s.link} onPress={() => setOpen(null)}>All messages</Text>
          {chat.data?.map((m) => <Text key={m.id} style={{ alignSelf: m.mine ? "flex-end" : "flex-start", backgroundColor: m.mine ? C.navy : "#fff", color: m.mine ? "#fff" : C.ink, padding: 10, borderRadius: 12 }}>{m.body}</Text>)}
          <Field placeholder="Write a message" value={body} onChangeText={setBody} maxLength={1000} />
          <Btn title="Send" icon="send" onPress={send} />
        </>
      ) : (
        <>
          <Text style={s.h}>Messages</Text>
          {threads.data && !threads.data.length && <Text>No messages yet.</Text>}
          {threads.data?.map((t) => <View key={t.listingId + t.studentUid} style={s.card}><Text style={s.link} onPress={() => setOpen(t)}>{t.title} · {t.student}</Text></View>)}
        </>
      )}
    </ScrollView>
  );
}

export function AddHouse() {
  const blank = { name: "", phone: "", title: "", area: "", address: "", description: "" };
  const [f, setF] = useState(blank);
  const [rooms, setRooms] = useState([{ type: TYPES[0] as (typeof TYPES)[number], price: "", count: "1" }]);
  const [services, setServices] = useState<string[]>([]);
  const [school, setSchool] = useState("");
  const [near, setNear] = useState<string[]>([]);
  const [inside, setInside] = useState<string[]>([]);
  const [outside, setOutside] = useState<string[]>([]);
  const [pos, setPos] = useState<{ lat: number; lng: number }>();
  const [busy, setBusy] = useState(false);
  const mine = useLoad(() => api.myListings.query());
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  async function pick(max: number, set: (v: string[]) => void) {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: max });
    if (r.canceled) return;
    set(await Promise.all(r.assets.slice(0, max).map(async (a) => {
      const edit = ImageManipulator.manipulate(a.uri);
      if (a.width > 1200) edit.resize({ width: 1200 });
      const out = await (await edit.renderAsync()).saveAsync({ base64: true, compress: 0.6, format: SaveFormat.JPEG });
      return out.base64!;
    })));
  }
  async function locate() {
    if (!(await Location.requestForegroundPermissionsAsync()).granted) return Alert.alert("Allow location so students can find the house.");
    const { coords } = await Location.getCurrentPositionAsync({});
    setPos({ lat: coords.latitude, lng: coords.longitude });
  }
  async function submit() {
    if (!pos) return Alert.alert("Mark the house location while you are there.");
    if (!near.length || !inside.length) return Alert.alert("Choose a nearby institution and at least one inside photo.");
    setBusy(true);
    try {
      await api.addListing.mutate({ ...f, ...pos, near, services, photos: inside, outsidePhotos: outside, rooms: rooms.map((r) => ({ type: r.type, price: Number(r.price), count: Number(r.count) })) });
      Alert.alert("Sent. It appears to students once approved.");
      setF(blank); setInside([]); setOutside([]); mine.reload();
    } catch (e) {
      const m = (e as Error).message;
      Alert.alert("Please check your details", m.startsWith("[") ? JSON.parse(m).map((x: { path: string[]; message: string }) => `${x.path[0]}: ${x.message}`).join("\n") : m);
    }
    setBusy(false);
  }
  const labels = { name: "Your full name", phone: "Your phone, e.g. 0771234567", title: "Title", area: "Suburb", address: "Street address", description: "Description (20 characters or more)" };
  return (
    <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
      {mine.data?.map((l) => <Text key={l.id}>{l.title}: {l.status} {l.status === "rejected" ? l.note : ""}</Text>)}
      <Text style={s.h}>Add a house</Text>
      {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => <Field key={k} placeholder={labels[k]} value={f[k]} multiline={k === "description"} onChangeText={(v) => setF({ ...f, [k]: v })} />)}
      {rooms.map((r, n) => {
        const set = (c: Partial<typeof r>) => setRooms(rooms.map((x, i) => (i === n ? { ...x, ...c } : x)));
        return (
          <View key={n} style={s.card}>
            <View style={s.row}><Chips all={[...TYPES]} on={[r.type]} toggle={(v) => set({ type: v as typeof r.type })} /></View>
            <Field placeholder="Monthly rent (USD)" keyboardType="number-pad" value={r.price} onChangeText={(price) => set({ price })} />
            <Field placeholder="Number of rooms" keyboardType="number-pad" value={r.count} onChangeText={(count) => set({ count })} />
            {rooms.length > 1 && <Text style={s.link} onPress={() => setRooms(rooms.filter((_, i) => i !== n))}>Remove</Text>}
          </View>
        );
      })}
      {rooms.length < 10 && <Text style={s.link} onPress={() => setRooms([...rooms, { type: TYPES[0], price: "", count: "1" }])}>Add another room type</Text>}
      <Text style={s.h}>Services</Text>
      <View style={s.row}><Chips all={SERVICES} on={services} toggle={(v) => setServices(toggle(services, v))} /></View>
      <Field placeholder="Type to find a nearby institution" value={school} onChangeText={setSchool} />
      <View style={s.row}><Chips all={[...new Set([...near, ...(school.length > 1 ? SCHOOLS.filter((n) => n.toLowerCase().includes(school.toLowerCase())).slice(0, 8) : [])])]} on={near} toggle={(v) => setNear(toggle(near, v).slice(0, 6))} /></View>
      <Btn title={`Inside photos (${inside.length}/4)`} icon="images" onPress={() => pick(4, setInside)} />
      <Btn title={`Outside photos (${outside.length}/2)`} icon="image" onPress={() => pick(2, setOutside)} />
      <Btn title={pos ? "Location marked" : "Use my current location"} icon="location" onPress={() => locate().catch(oops)} />
      <Btn title="Send for approval" icon="cloud-upload" off={busy} onPress={submit} />
    </ScrollView>
  );
}
