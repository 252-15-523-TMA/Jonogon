import { TRANSPORT_ROUTES } from "@/app/transport-data";

export type FeeScheduleEntry = {
  id: string;
  category: "passport" | "nid" | "driving" | "birth" | "land" | "police";
  nameBn: string;
  nameEn: string;
  regularFeeBdt: number;
  urgentFeeBdt: number;
  regularDaysBn: string;
  regularDaysEn: string;
  urgentDaysBn: string;
  urgentDaysEn: string;
  challanCode: string;
  vatIncluded: boolean;
  officialPortal: string;
};

export const OFFICIAL_FEE_SCHEDULE: FeeScheduleEntry[] = [
  {
    id: "passport-48-5",
    category: "passport",
    nameBn: "ই-পাসপোর্ট (৪৮ পৃষ্ঠা, ৫ বছর মেয়াদ)",
    nameEn: "e-Passport (48 Pages, 5-Year Validity)",
    regularFeeBdt: 4025,
    urgentFeeBdt: 6325,
    regularDaysBn: "১৫-২১ কার্যদিবস",
    regularDaysEn: "15-21 Working Days",
    urgentDaysBn: "৩-৭ কার্যদিবস",
    urgentDaysEn: "3-7 Working Days",
    challanCode: "1-0601-0000-1847",
    vatIncluded: true,
    officialPortal: "https://www.epassport.gov.bd/",
  },
  {
    id: "passport-48-10",
    category: "passport",
    nameBn: "ই-পাসপোর্ট (৪৮ পৃষ্ঠা, ১০ বছর মেয়াদ)",
    nameEn: "e-Passport (48 Pages, 10-Year Validity)",
    regularFeeBdt: 5750,
    urgentFeeBdt: 8050,
    regularDaysBn: "১৫-২১ কার্যদিবস",
    regularDaysEn: "15-21 Working Days",
    urgentDaysBn: "৩-৭ কার্যদিবস",
    urgentDaysEn: "3-7 Working Days",
    challanCode: "1-0601-0000-1847",
    vatIncluded: true,
    officialPortal: "https://www.epassport.gov.bd/",
  },
  {
    id: "passport-64-10",
    category: "passport",
    nameBn: "ই-পাসপোর্ট (৬৪ পৃষ্ঠা, ১০ বছর মেয়াদ)",
    nameEn: "e-Passport (64 Pages, 10-Year Validity)",
    regularFeeBdt: 8050,
    urgentFeeBdt: 10350,
    regularDaysBn: "১৫-২১ কার্যদিবস",
    regularDaysEn: "15-21 Working Days",
    urgentDaysBn: "৩-৭ কার্যদিবস",
    urgentDaysEn: "3-7 Working Days",
    challanCode: "1-0601-0000-1847",
    vatIncluded: true,
    officialPortal: "https://www.epassport.gov.bd/",
  },
  {
    id: "nid-reissue",
    category: "nid",
    nameBn: "জাতীয় পরিচয়পত্র (NID) সংশোধন ও রি-ইস্যু",
    nameEn: "NID Correction & Reissue",
    regularFeeBdt: 230,
    urgentFeeBdt: 345,
    regularDaysBn: "৭-১৫ কার্যদিবস",
    regularDaysEn: "7-15 Working Days",
    urgentDaysBn: "২-৩ কার্যদিবস",
    urgentDaysEn: "2-3 Working Days",
    challanCode: "1-1141-0000-2366",
    vatIncluded: true,
    officialPortal: "https://services.nidw.gov.bd/nid-pub/",
  },
  {
    id: "driving-license",
    category: "driving",
    nameBn: "স্মার্টকার্ড ড্রাইভিং লাইসেন্স (পেশাদার)",
    nameEn: "Smartcard Driving License (Professional)",
    regularFeeBdt: 1680,
    urgentFeeBdt: 2530,
    regularDaysBn: "৩০ কার্যদিবস",
    regularDaysEn: "30 Working Days",
    urgentDaysBn: "৭-১০ কার্যদিবস",
    urgentDaysEn: "7-10 Working Days",
    challanCode: "1-3431-0000-2043",
    vatIncluded: true,
    officialPortal: "https://bsp.brta.gov.bd/",
  },
  {
    id: "police-clearance",
    category: "police",
    nameBn: "পুলিশ ক্লিয়ারেন্স সার্টিফিকেট (PCC)",
    nameEn: "Police Clearance Certificate (PCC)",
    regularFeeBdt: 500,
    urgentFeeBdt: 500,
    regularDaysBn: "৭-১৪ কার্যদিবস",
    regularDaysEn: "7-14 Working Days",
    urgentDaysBn: "প্রযোজ্য নয় (একই ফি)",
    urgentDaysEn: "Standard queue only",
    challanCode: "1-2211-0000-2681",
    vatIncluded: false,
    officialPortal: "https://pcc.police.gov.bd/",
  },
  {
    id: "land-mutation",
    category: "land",
    nameBn: "ই-নামজারি (মিউটেশন ও ডিসিআর ফি)",
    nameEn: "e-Mutation (Application + DCR Fee)",
    regularFeeBdt: 1170,
    urgentFeeBdt: 1170,
    regularDaysBn: "২৮ কার্যদিবস",
    regularDaysEn: "28 Working Days",
    urgentDaysBn: "প্রযোজ্য নয়",
    urgentDaysEn: "Standard statutory SLA",
    challanCode: "1-4637-0000-1825",
    vatIncluded: false,
    officialPortal: "https://mutation.land.gov.bd/",
  },
];

