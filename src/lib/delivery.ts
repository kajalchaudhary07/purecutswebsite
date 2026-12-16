import pincodes from "@/data/pincodes.json";

export type DeliveryRates = { wagholi: number; pune: number; outsidePune: number };
export const DEFAULT_DELIVERY_RATES: DeliveryRates = { wagholi: 19, pune: 89, outsidePune: 89 };

export function deliveryCharge(pincode: string, rates: DeliveryRates = DEFAULT_DELIVERY_RATES): number {
  const pin = pincode.trim();
  if (pin === "412207") return rates.wagholi;
  const location = (pincodes as Record<string, { district: string; state: string }>)[pin];
  return location?.district?.toUpperCase() === "PUNE" && location?.state?.toUpperCase() === "MAHARASHTRA"
    ? rates.pune : rates.outsidePune;
}
