export type Availability = "available" | "unavailable" | "out_of_stock";

export interface Ingredient {
  id: string;
  name: string;
  description?: string;
  unit?: string;
}

export interface RecipeLine {
  id: string; // ingredient id
  /** If an essential ingredient is unavailable the whole product is unavailable. Non-essential ones can be removed by the customer. */
  essential: boolean;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  category: "burgers" | "sides" | "cafe" | "shakes" | "drinks";
  /** Naira. null = price not set yet, product cannot be ordered. */
  price: number | null;
  sort: number;
  recipe: RecipeLine[];
}

export interface Extra {
  id: string;
  name: string;
  price: number;
  /** If set, the extra is unavailable whenever this ingredient is unavailable. */
  ingredientId?: string;
  sort: number;
}

export type OrderStatus =
  | "pending_confirmation"
  | "confirmed"
  | "processing"
  | "ready"
  | "completed"
  | "rejected"
  | "cancelled";

export type PaymentStatus =
  | "awaiting_payment"
  | "proof_submitted"
  | "confirmed"
  | "refund_due"
  | "refunded"
  | "unpaid_closed";

export interface OrderLine {
  productId: string;
  name: string;
  qty: number;
  unitPrice: number;
  removed: string[]; // ingredient names removed by customer
  choice?: string; // e.g. selected flavour
  extras: { id: string; name: string; price: number; qty: number }[];
  note?: string;
  lineTotal: number;
}

export interface HistoryEntry {
  at: number;
  type: "order" | "payment" | "note";
  from?: string;
  to?: string;
  by: string; // "customer" | staff name
  note?: string;
}

export interface Order {
  id: string;
  rev: number;
  trackToken: string;
  createdAt: number;
  updatedAt: number;
  customer: { name: string; phone: string; email?: string };
  lines: OrderLine[];
  subtotal: number;
  total: number;
  fulfilment: "pickup";
  pickup: { slotIso: string; slotLabel: string; slotKey: string };
  instructions?: string;
  status: OrderStatus;
  rejectReason?: string;
  payment: {
    method: "bank_transfer";
    status: PaymentStatus;
    claimedAt?: number;
    claimedSenderName?: string;
    confirmedAt?: number;
    confirmedBy?: string;
  };
  history: HistoryEntry[];
  staffNotes: { at: number; by: string; text: string }[];
}

export type Permission =
  | "orders.view"
  | "orders.confirm" // confirm / reject / cancel
  | "orders.prepare" // processing / ready / completed
  | "orders.notes"
  | "payments.verify"
  | "availability.manage";

export type StaffRole = "order_manager" | "kitchen" | "inventory" | "general";

export interface Account {
  id: string;
  email: string;
  name: string;
  role: "admin" | "staff";
  staffRole: StaffRole;
  permissions: Permission[];
  active: boolean;
  passwordHash: string;
  createdAt: number;
  lastLoginAt?: number;
}

export type SafeAccount = Omit<Account, "passwordHash">;

export interface DayHours {
  closed: boolean;
  open: string; // HH:MM, Africa/Lagos
  close: string;
}

export interface BusinessSettings {
  name: string;
  tagline: string;
  /** Phone line for phone orders; also the WhatsApp hand-off number for new orders. */
  orderPhone: string;
  whatsappNumber: string; // international, digits only e.g. 2348039928099
  email: string;
  address: string;
  lat: number | null;
  lng: number | null;
  placeId: string;
  mapsUrl: string;
  locationNote: string;
  pickupInstructions: string;
  prepMinutes: number;
  slotIntervalMin: number;
  maxOrdersPerSlot: number;
  acceptingOrders: boolean;
  requirePaymentBeforePreparing: boolean;
  hours: Record<"sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat", DayHours>;
  bank: { bankName: string; accountNumber: string; accountName: string };
  instagram: string;
}

export interface CatalogEntryView {
  id: string;
  name: string;
  description: string;
  category: Product["category"];
  price: number | null;
  available: boolean;
  /** Customer-facing reason when not available. */
  reason?: string;
  /** A required pick-one choice (e.g. soft drink flavour). Each option follows an ingredient's availability. */
  choice?: { label: string; options: { id: string; name: string; available: boolean }[] };
  removable: { id: string; name: string }[];
  /** Non-essential ingredients that are currently missing and will be left out. */
  without: string[];
}

export interface ExtraView {
  id: string;
  name: string;
  price: number;
  available: boolean;
  reason?: string;
}

export interface MenuView {
  products: CatalogEntryView[];
  extras: ExtraView[];
  generatedAt: number;
}