export type BazaarCommodity = {
  id: string;
  itemBn: string;
  itemEn: string;
  categoryBn: string;
  categoryEn: string;
  tcbPrice: number;
  marketPrice: number;
  unitBn: string;
  unitEn: string;
  /** 14-day retail market price history in BDT for time-series anomaly detection & OLS forecast */
  history14d: number[];
  sourceNoteEn: string;
  sourceNoteBn: string;
};

export const BAZAAR_COMMODITIES: BazaarCommodity[] = [
  {
    id: "eggs-dozen",
    itemBn: "ফার্মের মুরগির ডিম (ডজন)",
    itemEn: "Farm Chicken Eggs (Dozen)",
    categoryBn: "প্রোটিন ও ডিম",
    categoryEn: "Protein & Eggs",
    tcbPrice: 145,
    marketPrice: 164,
    unitBn: "ডজন",
    unitEn: "dozen",
    history14d: [144, 145, 146, 145, 147, 148, 149, 148, 150, 152, 154, 157, 160, 164],
    sourceNoteEn: "DAM / TCB Benchmark Reference",
    sourceNoteBn: "কৃষি বিপণন অধিদপ্তর / টিসিবি নির্দেশক",
  },
  {
    id: "local-onion",
    itemBn: "দেশি পেঁয়াজ (কেজি)",
    itemEn: "Local Onion (Kg)",
    categoryBn: "মসলা ও সবজি",
    categoryEn: "Spices & Vegetables",
    tcbPrice: 110,
    marketPrice: 115,
    unitBn: "কেজি",
    unitEn: "kg",
    history14d: [112, 113, 112, 114, 113, 112, 114, 113, 115, 114, 115, 114, 116, 115],
    sourceNoteEn: "TCB Daily Essential Snapshot",
    sourceNoteBn: "টিসিবি দৈনিক বাজার দর",
  },
  {
    id: "soybean-oil",
    itemBn: "সয়াবিন তেল (১ লিটার বোতল)",
    itemEn: "Soybean Oil (1L Bottle)",
    categoryBn: "ভোজ্যতেল",
    categoryEn: "Edible Oil",
    tcbPrice: 167,
    marketPrice: 173,
    unitBn: "বোতল",
    unitEn: "bottle",
    history14d: [167, 167, 168, 168, 168, 169, 169, 170, 170, 171, 171, 172, 172, 173],
    sourceNoteEn: "Ministry of Commerce MRP Cap",
    sourceNoteBn: "বাণিজ্য মন্ত্রণালয় নির্ধারিত সর্বোচ্চ খুচরা মূল্য",
  },
  {
    id: "cardinal-potato",
    itemBn: "আলু (কার্ডিনাল কেজি)",
    itemEn: "Potato (Cardinal Kg)",
    categoryBn: "সবজি",
    categoryEn: "Vegetables",
    tcbPrice: 55,
    marketPrice: 68,
    unitBn: "কেজি",
    unitEn: "kg",
    history14d: [54, 55, 55, 56, 56, 57, 58, 58, 59, 60, 62, 63, 65, 68],
    sourceNoteEn: "TCB Retail Price Band",
    sourceNoteBn: "টিসিবি খুচরা মূল্যসীমা",
  },
  {
    id: "najirshail-rice",
    itemBn: "নাজিরশাইল চাল (কেজি)",
    itemEn: "Najirshail Rice (Kg)",
    categoryBn: "খাদ্যশস্য",
    categoryEn: "Grains & Rice",
    tcbPrice: 72,
    marketPrice: 75,
    unitBn: "কেজি",
    unitEn: "kg",
    history14d: [73, 73, 74, 73, 74, 74, 74, 75, 74, 74, 75, 75, 75, 75],
    sourceNoteEn: "Food Directorate Reference",
    sourceNoteBn: "খাদ্য অধিদপ্তর নির্দেশক",
  },
  {
    id: "red-lentil",
    itemBn: "মসুর ডাল (মাঝারি কেজি)",
    itemEn: "Red Lentils / Masoor Dal (Kg)",
    categoryBn: "ডাল",
    categoryEn: "Pulses",
    tcbPrice: 105,
    marketPrice: 118,
    unitBn: "কেজি",
    unitEn: "kg",
    history14d: [108, 108, 109, 110, 110, 111, 112, 112, 113, 114, 115, 116, 117, 118],
    sourceNoteEn: "TCB Open Market Sale Reference",
    sourceNoteBn: "টিসিবি ওএমএস নির্দেশক",
  },
];

