import type { StateLegalRoute } from "./prd-types.ts";

// State/UT legal applicability matrix (PRD §2.2 "Hospital regulation", §10.4). Starting point only:
// * CEA adoption is taken from the MoHFW Clinical Establishments Act portal (checked 12 Dec 2026): "adopted in the
//   19 States/UTs namely, Arunachal Pradesh, Assam, Bihar, Haryana, Himachal Pradesh, Jharkhand, Mizoram, Rajasthan,
//   Sikkim, Telangana, Uttar Pradesh, Uttarakhand, and all Union Territories except the NCT of Delhi".
// * Separate state laws listed for other states are MedAudit's research and must be confirmed by counsel.
// Every row starts DISABLED: a state's hospital-complaint routes are shown to patients only after counsel approves it
// in Operations → State legal matrix (the launch gate in PRD §2.3).
const CEA_SOURCE = "MoHFW, Clinical Establishments Act portal (clinicalestablishments.mohfw.gov.in), adoption list";
const CEA_PORTAL = { name: "Clinical Establishments Act portal — register a grievance", url: "https://clinicalestablishments.mohfw.gov.in/", note: "For states and UTs that adopted the Central Act; the district registering authority handles complaints." };

type Row = [state: string, kind: StateLegalRoute["kind"], cea: StateLegalRoute["ceaStatus"], stateLaw?: string, schemes?: string[]];
const ROWS: Row[] = [
  ["Andhra Pradesh", "State", "State law", "Andhra Pradesh Allopathic Private Medical Care Establishments (Registration and Regulation) Act, 2002 (to confirm)", ["Dr NTR Vaidya Seva (Aarogyasri)"]],
  ["Arunachal Pradesh", "State", "Central Act adopted", undefined, ["Chief Minister's Arogya Arunachal Yojana"]],
  ["Assam", "State", "Central Act adopted", undefined, []],
  ["Bihar", "State", "Central Act adopted", undefined, []],
  ["Chhattisgarh", "State", "State law", "Chhattisgarh Rajya Upcharyagriha Tatha Rogopchar Sambandhi Sthapnaye Anugyapan Adhiniyam, 2010 (to confirm)", []],
  ["Goa", "State", "Needs verification", undefined, ["Deen Dayal Swasthya Seva Yojana"]],
  ["Gujarat", "State", "State law", "Gujarat Clinical Establishments (Registration and Regulation) Act, 2021 (to confirm)", ["Mukhyamantri Amrutum (MA) Yojana"]],
  ["Haryana", "State", "Central Act adopted", undefined, ["Chirayu Haryana"]],
  ["Himachal Pradesh", "State", "Central Act adopted", undefined, ["HIMCARE"]],
  ["Jharkhand", "State", "Central Act adopted", undefined, []],
  ["Karnataka", "State", "State law", "Karnataka Private Medical Establishments Act, 2007 (to confirm)", ["Ayushman Bharat – Arogya Karnataka"]],
  ["Kerala", "State", "State law", "Kerala Clinical Establishments (Registration and Regulation) Act, 2018 (to confirm)", ["Karunya Arogya Suraksha Padhathi (KASP)"]],
  ["Madhya Pradesh", "State", "State law", "Madhya Pradesh Upcharyagriha Tatha Rujopchar Sambandhi Sthapnaye (Ragistrikaran Tatha Anugyapan) Adhiniyam, 1973 (to confirm)", []],
  ["Maharashtra", "State", "State law", "Maharashtra Nursing Homes Registration Act, 1949 (as amended) (to confirm)", ["Mahatma Jyotirao Phule Jan Arogya Yojana"]],
  ["Manipur", "State", "Needs verification", undefined, []],
  ["Meghalaya", "State", "Needs verification", undefined, ["Megha Health Insurance Scheme"]],
  ["Mizoram", "State", "Central Act adopted", undefined, []],
  ["Nagaland", "State", "Needs verification", undefined, []],
  ["Odisha", "State", "State law", "Odisha Clinical Establishments (Control and Regulation) Act, 1990 (to confirm)", ["Biju Swasthya Kalyan Yojana"]],
  ["Punjab", "State", "State law", "Punjab Clinical Establishments (Registration and Regulation) Act, 2020 (to confirm)", []],
  ["Rajasthan", "State", "Central Act adopted", undefined, ["Mukhyamantri Ayushman Arogya (MAA) Yojana"]],
  ["Sikkim", "State", "Central Act adopted", undefined, []],
  ["Tamil Nadu", "State", "State law", "Tamil Nadu Private Clinical Establishments (Regulation) Act, 1997 (to confirm)", ["Chief Minister's Comprehensive Health Insurance Scheme (CMCHIS)"]],
  ["Telangana", "State", "Central Act adopted", undefined, ["Aarogyasri"]],
  ["Tripura", "State", "Needs verification", undefined, []],
  ["Uttar Pradesh", "State", "Central Act adopted", undefined, []],
  ["Uttarakhand", "State", "Central Act adopted", undefined, ["Atal Ayushman Uttarakhand"]],
  ["West Bengal", "State", "State law", "West Bengal Clinical Establishments (Registration, Regulation and Transparency) Act, 2017 (to confirm)", ["Swasthya Sathi"]],
  ["Andaman and Nicobar Islands", "Union Territory", "Central Act adopted"],
  ["Chandigarh", "Union Territory", "Central Act adopted"],
  ["Dadra and Nagar Haveli and Daman and Diu", "Union Territory", "Central Act adopted"],
  ["Delhi", "Union Territory", "State law", "Delhi Nursing Homes Registration Act, 1953 (to confirm)", []],
  ["Jammu and Kashmir", "Union Territory", "Central Act adopted"],
  ["Ladakh", "Union Territory", "Central Act adopted"],
  ["Lakshadweep", "Union Territory", "Central Act adopted"],
  ["Puducherry", "Union Territory", "Central Act adopted"],
];

export const INDIAN_STATES = ROWS.map(([state]) => state);

export const DEFAULT_STATE_ROUTES: StateLegalRoute[] = ROWS.map(([state, kind, ceaStatus, stateLaw, schemes]) => ({
  id: `SLR-${state.replace(/[^A-Za-z]+/g, "-").toUpperCase()}`,
  state, kind, ceaStatus, stateLaw,
  healthAuthority: undefined,
  stateSchemes: schemes ?? [],
  grievanceChannels: ceaStatus === "Central Act adopted" ? [CEA_PORTAL] : [],
  sources: ceaStatus === "Central Act adopted" ? [CEA_SOURCE] : ceaStatus === "State law" ? ["MedAudit research — counsel to confirm the Act, its current amendments and the complaint authority"] : [],
  lastVerified: ceaStatus === "Central Act adopted" ? "2026-12-12" : undefined,
  enabled: false,
}));

/** National consumer routes. These are not hospital regulators and are shown in every state (PRD §2.2 "Consumer complaints"). */
export const NATIONAL_CONSUMER_ROUTES = [
  { name: "National Consumer Helpline (pre-litigation, not a court)", url: "https://consumerhelpline.gov.in/", phone: "1915", note: "Also on WhatsApp at 8800001915. You submit the complaint yourself." },
  { name: "e-Jagriti (file a case before a Consumer Commission)", url: "https://e-jagriti.gov.in/", note: "A legal proceeding. Consider advice from a qualified advocate; MedAudit is not a law firm." },
];
