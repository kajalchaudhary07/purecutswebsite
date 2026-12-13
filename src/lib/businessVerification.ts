const GSTIN_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN_FORMAT_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const UDYAM_FORMAT_REGEX = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;

export const GST_STATE_CODES: Record<string, string> = {
  "01": "Jammu & Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "25": "Daman & Diu",
  "26": "Dadra & Nagar Haveli and Daman & Diu",
  "27": "Maharashtra",
  "28": "Andhra Pradesh (Old)",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman & Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
  "97": "Other Territory",
  "99": "Centre Jurisdiction",
};

export const UDYAM_STATE_CODES: Record<string, string> = {
  AN: "Andaman & Nicobar Islands",
  AP: "Andhra Pradesh",
  AR: "Arunachal Pradesh",
  AS: "Assam",
  BR: "Bihar",
  CG: "Chhattisgarh",
  CH: "Chandigarh",
  CT: "Chhattisgarh",
  DD: "Daman & Diu",
  DL: "Delhi",
  DN: "Dadra & Nagar Haveli and Daman & Diu",
  GA: "Goa",
  GJ: "Gujarat",
  HP: "Himachal Pradesh",
  HR: "Haryana",
  JH: "Jharkhand",
  JK: "Jammu & Kashmir",
  KA: "Karnataka",
  KL: "Kerala",
  LA: "Ladakh",
  LD: "Lakshadweep",
  MH: "Maharashtra",
  ML: "Meghalaya",
  MN: "Manipur",
  MP: "Madhya Pradesh",
  MZ: "Mizoram",
  NL: "Nagaland",
  OD: "Odisha",
  OR: "Odisha",
  PB: "Punjab",
  PY: "Puducherry",
  RJ: "Rajasthan",
  SK: "Sikkim",
  TG: "Telangana",
  TN: "Tamil Nadu",
  TR: "Tripura",
  TS: "Telangana",
  UK: "Uttarakhand",
  UP: "Uttar Pradesh",
  UT: "Uttarakhand",
  WB: "West Bengal",
};

export const PAN_ENTITY_TYPES: Record<string, string> = {
  P: "Individual / Proprietorship",
  C: "Company",
  H: "Hindu Undivided Family (HUF)",
  F: "Partnership Firm / LLP",
  A: "Association of Persons (AOP)",
  T: "Trust",
  B: "Body of Individuals (BOI)",
  L: "Local Authority",
  J: "Artificial Juridical Person",
  G: "Government",
};

export interface GstinValidationResult {
  valid: boolean;
  normalized: string;
  stateCode?: string;
  stateName?: string;
  entityType?: string;
  error?: string;
}

export interface UdyamValidationResult {
  valid: boolean;
  normalized: string;
  stateCode?: string;
  stateName?: string;
  districtCode?: string;
  error?: string;
}

/** Computes the official 15th check digit for the first 14 GSTIN characters using Luhn mod 36. */
export function computeGstinChecksum(first14: string): string {
  const clean = first14.trim().toUpperCase();
  if (clean.length !== 14) return "";

  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const codePoint = GSTIN_CHARS.indexOf(clean[i]);
    if (codePoint === -1) return "";
    const factor = i % 2 === 0 ? 1 : 2;
    const product = codePoint * factor;
    const hash = Math.floor(product / 36) + (product % 36);
    sum += hash;
  }

  const checkCodePoint = (36 - (sum % 36)) % 36;
  return GSTIN_CHARS[checkCodePoint] || "";
}

/** Validates a 15-character Indian GSTIN against format, state code, PAN entity, and checksum. */
export function validateGstinMath(rawValue: string): GstinValidationResult {
  const normalized = String(rawValue ?? "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();

  if (!normalized) {
    return { valid: false, normalized: "", error: "GSTIN is required." };
  }

  if (normalized.length !== 15) {
    return {
      valid: false,
      normalized,
      error: "GSTIN must be 15 alphanumeric characters (e.g. 27AAACP1234F1Z2).",
    };
  }

  if (!GSTIN_FORMAT_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "Invalid GSTIN format. Must be 2-digit state + 10-char PAN + entity + Z + check digit.",
    };
  }

  const stateCode = normalized.slice(0, 2);
  const stateName = GST_STATE_CODES[stateCode];
  if (!stateName) {
    return {
      valid: false,
      normalized,
      error: `Invalid GST state code "${stateCode}". First 2 digits must be a valid Indian state code.`,
    };
  }

  const entityChar = normalized[5];
  const entityType = PAN_ENTITY_TYPES[entityChar];
  if (!entityType) {
    return {
      valid: false,
      normalized,
      error: `Invalid PAN entity character "${entityChar}" in GSTIN.`,
    };
  }

  const expectedCheckDigit = computeGstinChecksum(normalized.slice(0, 14));
  const actualCheckDigit = normalized[14];
  if (!expectedCheckDigit || actualCheckDigit !== expectedCheckDigit) {
    return {
      valid: false,
      normalized,
      error:
        "Invalid GSTIN checksum digit. Please re-check your 15-digit GST number for any typo.",
    };
  }

  return {
    valid: true,
    normalized,
    stateCode,
    stateName,
    entityType,
  };
}

/** Validates an Indian UDYAM registration number against format, state code, and serial rules. */
export function validateUdyamRules(rawValue: string): UdyamValidationResult {
  const normalized = String(rawValue ?? "")
    .replace(/\s+/g, "")
    .toUpperCase();

  if (!normalized) {
    return { valid: false, normalized: "", error: "UDYAM number is required." };
  }

  if (!UDYAM_FORMAT_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "Invalid UDYAM format. Must match UDYAM-XX-00-0000000.",
    };
  }

  const [, stateCode, districtCode, serialNumber] = normalized.split("-");
  const stateName = UDYAM_STATE_CODES[stateCode];
  if (!stateName) {
    return {
      valid: false,
      normalized,
      error: `Invalid state code "${stateCode}" in UDYAM number.`,
    };
  }

  if (districtCode === "00" || serialNumber === "0000000") {
    return {
      valid: false,
      normalized,
      error: "UDYAM district/registration number cannot be all zeros.",
    };
  }

  return {
    valid: true,
    normalized,
    stateCode,
    stateName,
    districtCode,
  };
}