export type OfficialPortalEntry = {
  id: string;
  nameBn: string;
  nameEn: string;
  domain: string;
  url: string;
  agencyBn: string;
  agencyEn: string;
};

export const OFFICIAL_PORTALS: OfficialPortalEntry[] = [
  { id: "bangladesh-gov", nameBn: "বাংলাদেশ জাতীয় তথ্য বাতায়ন", nameEn: "Bangladesh National Portal", domain: "bangladesh.gov.bd", url: "https://bangladesh.gov.bd/", agencyBn: "এটুআই / মন্ত্রিপরিষদ বিভাগ", agencyEn: "a2i / Cabinet Division" },
  { id: "epassport", nameBn: "ই-পাসপোর্ট পোর্টাল", nameEn: "e-Passport Portal", domain: "epassport.gov.bd", url: "https://www.epassport.gov.bd/", agencyBn: "ইমিগ্রেশন ও পাসপোর্ট অধিদপ্তর", agencyEn: "DIP" },
  { id: "nidw", nameBn: "জাতীয় পরিচয়পত্র সেবা", nameEn: "NID Service Portal", domain: "services.nidw.gov.bd", url: "https://services.nidw.gov.bd/nid-pub/", agencyBn: "বাংলাদেশ নির্বাচন কমিশন", agencyEn: "Election Commission" },
  { id: "bdris", nameBn: "জন্ম ও মৃত্যু নিবন্ধন (BDRIS)", nameEn: "Birth & Death Registration (BDRIS)", domain: "bdris.gov.bd", url: "https://bdris.gov.bd/", agencyBn: "রেজিস্ট্রার জেনারেলের কার্যালয়", agencyEn: "Office of the Registrar General" },
  { id: "brta", nameBn: "বিআরটিএ সার্ভিস পোর্টাল", nameEn: "BRTA Service Portal", domain: "bsp.brta.gov.bd", url: "https://bsp.brta.gov.bd/", agencyBn: "বাংলাদেশ সড়ক পরিবহন কর্তৃপক্ষ", agencyEn: "BRTA" },
  { id: "land-mutation", nameBn: "ই-নামজারি পোর্টাল", nameEn: "Land e-Mutation Portal", domain: "mutation.land.gov.bd", url: "https://mutation.land.gov.bd/", agencyBn: "ভূমি মন্ত্রণালয়", agencyEn: "Ministry of Land" },
  { id: "pcc-police", nameBn: "পুলিশ ক্লিয়ারেন্স পোর্টাল", nameEn: "Police Clearance Portal", domain: "pcc.police.gov.bd", url: "https://pcc.police.gov.bd/", agencyBn: "বাংলাদেশ পুলিশ", agencyEn: "Bangladesh Police" },
  { id: "etaxnbr", nameBn: "এনবিআর ই-ট্যাক্স পোর্টাল", nameEn: "NBR eTax Portal", domain: "etaxnbr.gov.bd", url: "https://etaxnbr.gov.bd/", agencyBn: "জাতীয় রাজস্ব বোর্ড", agencyEn: "NBR" },
  { id: "grs", nameBn: "অভিযোগ প্রতিকার ব্যবস্থা (GRS)", nameEn: "Grievance Redress System (GRS)", domain: "grs.gov.bd", url: "https://grs.gov.bd/", agencyBn: "মন্ত্রিপরিষদ বিভাগ", agencyEn: "Cabinet Division" },
  { id: "dmtcl", nameBn: "ঢাকা মেট্রোরেল (DMTCL)", nameEn: "Dhaka Metro Rail (DMTCL)", domain: "dmtcl.gov.bd", url: "https://dmtcl.gov.bd/", agencyBn: "ঢাকা ম্যাস ট্রানজিট কোম্পানি", agencyEn: "DMTCL" },
];

