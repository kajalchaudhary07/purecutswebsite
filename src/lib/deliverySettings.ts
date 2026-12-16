import "server-only";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { DEFAULT_DELIVERY_RATES, type DeliveryRates } from "@/lib/delivery";

export async function getDeliveryRates(): Promise<DeliveryRates> {
  const snap = await getAdminDb().collection("settings").doc("delivery").get();
  if (!snap.exists) return DEFAULT_DELIVERY_RATES;
  const data = snap.data() || {};
  const valid = (value: unknown, fallback: number) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
  return { wagholi: valid(data.wagholi, 19), pune: valid(data.pune, 89), outsidePune: valid(data.outsidePune, 89) };
}
