import { Type, type Static } from '@sinclair/typebox';

const object = <T extends Record<string, any>>(properties: T) =>
  Type.Object(properties, { additionalProperties: false });
export const StatusSchema = Type.Union(
  ['pending', 'accepted', 'preparing', 'ready', 'completed', 'rejected', 'cancelled'].map((v) =>
    Type.Literal(v),
  ),
);
export type OrderStatus =
  'pending' | 'accepted' | 'preparing' | 'ready' | 'completed' | 'rejected' | 'cancelled';
export type Role = 'admin' | 'barista' | 'kitchen';
export const OptionSchema = object({
  id: Type.String(),
  name: Type.String({ minLength: 1, maxLength: 80 }),
  price: Type.Integer({ minimum: 0, maximum: 100000 }),
  defaultActive: Type.Optional(Type.Boolean()),
});
export const OptionGroupSchema = object({
  id: Type.String(),
  name: Type.String({ minLength: 1, maxLength: 80 }),
  min: Type.Integer({ minimum: 0, maximum: 20 }),
  max: Type.Integer({ minimum: 1, maximum: 20 }),
  options: Type.Array(OptionSchema, { maxItems: 20 }),
});
export const CategorySchema = object({
  id: Type.String(),
  name: Type.String({ minLength: 1, maxLength: 80 }),
  sort: Type.Integer(),
  color: Type.String({ pattern: '^#[0-9a-fA-F]{6}$' }),
});
export const ProductInputSchema = object({
  name: Type.String({ minLength: 1, maxLength: 120 }),
  description: Type.String({ maxLength: 1000 }),
  categoryId: Type.String(),
  price: Type.Integer({ minimum: 0, maximum: 100000 }),
  available: Type.Boolean(),
  archived: Type.Boolean(),
  image: Type.String({ maxLength: 200 }),
  color: Type.String({ pattern: '^#[0-9a-fA-F]{6}$' }),
  sort: Type.Integer(),
  preparationSeconds: Type.Optional(Type.Integer({ minimum: 0, maximum: 86400 })),
  groups: Type.Array(OptionGroupSchema, { maxItems: 10 }),
});
export const ProductSchema = Type.Intersect([
  ProductInputSchema,
  Type.Object({ id: Type.String(), version: Type.Integer() }),
]);
export type ProductInput = Static<typeof ProductInputSchema>;
export type Product = ProductInput & { id: string; version: number };
export type Category = Static<typeof CategorySchema>;
export type OptionGroup = Static<typeof OptionGroupSchema>;
export const ScheduleSlotSchema = object({
  days: Type.Array(Type.Integer({ minimum: 0, maximum: 6 }), {
    minItems: 1,
    maxItems: 7,
    uniqueItems: true,
  }),
  mode: Type.Union([Type.Literal('automatic'), Type.Literal('manual'), Type.Literal('closed')]),
  start: Type.String({ pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$' }),
  end: Type.String({ pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$' }),
});
export const DisplaySettingsSchema = object({
  title: Type.String({ maxLength: 120 }),
  subtitle: Type.String({ maxLength: 200 }),
  footer: Type.String({ maxLength: 200 }),
  layout: Type.Union([Type.Literal('split'), Type.Literal('ready')]),
  background: Type.Union([Type.Literal('accent'), Type.Literal('light')]),
  columns: Type.Integer({ minimum: 1, maximum: 6 }),
  numberSize: Type.Integer({ minimum: 42, maximum: 120 }),
  animationSeconds: Type.Integer({ minimum: 3, maximum: 20 }),
  showLogo: Type.Boolean(),
  showClock: Type.Boolean(),
});
export const ReceiptSettingsSchema = object({
  logo: Type.Union([Type.Literal('full'), Type.Literal('small'), Type.Literal('none')]),
  logoWidth: Type.Integer({ minimum: 40, maximum: 280 }),
  paperWidth: Type.Union([Type.Literal('58'), Type.Literal('80'), Type.Literal('a4')]),
  fontSize: Type.Integer({ minimum: 10, maximum: 20 }),
  alignment: Type.Union([Type.Literal('left'), Type.Literal('center')]),
  divider: Type.Union([Type.Literal('solid'), Type.Literal('dashed'), Type.Literal('none')]),
  title: Type.String({ maxLength: 100 }),
  header: Type.String({ maxLength: 500 }),
  footer: Type.String({ maxLength: 500 }),
  showName: Type.Boolean(),
  showSubtitle: Type.Boolean(),
  showAddress: Type.Boolean(),
  showContact: Type.Boolean(),
  showDate: Type.Boolean(),
  showStatus: Type.Boolean(),
  showOptions: Type.Boolean(),
  showItemNotes: Type.Boolean(),
  showOrderNote: Type.Boolean(),
  showPrices: Type.Boolean(),
  showSource: Type.Boolean(),
  showTrackingLink: Type.Boolean(),
  compact: Type.Boolean(),
});
export const SettingsSchema = object({
  name: Type.String({ minLength: 1, maxLength: 80 }),
  subtitle: Type.String({ maxLength: 160 }),
  logo: Type.String({ maxLength: 200 }),
  smallLogo: Type.String({ maxLength: 200 }),
  address: Type.String({ maxLength: 500 }),
  contact: Type.String({ maxLength: 300 }),
  accentColor: Type.String({ pattern: '^#[0-9a-fA-F]{6}$' }),
  pricesEnabled: Type.Boolean(),
  autoAccept: Type.Boolean(),
  acceptanceMode: Type.Union([
    Type.Literal('manual'),
    Type.Literal('always'),
    Type.Literal('schedule'),
  ]),
  acceptanceSchedule: Type.Array(ScheduleSlotSchema, { maxItems: 100 }),
  outsideSchedule: Type.Union([
    Type.Literal('manual'),
    Type.Literal('closed'),
    Type.Literal('automatic'),
  ]),
  detailedPreparation: Type.Boolean(),
  display: DisplaySettingsSchema,
  receipt: ReceiptSettingsSchema,
  isOpen: Type.Boolean(),
  currency: Type.String({ pattern: '^[A-Z]{3}$' }),
  timezone: Type.String({ maxLength: 80 }),
  locale: Type.Union([Type.Literal('de'), Type.Literal('en')]),
});
export type Settings = Static<typeof SettingsSchema>;
export const CheckoutSchema = object({
  items: Type.Array(
    object({
      productId: Type.String(),
      version: Type.Integer(),
      quantity: Type.Integer({ minimum: 1, maximum: 20 }),
      optionIds: Type.Array(Type.String(), { maxItems: 100, uniqueItems: true }),
      note: Type.String({ maxLength: 300 }),
    }),
    { minItems: 1, maxItems: 50 },
  ),
  note: Type.String({ maxLength: 500 }),
});
export type Checkout = Static<typeof CheckoutSchema>;
export const TransitionSchema = object({
  status: StatusSchema,
  version: Type.Integer({ minimum: 1 }),
});
export const CredentialsSchema = object({
  username: Type.String({ minLength: 2, maxLength: 50 }),
  password: Type.String({ minLength: 12, maxLength: 200 }),
});
export const SetupSchema = object({
  ...CredentialsSchema.properties,
  code: Type.String({ maxLength: 100 }),
});
export const UserInputSchema = object({
  username: CredentialsSchema.properties.username,
  password: CredentialsSchema.properties.password,
  role: Type.Union([Type.Literal('admin'), Type.Literal('barista'), Type.Literal('kitchen')]),
});
export const PinSchema = object({ pin: Type.String({ pattern: '^[0-9]{6}$' }) });
export const EditLeaseSchema = object({
  version: Type.Integer({ minimum: 1 }),
  lease: Type.Optional(Type.String({ minLength: 32, maxLength: 100 })),
});
export const EditOrderSchema = object({
  ...CheckoutSchema.properties,
  version: Type.Integer({ minimum: 1 }),
  lease: Type.String({ minLength: 32, maxLength: 100 }),
});
export interface OrderItem {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  options: { id: string; name: string; price: number }[];
  note: string;
  preparationSeconds?: number;
}
export interface Order {
  id: string;
  number: number;
  status: OrderStatus;
  version: number;
  source: 'pos' | 'guest';
  items: OrderItem[];
  note: string;
  total: number;
  pricesEnabled: boolean;
  currency: string;
  createdAt: string;
  updatedAt: string;
  history: { status: OrderStatus; at: string; actor: string }[];
  editingUntil?: string;
  preparationSeconds?: number;
  preparationStartedAt?: string;
}
export interface Catalog {
  products: Product[];
  categories: Category[];
  settings: Settings;
  ordering?: { isOpen: boolean; autoAccept: boolean; inSchedule: boolean };
}
export interface Session {
  kind: 'staff' | 'guest' | 'display';
  username?: string;
  role?: Role;
}
export interface DisplayOrder {
  id: string;
  number: number;
  status: OrderStatus;
  createdAt: string;
}
export interface ChangeEvent {
  type: 'changed';
  resource: 'orders' | 'catalog' | 'settings';
  at: string;
  revision?: number;
}
export { terminalStatuses, nextStatuses } from './status.js';
export const SnapshotOptionSchema = object({
  id: Type.String(),
  name: Type.String(),
  price: Type.Integer(),
});
export const OrderItemSchema = object({
  productId: Type.String(),
  name: Type.String(),
  quantity: Type.Integer(),
  unitPrice: Type.Integer(),
  options: Type.Array(SnapshotOptionSchema),
  note: Type.String(),
  preparationSeconds: Type.Optional(Type.Integer({ minimum: 0 })),
});
export const HistorySchema = object({
  status: StatusSchema,
  at: Type.String(),
  actor: Type.String(),
});
export const OrderSchema = object({
  id: Type.String(),
  number: Type.Integer(),
  status: StatusSchema,
  version: Type.Integer(),
  source: Type.Union([Type.Literal('pos'), Type.Literal('guest')]),
  items: Type.Array(OrderItemSchema),
  note: Type.String(),
  total: Type.Integer(),
  pricesEnabled: Type.Boolean(),
  currency: Type.String(),
  createdAt: Type.String(),
  updatedAt: Type.String(),
  history: Type.Array(HistorySchema),
  editingUntil: Type.Optional(Type.String()),
  preparationSeconds: Type.Optional(Type.Integer({ minimum: 0 })),
  preparationStartedAt: Type.Optional(Type.String()),
});
export const CatalogSchema = object({
  products: Type.Array(
    Type.Object({ ...ProductInputSchema.properties, id: Type.String(), version: Type.Integer() }),
  ),
  categories: Type.Array(CategorySchema),
  settings: SettingsSchema,
  ordering: Type.Optional(
    object({ isOpen: Type.Boolean(), autoAccept: Type.Boolean(), inSchedule: Type.Boolean() }),
  ),
});
export const DisplayOrderSchema = object({
  id: Type.String(),
  number: Type.Integer(),
  status: StatusSchema,
  createdAt: Type.String(),
});
export const SessionSchema = object({
  kind: Type.String(),
  username: Type.Optional(Type.String()),
  role: Type.Optional(Type.String()),
});
export const InfoSchema = object({
  version: Type.String(),
  setupRequired: Type.Boolean(),
  sourceUrl: Type.String(),
  settings: SettingsSchema,
  ordering: object({
    isOpen: Type.Boolean(),
    autoAccept: Type.Boolean(),
    inSchedule: Type.Boolean(),
  }),
});
export const BootstrapSchema = object({
  revision: Type.Integer(),
  info: InfoSchema,
  session: Type.Optional(SessionSchema),
  catalog: Type.Optional(CatalogSchema),
  orders: Type.Optional(Type.Array(OrderSchema)),
  display: Type.Optional(Type.Array(DisplayOrderSchema)),
  accessError: Type.Optional(
    object({ status: Type.Integer(), code: Type.String(), message: Type.String() }),
  ),
});
export interface Bootstrap {
  revision: number;
  info: Static<typeof InfoSchema>;
  session?: Session;
  catalog?: Catalog;
  orders?: Order[];
  display?: DisplayOrder[];
  accessError?: { status: number; code: string; message: string };
}
export const schemas = {
  Settings: SettingsSchema,
  Category: CategorySchema,
  Product: Type.Object({
    ...ProductInputSchema.properties,
    id: Type.String(),
    version: Type.Integer(),
  }),
  Option: OptionSchema,
  OptionGroup: OptionGroupSchema,
  Checkout: CheckoutSchema,
  Transition: TransitionSchema,
  Credentials: CredentialsSchema,
  Order: OrderSchema,
  Catalog: CatalogSchema,
  DisplayOrder: DisplayOrderSchema,
  Session: SessionSchema,
};
export * from './client.js';
export * from './version.js';
export * from './defaults.js';

export * from './schedule.js';