export type VerifiedCivicNotice = {
  id: string;
  publishedAt: string;
  category: "circular" | "advisory" | "bazaar" | "transport";
  titleBn: string;
  titleEn: string;
  summaryBn: string;
  summaryEn: string;
  sourceNameBn: string;
  sourceNameEn: string;
  sourceUrl: string;
  keywords: string[];
};

export const VERIFIED_CIVIC_NOTICES: VerifiedCivicNotice[] = [
  {
    id: "notice-achallan-portal",
    publishedAt: "2026-12-10T09:00:00Z",
    category: "circular",
    titleBn: "সরকারি ফি পরিশোধে শুধুমাত্র অনুমোদিত এ-চালান (A-Challan) ব্যবহার করুন",
    titleEn: "Use only official A-Challan / portal payment channels for government fees",
    summaryBn: "ই-পাসপোর্ট, বিআরটিএ ও পুলিশ ক্লিয়ারেন্সের সরকারি ফি কখনো ব্যক্তিগত বিকাশ বা নগদ নম্বরে পাঠাবেন না। প্রতিটি সেবার নির্ধারিত চালান কোড ও সরকারি গেটওয়ে ব্যবহার করুন।",
    summaryEn: "Never transfer e-Passport, BRTA, or Police Clearance fees to personal mobile wallets. Use official A-Challan codes or authorized payment gateways on .gov.bd portals.",
    sourceNameBn: "অর্থ বিভাগ — এ-চালান পোর্টাল",
    sourceNameEn: "Finance Division — A-Challan Portal",
    sourceUrl: "https://achallan.gov.bd/",
    keywords: ["fee", "challan", "payment", "bkash", "nagad", "ফি", "চালান", "টাকা", "পেমেন্ট"],
  },
  {
    id: "notice-bdris-everify",
    publishedAt: "2026-12-08T08:30:00Z",
    category: "advisory",
    titleBn: "ই-পাসপোর্ট ও এনআইডি আবেদনের আগে জন্মসনদ অনলাইন (BDRIS) যাচাই আবশ্যক",
    titleEn: "Verify 17-digit Birth Registration on BDRIS eVerify before Passport or NID applications",
    summaryBn: "হাতে লেখা পুরোনো জন্মসনদ দিয়ে নতুন পাসপোর্ট বা এনআইডি আবেদন বাতিল হতে পারে। আবেদনের আগে everify.bdris.gov.bd-এ আপনার ১৭ সংখ্যার সনদ যাচাই করে নিন।",
    summaryEn: "Handwritten birth certificates may cause rejections. Verify that your 17-digit registration appears accurately in BDRIS eVerify before applying for NID or e-Passport.",
    sourceNameBn: "রেজিস্ট্রার জেনারেলের কার্যালয় (BDRIS)",
    sourceNameEn: "Office of the Registrar General (BDRIS)",
    sourceUrl: "https://everify.bdris.gov.bd/",
    keywords: ["birth", "bdris", "everify", "17 digit", "জন্মনিবন্ধন", "জন্মসনদ", "যাচাই"],
  },
  {
    id: "notice-remittance-incentive",
    publishedAt: "2026-12-05T10:15:00Z",
    category: "circular",
    titleBn: "বৈধ ব্যাংকিং চ্যানেলে রেমিট্যান্সে ২.৫% সরকারি নগদ প্রণোদনা অব্যাহত",
    titleEn: "2.5% official government cash incentive continues on formal banking remittances",
    summaryBn: "বাংলাদেশ ব্যাংকের নীতিমালা অনুযায়ী অনুমোদিত ব্যাংক ও মানি ট্রান্সফার অপারেটরের মাধ্যমে পাঠানো রেমিট্যান্সে ২.৫% প্রণোদনা সরাসরি প্রাপকের হিসাবে যুক্ত হয়।",
    summaryEn: "Under Bangladesh Bank guidelines, remittances routed through licensed banking channels receive a 2.5% cash incentive credited directly to the beneficiary.",
    sourceNameBn: "বাংলাদেশ ব্যাংক",
    sourceNameEn: "Bangladesh Bank",
    sourceUrl: "https://www.bb.org.bd/",
    keywords: ["remittance", "2.5%", "incentive", "nrb", "bank", "রেমিট্যান্স", "প্রণোদনা", "প্রবাসী"],
  },
  {
    id: "notice-metro-mrt6",
    publishedAt: "2026-12-02T07:00:00Z",
    category: "transport",
    titleBn: "এমআরটি পাস ও র‍্যাপিড পাসে মেট্রোরেল ভাড়ায় ১০% ছাড়",
    titleEn: "10% fare discount on Dhaka Metro Rail (MRT-6) with MRT Pass or Rapid Pass",
    summaryBn: "উত্তরা উত্তর থেকে মতিঝিল রুটে একক যাত্রার টিকিটের তুলনায় এমআরটি পাস ও র‍্যাপিড পাস ব্যবহারকারীরা ১০% ভাড়া ছাড় পান।",
    summaryEn: "Commuters using MRT Pass or Rapid Pass receive a 10% discount compared to single-journey tickets on the Uttara North – Motijheel corridor.",
    sourceNameBn: "ঢাকা ম্যাস ট্রানজিট কোম্পানি (DMTCL)",
    sourceNameEn: "Dhaka Mass Transit Company Ltd (DMTCL)",
    sourceUrl: "https://dmtcl.gov.bd/",
    keywords: ["metro", "mrt", "rapid pass", "dmtcl", "fare", "মেট্রো", "র‍্যাপিড পাস", "ভাড়া"],
  },
  {
    id: "notice-tcb-bazaar",
    publishedAt: "2026-12-12T06:00:00Z",
    category: "bazaar",
    titleBn: "নিত্যপ্রয়োজনীয় পণ্যের টিসিবি বাজার মূল্য পর্যবেক্ষণ সতর্কতা",
    titleEn: "TCB essential commodity retail spread monitoring advisory",
    summaryBn: "ডিম ও আলুর খুচরা বাজারে মৌসুমী মূল্যবৃদ্ধি দেখা গেছে। নির্ধারিত মূল্যের চেয়ে বেশি দামে পণ্য বিক্রি হলে জাতীয় ভোক্তা-অধিকার সংরক্ষণ অধিদপ্তরের হটলাইন ১৬১২১-এ অভিযোগ করুন।",
    summaryEn: "Seasonal retail price spikes observed for farm eggs and potatoes. Report overpricing above MRP to DNCRP hotline 16121.",
    sourceNameBn: "টিসিবি ও ভোক্তা অধিকার (DNCRP)",
    sourceNameEn: "TCB & DNCRP",
    sourceUrl: "https://dncrp.gov.bd/",
    keywords: ["tcb", "price", "egg", "potato", "bazaar", "market", "দাম", "ডিম", "আলু", "বাজার"],
  },
];

export type DocumentGraphNode = {
  id: string;
  labelBn: string;
  labelEn: string;
  agencyBn: string;
  agencyEn: string;
  tier: number;
  portalUrl: string;
  timeEstimateEn: string;
  timeEstimateBn: string;
};

export type DocumentGraphEdge = {
  from: string;
  to: string;
  requirementBn: string;
  requirementEn: string;
};

export const DOCUMENT_GRAPH_NODES: DocumentGraphNode[] = [
  { id: "birth-cert", labelBn: "১৭-সংখ্যার ডিজিটাল জন্মসনদ", labelEn: "17-Digit Birth Certificate (BDRIS)", agencyBn: "রেজিস্ট্রার জেনারেল (BDRIS)", agencyEn: "Registrar General (BDRIS)", tier: 1, portalUrl: "https://bdris.gov.bd/", timeEstimateBn: "৭-১৫ কার্যদিবস", timeEstimateEn: "7-15 working days" },
  { id: "parents-nid", labelBn: "পিতা-মাতার এনআইডি (NID)", labelEn: "Parents' NID Records", agencyBn: "নির্বাচন কমিশন", agencyEn: "Election Commission", tier: 1, portalUrl: "https://services.nidw.gov.bd/nid-pub/", timeEstimateBn: "পূর্বনির্ধারিত", timeEstimateEn: "Prerequisite" },
  { id: "nid", labelBn: "জাতীয় পরিচয়পত্র (NID / স্মার্টকার্ড)", labelEn: "National ID (NID / Smart Card)", agencyBn: "নির্বাচন কমিশন (NID Wing)", agencyEn: "Election Commission", tier: 2, portalUrl: "https://services.nidw.gov.bd/nid-pub/", timeEstimateBn: "১৫-৩০ কার্যদিবস", timeEstimateEn: "15-30 working days" },
  { id: "sim-bio", labelBn: "NID-নিবন্ধিত বায়োমেট্রিক মোবাইল নম্বর", labelEn: "Biometric NID-Registered Mobile SIM", agencyBn: "টেলিকম অপারেটর", agencyEn: "Telecom Operator", tier: 3, portalUrl: "https://bangladesh.gov.bd/", timeEstimateBn: "তাৎক্ষণিক", timeEstimateEn: "Instant" },
  { id: "epassport", labelBn: "ই-পাসপোর্ট (e-Passport)", labelEn: "e-Passport", agencyBn: "ইমিগ্রেশন ও পাসপোর্ট অধিদপ্তর", agencyEn: "DIP", tier: 3, portalUrl: "https://www.epassport.gov.bd/", timeEstimateBn: "১৫-২১ কার্যদিবস", timeEstimateEn: "15-21 working days" },
  { id: "etin", labelBn: "ই-টিআইএন (e-TIN) ও আয়কর সনদ", labelEn: "e-TIN & Income Tax Certificate", agencyBn: "জাতীয় রাজস্ব বোর্ড (NBR)", agencyEn: "NBR", tier: 4, portalUrl: "https://etaxnbr.gov.bd/", timeEstimateBn: "তাৎক্ষণিক অনলাইন", timeEstimateEn: "Instant online" },
  { id: "driving", labelBn: "স্মার্ট ড্রাইভিং লাইসেন্স", labelEn: "Smartcard Driving Licence", agencyBn: "বিআরটিএ (BRTA)", agencyEn: "BRTA", tier: 4, portalUrl: "https://bsp.brta.gov.bd/", timeEstimateBn: "৩০+ কার্যদিবস", timeEstimateEn: "30+ working days" },
  { id: "pcc", labelBn: "পুলিশ ক্লিয়ারেন্স সার্টিফিকেট (PCC)", labelEn: "Police Clearance Certificate", agencyBn: "বাংলাদেশ পুলিশ", agencyEn: "Bangladesh Police", tier: 4, portalUrl: "https://pcc.police.gov.bd/", timeEstimateBn: "৭-১৪ কার্যদিবস", timeEstimateEn: "7-14 working days" },
  { id: "mutation", labelBn: "জমির ই-নামজারি ও খতিয়ান", labelEn: "Land e-Mutation & Khatian", agencyBn: "ভূমি মন্ত্রণালয়", agencyEn: "Ministry of Land", tier: 4, portalUrl: "https://mutation.land.gov.bd/", timeEstimateBn: "২৮ কার্যদিবস", timeEstimateEn: "28 working days" },
];

export const DOCUMENT_GRAPH_EDGES: DocumentGraphEdge[] = [
  { from: "parents-nid", to: "birth-cert", requirementBn: "শিশুর জন্মনিবন্ধনে বাবা-মায়ের ডিজিটাল এনআইডি ও জন্মসনদ প্রয়োজন", requirementEn: "Parents' NID records required for BDRIS registration" },
  { from: "birth-cert", to: "nid", requirementBn: "নতুন ভোটার নিবন্ধনে ১৭ সংখ্যার অনলাইন জন্মসনদ আবশ্যক", requirementEn: "17-digit online birth certificate required for new NID" },
  { from: "birth-cert", to: "epassport", requirementBn: "১৮ বছরের নিচে হলে জন্মসনদ দিয়ে ই-পাসপোর্ট আবেদন করা যায়", requirementEn: "Applicants under 18 apply using English birth certificate" },
  { from: "nid", to: "epassport", requirementBn: "১৮+ নাগরিকের ই-পাসপোর্টের জন্য বৈধ এনআইডি আবশ্যক", requirementEn: "Valid NID mandatory for adult e-Passport application" },
  { from: "nid", to: "sim-bio", requirementBn: "সিম নিবন্ধন ও সরকারি পোর্টালে OTP পেতে এনআইডি-যুক্ত সিম লাগে", requirementEn: "NID-linked mobile SIM required for government OTPs" },
  { from: "nid", to: "etin", requirementBn: "ই-টিআইএন নিবন্ধনের মূল ভিত্তি এনআইডি", requirementEn: "NID serves as primary identity for NBR e-TIN" },
  { from: "sim-bio", to: "etin", requirementBn: "NBR OTP যাচাইয়ের জন্য NID-নিবন্ধিত মোবাইল নম্বর প্রয়োজন", requirementEn: "NID-registered mobile required for NBR OTP verification" },
  { from: "nid", to: "driving", requirementBn: "BRTA পোর্টালে লার্নার লাইসেন্সের জন্য এনআইডি আবশ্যক", requirementEn: "NID required for BRTA learner licence application" },
  { from: "sim-bio", to: "driving", requirementBn: "BRTA অ্যাকাউন্ট নিবন্ধনে নিজের এনআইডি-ভিত্তিক মোবাইল নম্বর আবশ্যক", requirementEn: "BRTA portal requires a SIM registered to your NID" },
  { from: "epassport", to: "pcc", requirementBn: "পুলিশ ক্লিয়ারেন্সের জন্য কমপক্ষে ৩ মাস মেয়াদসহ পাসপোর্ট আবশ্যক", requirementEn: "Valid passport (with >= 3 months validity) required for PCC" },
  { from: "nid", to: "mutation", requirementBn: "ই-নামজারি আবেদনে আবেদনকারীর এনআইডি যাচাই করা হয়", requirementEn: "Applicant NID verification required for Land e-Mutation" },
];

export type CivicKnowledgeChunk = {
  id: string;
  category: "service" | "fee" | "transport" | "notice";
  titleBn: string;
  titleEn: string;
  contentEn: string;
  contentBn: string;
  url: string;
};

export const CIVIC_KNOWLEDGE_CHUNKS: CivicKnowledgeChunk[] = [
  {
    id: "guide-birth",
    category: "service",
    titleBn: "জন্ম ও মৃত্যু নিবন্ধন (BDRIS)",
    titleEn: "Birth & Death Registration (BDRIS)",
    contentEn: "Apply, correct, reprint, or verify a 17-digit birth record on BDRIS (bdris.gov.bd) and eVerify (everify.bdris.gov.bd). Parents' NID details and place of birth documents are needed.",
    contentBn: "BDRIS (bdris.gov.bd) এবং eVerify (everify.bdris.gov.bd)-এ ১৭ সংখ্যার জন্মসনদ আবেদন, সংশোধন, পুনর্মুদ্রণ ও যাচাই করা যায়।",
    url: "https://bdris.gov.bd/",
  },
  {
    id: "guide-passport",
    category: "service",
    titleBn: "ই-পাসপোর্ট আবেদন ও অবস্থা",
    titleEn: "e-Passport Application & Status",
    contentEn: "Apply online at epassport.gov.bd using NID (for adults 18+) or English birth certificate (under 18). Regular 48-page 5-year fee is 4,025 BDT (Urgent 6,325 BDT); 10-year is 5,750 BDT (Urgent 8,050 BDT) including VAT.",
    contentBn: "epassport.gov.bd পোর্টালে NID বা ইংরেজি জন্মসনদ দিয়ে আবেদন করুন। ৪৮ পৃষ্ঠা ৫ বছর নিয়মিত ফি ৪,০২৫ টাকা (জরুরি ৬,৩২৫ টাকা), ১০ বছর ৫,৭৫০ টাকা (জরুরি ৮,০৫০ টাকা)।",
    url: "https://www.epassport.gov.bd/",
  },
  {
    id: "guide-nid",
    category: "service",
    titleBn: "জাতীয় পরিচয়পত্র (NID)",
    titleEn: "National ID (NID) Services",
    contentEn: "Claim an online account, apply for new voter registration, request corrections, or check Smart Card status at services.nidw.gov.bd/nid-pub/. Correction/reissue fee starts around 230 BDT regular, 345 BDT urgent.",
    contentBn: "services.nidw.gov.bd/nid-pub/ পোর্টালে নতুন ভোটার আবেদন, অ্যাকাউন্ট দাবি, সংশোধন ও স্মার্টকার্ডের অবস্থা দেখা যায়। সংশোধন/রি-ইস্যু ফি ২৩০ টাকা (জরুরি ৩৪৫ টাকা)।",
    url: "https://services.nidw.gov.bd/nid-pub/",
  },
  {
    id: "guide-driving",
    category: "service",
    titleBn: "ড্রাইভিং লাইসেন্স ও বিআরটিএ (BRTA)",
    titleEn: "Driving Licence & BRTA Services",
    contentEn: "Register on bsp.brta.gov.bd using your NID, date of birth, and NID-registered mobile SIM. Start with a Learner License, pass driving tests, then apply for Smart Card. Professional licence fee approx 1,680 BDT.",
    contentBn: "bsp.brta.gov.bd পোর্টালে NID ও NID-নিবন্ধিত মোবাইল নম্বর দিয়ে নিবন্ধন করে লার্নার লাইসেন্স ও স্মার্টকার্ড আবেদন করুন।",
    url: "https://bsp.brta.gov.bd/",
  },
  {
    id: "guide-land",
    category: "service",
    titleBn: "ভূমি খতিয়ান ও ই-নামজারি",
    titleEn: "Land Khatian (e-Porcha) & e-Mutation",
    contentEn: "Search khatian records on e-porcha.com by division, district, upazila, mouza, and khatian/plot number. Apply for land mutation after ownership change at mutation.land.gov.bd (fee ~1,170 BDT including DCR, 28 working days SLA).",
    contentBn: "e-porcha.com-এ খতিয়ান খুঁজুন এবং মালিকানা বদলের পর mutation.land.gov.bd-এ ই-নামজারি আবেদন করুন।",
    url: "https://mutation.land.gov.bd/",
  },
  {
    id: "guide-pcc",
    category: "service",
    titleBn: "পুলিশ ক্লিয়ারেন্স সার্টিফিকেট",
    titleEn: "Police Clearance Certificate (PCC)",
    contentEn: "Register and apply at pcc.police.gov.bd. Requires a valid passport matching your address and an official A-Challan deposit of 500 BDT (code 1-2211-0000-2681).",
    contentBn: "pcc.police.gov.bd পোর্টালে পাসপোর্ট অনুযায়ী তথ্য ও ৫০০ টাকার সরকারি চালান জমা দিয়ে পুলিশ ক্লিয়ারেন্স আবেদন করুন।",
    url: "https://pcc.police.gov.bd/",
  },
  {
    id: "guide-tax",
    category: "service",
    titleBn: "ই-টিআইএন ও আয়কর রিটার্ন",
    titleEn: "e-TIN & Income Tax Return (NBR)",
    contentEn: "Register for e-TIN or submit annual e-Return online at etaxnbr.gov.bd using NID and an NID-registered mobile number.",
    contentBn: "etaxnbr.gov.bd পোর্টালে NID ও নিবন্ধিত মোবাইল নম্বর ব্যবহার করে ই-টিআইএন ও আয়কর রিটার্ন দাখিল করুন।",
    url: "https://etaxnbr.gov.bd/",
  },
  {
    id: "guide-grs",
    category: "service",
    titleBn: "সরকারি অভিযোগ প্রতিকার (GRS)",
    titleEn: "Government Grievance Redress System (GRS)",
    contentEn: "Submit and track official complaints against public offices or staff at grs.gov.bd or call national helpline 333 / anti-corruption hotline 106.",
    contentBn: "সরকারি দপ্তরের সেবার অনিয়ম বা অভিযোগ জানাতে grs.gov.bd ব্যবহার করুন অথবা ৩৩৩ বা দুদক ১০৬ হটলাইনে কল করুন।",
    url: "https://grs.gov.bd/",
  },
  ...TRANSPORT_ROUTES.map((route) => ({
    id: `transport-${route.id}`,
    category: "transport" as const,
    titleBn: route.titleBn,
    titleEn: route.titleEn,
    contentEn: `${route.titleEn} (${route.operatorEn}): ${route.routeSummaryEn}. Distance: ${route.distanceKm} km, Duration: ${route.durationEn}, Hours: ${route.operatingHoursEn}. Stations: ${route.stations.map((s) => s.nameEn).join(", ")}.`,
    contentBn: `${route.titleBn} (${route.operatorBn}): ${route.routeSummaryBn}। দূরত্ব: ${route.distanceKm} কিমি, সময়: ${route.durationBn}, চলাচল: ${route.operatingHoursBn}।`,
    url: route.sourceLinks[0]?.url || "https://bangladesh.gov.bd/",
  })),
];
