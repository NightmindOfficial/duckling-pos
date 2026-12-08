import { orderReasonDefinitions } from './commerce.js';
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
const timeOfDay = () => Type.String({ pattern: '^([01][0-9]|2[0-3]):[0-5][0-9]$' });
export const AvailabilitySlotSchema = object({
  days: Type.Array(Type.Integer({ minimum: 0, maximum: 6 }), {
    minItems: 1,
    maxItems: 7,
    uniqueItems: true,
  }),
  start: timeOfDay(),
  end: timeOfDay(),
});
export const AvailabilitySchema = Type.Array(AvailabilitySlotSchema, { maxItems: 100 });
export type Availability = Static<typeof AvailabilitySchema>;
const foodDeclarations = () =>
  Type.Optional(
    Type.Array(Type.String({ minLength: 1, maxLength: 160 }), { maxItems: 40, uniqueItems: true }),
  );
export const ProductTagsSchema = Type.Array(
  Type.Union([
    Type.Literal('gluten-free'),
    Type.Literal('lactose-free'),
    Type.Literal('contains-alcohol'),
    Type.Literal('quinine'),
    Type.Literal('vegetarian'),
    Type.Literal('vegan'),
    Type.Literal('spicy'),
    Type.Literal('organic'),
    Type.Literal('caffeine-free'),
  ]),
  { maxItems: 9, uniqueItems: true },
);
const OrderTagsSchema = Type.Array(
  Type.Union([...ProductTagsSchema.items.anyOf, Type.Literal('alcohol-free')]),
  { maxItems: 10, uniqueItems: true },
);
export const ServiceModesSchema = Type.Array(
  Type.Union([Type.Literal('dine-in'), Type.Literal('takeaway')]),
  { minItems: 1, maxItems: 2, uniqueItems: true },
);
export const DiscountInputSchema = object({
  type: Type.Union([Type.Literal('percent'), Type.Literal('amount')]),
  value: Type.Integer({ minimum: 1, maximum: 10000000 }),
  description: Type.String({ maxLength: 160 }),
});
export type DiscountInput = Static<typeof DiscountInputSchema>;
export const PromoInputSchema = object({
  categoryIds: Type.Optional(Type.Array(Type.String(), { maxItems: 5000, uniqueItems: true })),
  showOnProducts: Type.Optional(Type.Boolean()),
  automatic: Type.Optional(Type.Boolean()),
  combinable: Type.Optional(Type.Boolean()),
  serviceModes: Type.Optional(ServiceModesSchema),
  code: Type.String({ minLength: 2, maxLength: 40, pattern: '^[A-Za-z0-9_-]+$' }),
  description: Type.String({ maxLength: 160 }),
  type: Type.Union([Type.Literal('percent'), Type.Literal('amount')]),
  value: Type.Integer({ minimum: 1, maximum: 10000000 }),
  minimum: Type.Integer({ minimum: 0, maximum: 10000000 }),
  maximumDiscount: Type.Unsafe<number | null>({
    type: 'integer',
    nullable: true,
    minimum: 1,
    maximum: 10000000,
  }),
  maximumUses: Type.Unsafe<number | null>({
    type: 'integer',
    nullable: true,
    minimum: 1,
    maximum: 10000000,
  }),
  startsAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  endsAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  productIds: Type.Array(Type.String(), { maxItems: 5000, uniqueItems: true }),
  invitationIds: Type.Array(Type.String(), { maxItems: 5000, uniqueItems: true }),
  enabled: Type.Boolean(),
});
export type PromoInput = Static<typeof PromoInputSchema>;
export type Promo = PromoInput & { id: string; version: number; uses: number };
export const PromoSnapshotSchema = object({
  categoryIds: Type.Optional(Type.Array(Type.String())),
  eligibleProductIds: Type.Optional(Type.Array(Type.String())),
  showOnProducts: Type.Optional(Type.Boolean()),
  automatic: Type.Optional(Type.Boolean()),
  combinable: Type.Optional(Type.Boolean()),
  serviceModes: Type.Optional(ServiceModesSchema),
  id: Type.String(),
  code: Type.String(),
  description: Type.String(),
  type: Type.Union([Type.Literal('percent'), Type.Literal('amount')]),
  value: Type.Integer(),
  minimum: Type.Integer(),
  maximumDiscount: Type.Union([Type.Integer(), Type.Null()]),
  productIds: Type.Array(Type.String()),
});
export type PromoSnapshot = Static<typeof PromoSnapshotSchema>;
export const PromoOfferSchema = object({
  ...PromoSnapshotSchema.properties,
  valid: Type.Boolean(),
  reason: Type.Optional(Type.String()),
});
export type PromoOffer = Static<typeof PromoOfferSchema>;
export const AppliedDiscountSchema = object({
  ...DiscountInputSchema.properties,
  amount: Type.Integer({ minimum: 0 }),
  source: Type.Union([
    Type.Literal('manual'),
    Type.Literal('takeaway'),
    Type.Literal('dine-in'),
    Type.Literal('promo'),
  ]),
});
export type AppliedDiscount = Static<typeof AppliedDiscountSchema>;
export const OptionSchema = object({
  id: Type.String(),
  name: Type.String({ minLength: 1, maxLength: 80 }),
  price: Type.Integer({ minimum: -100000, maximum: 100000 }),
  serviceModes: Type.Optional(ServiceModesSchema),
  defaultActive: Type.Optional(Type.Boolean()),
  available: Type.Optional(Type.Boolean()),
  allergens: foodDeclarations(),
  additives: foodDeclarations(),
  tags: Type.Optional(ProductTagsSchema),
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
  available: Type.Optional(Type.Boolean()),
  availability: Type.Optional(AvailabilitySchema),
});
// A nullable scalar keeps AJV from coercing an invalid zero into the null branch of anyOf.
const quantityLimit = () =>
  Type.Unsafe<number | null>({ type: 'integer', nullable: true, minimum: 1, maximum: 1000 });
export const ProductInputSchema = object({
  quantityLimits: Type.Optional(
    object({
      maximum: quantityLimit(),
      perServiceMode: Type.Boolean(),
      dineIn: quantityLimit(),
      takeaway: quantityLimit(),
    }),
  ),
  serviceModes: Type.Optional(ServiceModesSchema),
  name: Type.String({ minLength: 1, maxLength: 120 }),
  description: Type.String({ maxLength: 1000 }),
  categoryId: Type.String(),
  price: Type.Integer({ minimum: 0, maximum: 100000 }),
  available: Type.Boolean(),
  archived: Type.Boolean(),
  image: Type.String({ maxLength: 200 }),
  imageSource: Type.Optional(Type.String({ maxLength: 200 })),
  color: Type.String({ pattern: '^#[0-9a-fA-F]{6}$' }),
  sort: Type.Integer(),
  groups: Type.Array(OptionGroupSchema, { maxItems: 10 }),
  signature: Type.Optional(Type.Boolean()),
  highlights: Type.Optional(
    Type.Array(
      Type.Union([Type.Literal('new'), Type.Literal('bestseller'), Type.Literal('limited')]),
      { maxItems: 3, uniqueItems: true },
    ),
  ),
  tags: Type.Optional(ProductTagsSchema),
  availability: Type.Optional(AvailabilitySchema),
  allergens: foodDeclarations(),
  additives: foodDeclarations(),
});
export const ProductSchema = Type.Intersect([
  ProductInputSchema,
  Type.Object({
    id: Type.String(),
    version: Type.Integer(),
    orderable: Type.Optional(Type.Boolean()),
    categoryUnavailable: Type.Optional(Type.Boolean()),
  }),
]);
export type ProductInput = Static<typeof ProductInputSchema>;
export type Product = ProductInput & {
  id: string;
  version: number;
  orderable?: boolean;
  categoryUnavailable?: boolean;
};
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
  ambientAnimation: Type.Boolean(),
  rotateLanguages: Type.Boolean(),
  languages: Type.Array(Type.Union([Type.Literal('de'), Type.Literal('en')]), {
    minItems: 1,
    maxItems: 2,
    uniqueItems: true,
  }),
  languageIntervalSeconds: Type.Integer({ minimum: 5, maximum: 120 }),
  titleEn: Type.String({ maxLength: 120 }),
  subtitleEn: Type.String({ maxLength: 200 }),
  footerEn: Type.String({ maxLength: 200 }),
  showClosedNotice: Type.Boolean(),
  closedTitle: Type.String({ maxLength: 160 }),
  closedText: Type.String({ maxLength: 400 }),
  closedTitleEn: Type.String({ maxLength: 160 }),
  closedTextEn: Type.String({ maxLength: 400 }),
});
export const GuestPlaceholderSchema = object({
  title: Type.String({ maxLength: 160 }),
  text: Type.String({ maxLength: 400 }),
  titleEn: Type.String({ maxLength: 160 }),
  textEn: Type.String({ maxLength: 400 }),
  icon: Type.Union(
    ['coffee', 'bag', 'invitation', 'clock', 'menu', 'compass', 'sparkles', 'none'].map((v) =>
      Type.Literal(v),
    ),
  ),
  style: Type.Union(['soft', 'outlined', 'minimal'].map((v) => Type.Literal(v))),
  alignment: Type.Union([Type.Literal('center'), Type.Literal('left')]),
});
export const GuestPlaceholdersSchema = object({
  notFound: Type.Optional(
    object({
      ...GuestPlaceholderSchema.properties,
      animation: Type.Union(['orbit', 'search', 'float', 'none'].map((v) => Type.Literal(v))),
      showCode: Type.Boolean(),
      actionLabel: Type.String({ maxLength: 80 }),
      actionLabelEn: Type.String({ maxLength: 80 }),
    }),
  ),
  emptyCart: GuestPlaceholderSchema,
  invitation: GuestPlaceholderSchema,
  invalidInvitation: GuestPlaceholderSchema,
  emptyMenu: GuestPlaceholderSchema,
  closed: GuestPlaceholderSchema,
  closedCategory: GuestPlaceholderSchema,
});
export const SignatureSettingsSchema = object({
  enabled: Type.Boolean(),
  title: Type.String({ maxLength: 160 }),
  titleEn: Type.String({ maxLength: 160 }),
  text: Type.String({ maxLength: 400 }),
  textEn: Type.String({ maxLength: 400 }),
  color: Type.String({ pattern: '^#[0-9a-fA-F]{6}$' }),
  style: Type.Union(['soft', 'outlined', 'minimal'].map((v) => Type.Literal(v))),
  layout: Type.Union(['row', 'grid'].map((v) => Type.Literal(v))),
  cardSize: Type.Union(['compact', 'regular'].map((v) => Type.Literal(v))),
  maxItems: Type.Integer({ minimum: 1, maximum: 12 }),
  showImages: Type.Boolean(),
  showDescriptions: Type.Boolean(),
  showHighlights: Type.Boolean(),
  showIcon: Type.Boolean(),
});
export const AppearanceSettingsSchema = object({
  guest: object({
    showHero: Type.Boolean(),
    heroTitle: Type.String({ maxLength: 160 }),
    heroText: Type.String({ maxLength: 300 }),
    layout: Type.Union([Type.Literal('grid'), Type.Literal('list')]),
    columns: Type.Integer({ minimum: 2, maximum: 4 }),
    density: Type.Union([Type.Literal('comfortable'), Type.Literal('compact')]),
    cardStyle: Type.Union([Type.Literal('outlined'), Type.Literal('elevated')]),
    background: Type.Union([Type.Literal('warm'), Type.Literal('white'), Type.Literal('tinted')]),
    textScale: Type.Integer({ minimum: 90, maximum: 120 }),
    showImages: Type.Boolean(),
    imageShape: Type.Union([Type.Literal('landscape'), Type.Literal('square')]),
    showDescriptions: Type.Boolean(),
    showSearch: Type.Boolean(),
    showCategoryFilter: Type.Boolean(),
    showProductCount: Type.Boolean(),
    placeholders: GuestPlaceholdersSchema,
    closedCategoryCountdown: Type.Boolean(),
    signature: SignatureSettingsSchema,
    copy: object({
      menuTitle: Type.String({ maxLength: 160 }),
      menuTitleEn: Type.String({ maxLength: 160 }),
      greetingMorning: Type.String({ maxLength: 160 }),
      greetingMorningEn: Type.String({ maxLength: 160 }),
      greetingAfternoon: Type.String({ maxLength: 160 }),
      greetingAfternoonEn: Type.String({ maxLength: 160 }),
      greetingEvening: Type.String({ maxLength: 160 }),
      greetingEveningEn: Type.String({ maxLength: 160 }),
      cartHint: Type.String({ maxLength: 300 }),
      cartHintEn: Type.String({ maxLength: 300 }),
      reviewTitle: Type.String({ maxLength: 160 }),
      reviewTitleEn: Type.String({ maxLength: 160 }),
      reviewText: Type.String({ maxLength: 400 }),
      reviewTextEn: Type.String({ maxLength: 400 }),
    }),
  }),
  tracker: object({
    success: object({
      enabled: Type.Boolean(),
      variant: Type.Union([
        Type.Literal('coffee'),
        Type.Literal('ticket'),
        Type.Literal('celebration'),
      ]),
      durationSeconds: Type.Integer({ minimum: 2, maximum: 8 }),
      background: Type.Union([Type.Literal('dark'), Type.Literal('light'), Type.Literal('theme')]),
      showLogo: Type.Boolean(),
      showPickupCode: Type.Boolean(),
      title: Type.String({ maxLength: 160 }),
      titleEn: Type.String({ maxLength: 160 }),
      text: Type.String({ maxLength: 400 }),
      textEn: Type.String({ maxLength: 400 }),
      continueLabel: Type.String({ maxLength: 100 }),
      continueLabelEn: Type.String({ maxLength: 100 }),
    }),
    keepPageText: Type.String({ maxLength: 300 }),
    keepPageTextEn: Type.String({ maxLength: 300 }),
    detailsTitle: Type.String({ maxLength: 300 }),
    detailsTitleEn: Type.String({ maxLength: 300 }),
    receiptLabel: Type.String({ maxLength: 300 }),
    receiptLabelEn: Type.String({ maxLength: 300 }),
    newOrderLabel: Type.String({ maxLength: 300 }),
    newOrderLabelEn: Type.String({ maxLength: 300 }),
    editLabel: Type.String({ maxLength: 300 }),
    editLabelEn: Type.String({ maxLength: 300 }),
    addLabel: Type.String({ maxLength: 300 }),
    addLabelEn: Type.String({ maxLength: 300 }),
    showAnimation: Type.Boolean(),
    showProgress: Type.Boolean(),
    showEstimate: Type.Boolean(),
    showTimeline: Type.Boolean(),
    showDetails: Type.Boolean(),
    showHistory: Type.Boolean(),
    showOrderNumber: Type.Boolean(),
    showReceipt: Type.Boolean(),
    showNewOrder: Type.Boolean(),
    cardStyle: Type.Union([Type.Literal('outlined'), Type.Literal('elevated')]),
    background: Type.Union([Type.Literal('warm'), Type.Literal('white'), Type.Literal('tinted')]),
    textScale: Type.Integer({ minimum: 90, maximum: 120 }),
    animationSize: Type.Integer({ minimum: 120, maximum: 240 }),
    copy: object({
      pending: object({
        title: Type.String({ maxLength: 160 }),
        titleEn: Type.String({ maxLength: 160 }),
        text: Type.String({ maxLength: 400 }),
        textEn: Type.String({ maxLength: 400 }),
      }),
      accepted: object({
        title: Type.String({ maxLength: 160 }),
        titleEn: Type.String({ maxLength: 160 }),
        text: Type.String({ maxLength: 400 }),
        textEn: Type.String({ maxLength: 400 }),
      }),
      preparing: object({
        title: Type.String({ maxLength: 160 }),
        titleEn: Type.String({ maxLength: 160 }),
        text: Type.String({ maxLength: 400 }),
        textEn: Type.String({ maxLength: 400 }),
      }),
      ready: object({
        title: Type.String({ maxLength: 160 }),
        titleEn: Type.String({ maxLength: 160 }),
        text: Type.String({ maxLength: 400 }),
        textEn: Type.String({ maxLength: 400 }),
      }),
      completed: object({
        title: Type.String({ maxLength: 160 }),
        titleEn: Type.String({ maxLength: 160 }),
        text: Type.String({ maxLength: 400 }),
        textEn: Type.String({ maxLength: 400 }),
      }),
      rejected: object({
        title: Type.String({ maxLength: 160 }),
        titleEn: Type.String({ maxLength: 160 }),
        text: Type.String({ maxLength: 400 }),
        textEn: Type.String({ maxLength: 400 }),
      }),
      cancelled: object({
        title: Type.String({ maxLength: 160 }),
        titleEn: Type.String({ maxLength: 160 }),
        text: Type.String({ maxLength: 400 }),
        textEn: Type.String({ maxLength: 400 }),
      }),
    }),
  }),
  pos: object({
    columns: Type.Integer({ minimum: 2, maximum: 6 }),
    density: Type.Union([Type.Literal('comfortable'), Type.Literal('compact')]),
    textScale: Type.Integer({ minimum: 90, maximum: 120 }),
    showImages: Type.Boolean(),
    showDescriptions: Type.Boolean(),
    showPrices: Type.Boolean(),
    showSearch: Type.Boolean(),
    showCategoryFilter: Type.Boolean(),
    categoryColors: Type.Boolean(),
    navigation: Type.Union([Type.Literal('expanded'), Type.Literal('compact')]),
    showClock: Type.Boolean(),
  }),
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
  showPickupCode: Type.Boolean(),
  showOrderNumber: Type.Boolean(),
  showStatus: Type.Boolean(),
  showOptions: Type.Boolean(),
  showItemNotes: Type.Boolean(),
  showOrderNote: Type.Boolean(),
  showPrices: Type.Boolean(),
  showSource: Type.Boolean(),
  showTrackingLink: Type.Boolean(),
  compact: Type.Boolean(),
});
export const PickupSettingsSchema = object({
  mode: Type.Union([Type.Literal('numbers'), Type.Literal('phrases')]),
  digits: Type.Integer({ minimum: 1, maximum: 4 }),
  reset: Type.Union(['hourly', 'daily', 'weekly', 'never'].map((v) => Type.Literal(v))),
  defaultPrefix: Type.String({ maxLength: 12, pattern: '^[^\\r\\n]*$' }),
  // Accept null in the first branch too, so Ajv never coerces inheritance into an empty prefix.
  posPrefix: Type.Union([
    Type.String({ nullable: true, maxLength: 12, pattern: '^[^\\r\\n]*$' }),
    Type.Null(),
  ]),
  guestPrefix: Type.Union([
    Type.String({ nullable: true, maxLength: 12, pattern: '^[^\\r\\n]*$' }),
    Type.Null(),
  ]),
  phraseList: Type.Literal('cities'),
  phraseLocale: Type.Union([Type.Literal('de'), Type.Literal('en')]),
});
export const InvitationInputSchema = object({
  label: Type.String({ minLength: 1, maxLength: 80 }),
  displayName: Type.Optional(Type.String({ maxLength: 80 })),
  pickupPrefix: Type.Optional(
    Type.Union([
      Type.String({ nullable: true, maxLength: 12, pattern: '^[^\\r\\n]*$' }),
      Type.Null(),
    ]),
  ),
});
export const SettingsSchema = object({
  name: Type.String({ minLength: 1, maxLength: 80 }),
  subtitle: Type.String({ maxLength: 160 }),
  linkPreviewTitle: Type.Optional(Type.String({ maxLength: 120 })),
  linkPreviewDescription: Type.Optional(Type.String({ maxLength: 300 })),
  logo: Type.String({ maxLength: 200 }),
  smallLogo: Type.String({ maxLength: 200 }),
  address: Type.String({ maxLength: 500 }),
  contact: Type.String({ maxLength: 300 }),
  accentColor: Type.String({ pattern: '^#[0-9a-fA-F]{6}$' }),
  appearance: AppearanceSettingsSchema,
  pickupDisplayEnabled: Type.Boolean(),
  publicAccessEnabled: Type.Optional(Type.Boolean()),
  autoRejectAfterMinutes: Type.Integer({ minimum: 0, maximum: 1440 }),
  pricesEnabled: Type.Boolean(),
  orderMethodsEnabled: Type.Boolean(),
  discountsEnabled: Type.Boolean(),
  promoCodesEnabled: Type.Optional(Type.Boolean()),
  takeawayDiscountEnabled: Type.Boolean(),
  takeawayDiscountPercent: Type.Integer({ minimum: 1, maximum: 10000 }),
  methodDiscountMode: Type.Optional(
    Type.Union([Type.Literal('dine-in'), Type.Literal('takeaway')]),
  ),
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
  invitationAcceptance: Type.Optional(
    object({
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
    }),
  ),
  detailedPreparation: Type.Boolean(),
  serviceTargetSeconds: Type.Integer({ minimum: 5, maximum: 7200 }),
  pickup: PickupSettingsSchema,
  display: DisplaySettingsSchema,
  receipt: ReceiptSettingsSchema,
  isOpen: Type.Boolean(),
  currency: Type.String({ pattern: '^[A-Z]{3}$' }),
  timezone: Type.String({ maxLength: 80 }),
  locale: Type.Union([Type.Literal('de'), Type.Literal('en')]),
});
export type Settings = Static<typeof SettingsSchema>;
export const CheckoutSchema = object({
  channel: Type.Optional(Type.Union([Type.Literal('guest'), Type.Literal('pos')])),
  promoCodes: Type.Optional(
    Type.Array(Type.String({ minLength: 2, maxLength: 40 }), { maxItems: 20, uniqueItems: true }),
  ),
  promoCode: Type.Optional(Type.String({ maxLength: 40 })),
  discount: Type.Optional(DiscountInputSchema),
  serviceMode: Type.Optional(Type.Union([Type.Literal('dine-in'), Type.Literal('takeaway')])),
  closedOrderingConfirmed: Type.Optional(Type.Boolean()),
  productHoursConfirmed: Type.Optional(Type.Boolean()),
  items: Type.Array(
    object({
      discount: Type.Optional(DiscountInputSchema),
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
  reason: Type.Optional(Type.String({ maxLength: 500 })),
  reasonCode: Type.Optional(
    Type.Union(orderReasonDefinitions.map((reason) => Type.Literal(reason.id))),
  ),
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
export const AccountPasswordSchema = object({
  currentPassword: Type.String({ minLength: 1, maxLength: 200 }),
  newPassword: CredentialsSchema.properties.password,
});
export const AccountPinSchema = object({
  currentPassword: Type.String({ minLength: 1, maxLength: 200 }),
  pin: Type.Union([Type.String({ pattern: '^[0-9]{6}$', nullable: true }), Type.Null()]),
});
export const DashboardSchema = object({
  generatedAt: Type.String(),
  today: object({
    orders: Type.Integer(),
    completed: Type.Integer(),
    cancelled: Type.Integer(),
    rejected: Type.Integer(),
    guests: Type.Integer(),
    pos: Type.Integer(),
    orderValue: Type.Integer(),
    averagePreparationSeconds: Type.Union([Type.Number(), Type.Null()]),
  }),
  active: object({
    pending: Type.Integer(),
    preparing: Type.Integer(),
    ready: Type.Integer(),
    overdue: Type.Integer(),
  }),
  trend: Type.Array(object({ date: Type.String(), orders: Type.Integer() })),
  popular: Type.Array(object({ name: Type.String(), quantity: Type.Integer() })),
});
export type Dashboard = Static<typeof DashboardSchema>;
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
  discount?: AppliedDiscount;
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  options: { id: string; name: string; price: number }[];
  note: string;
  preparationSeconds?: number;
  allergens?: string[];
  additives?: string[];
  tags?: Static<typeof OrderTagsSchema>;
}
export interface Order {
  promos?: PromoSnapshot[];
  methodDiscountMode?: 'dine-in' | 'takeaway';
  promo?: PromoSnapshot;
  discount?: DiscountInput;
  discounts?: AppliedDiscount[];
  takeawayDiscountPercent?: number;
  statusReason?: string;
  serviceMode?: 'dine-in' | 'takeaway';
  id: string;
  number: number;
  pickupCode?: string;
  orderNumber?: string;
  pickupKey?: string;
  pickupPhraseId?: string;
  serviceTargetSeconds?: number;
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
  history: { status: OrderStatus; at: string; actor: string; reason?: string }[];
  editingUntil?: string;
  preparationSeconds?: number;
  preparationStartedAt?: string;
  additions?: OrderAddition[];
}
export interface OrderAddition {
  id: string;
  status: 'pending' | 'accepted' | 'rejected';
  items: OrderItem[];
  note: string;
  total: number;
  createdAt: string;
  decidedAt?: string;
}
export interface Catalog {
  promotions?: PromoOffer[];
  products: Product[];
  categories: Category[];
  settings: Settings;
  ordering?: {
    isOpen: boolean;
    autoAccept: boolean;
    inSchedule: boolean;
    activeOrderCount?: number;
  };
}
export interface Session {
  displayName?: string;
  kind: 'staff' | 'guest' | 'display';
  username?: string;
  role?: Role;
}
export interface DisplayOrder {
  id: string;
  number: number;
  pickupCode?: string;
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
  discount: Type.Optional(AppliedDiscountSchema),
  productId: Type.String(),
  name: Type.String(),
  quantity: Type.Integer(),
  unitPrice: Type.Integer(),
  options: Type.Array(SnapshotOptionSchema),
  note: Type.String(),
  preparationSeconds: Type.Optional(Type.Integer({ minimum: 0 })),
  allergens: foodDeclarations(),
  additives: foodDeclarations(),
  tags: Type.Optional(OrderTagsSchema),
});
export const HistorySchema = object({
  reason: Type.Optional(Type.String()),
  status: StatusSchema,
  at: Type.String(),
  actor: Type.String(),
});
export const OrderAdditionSchema = object({
  id: Type.String(),
  status: Type.Union(['pending', 'accepted', 'rejected'].map((v) => Type.Literal(v))),
  items: Type.Array(OrderItemSchema),
  note: Type.String(),
  total: Type.Integer(),
  createdAt: Type.String(),
  decidedAt: Type.Optional(Type.String()),
});
export const OrderSchema = object({
  promos: Type.Optional(Type.Array(PromoSnapshotSchema)),
  methodDiscountMode: Type.Optional(
    Type.Union([Type.Literal('dine-in'), Type.Literal('takeaway')]),
  ),
  promo: Type.Optional(PromoSnapshotSchema),
  discount: Type.Optional(DiscountInputSchema),
  discounts: Type.Optional(Type.Array(AppliedDiscountSchema)),
  takeawayDiscountPercent: Type.Optional(Type.Integer()),
  statusReason: Type.Optional(Type.String()),
  serviceMode: Type.Optional(Type.Union([Type.Literal('dine-in'), Type.Literal('takeaway')])),
  id: Type.String(),
  number: Type.Integer(),
  pickupCode: Type.Optional(Type.String()),
  orderNumber: Type.Optional(Type.String()),
  serviceTargetSeconds: Type.Optional(Type.Integer()),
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
  additions: Type.Optional(Type.Array(OrderAdditionSchema)),
});
export const CatalogSchema = object({
  promotions: Type.Optional(Type.Array(PromoOfferSchema)),
  products: Type.Array(
    Type.Object({
      ...ProductInputSchema.properties,
      id: Type.String(),
      version: Type.Integer(),
      orderable: Type.Optional(Type.Boolean()),
      categoryUnavailable: Type.Optional(Type.Boolean()),
    }),
  ),
  categories: Type.Array(CategorySchema),
  settings: SettingsSchema,
  ordering: Type.Optional(
    object({
      isOpen: Type.Boolean(),
      autoAccept: Type.Boolean(),
      inSchedule: Type.Boolean(),
      activeOrderCount: Type.Optional(Type.Integer({ minimum: 0 })),
    }),
  ),
});
export const DisplayOrderSchema = object({
  id: Type.String(),
  number: Type.Integer(),
  pickupCode: Type.Optional(Type.String()),
  status: StatusSchema,
  createdAt: Type.String(),
});
export const SessionSchema = object({
  darkMode: Type.Optional(Type.Boolean()),
  displayName: Type.Optional(Type.String()),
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
    activeOrderCount: Type.Optional(Type.Integer({ minimum: 0 })),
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
  Ordering: InfoSchema.properties.ordering,
  Settings: SettingsSchema,
  Category: CategorySchema,
  Product: Type.Object({
    ...ProductInputSchema.properties,
    id: Type.String(),
    version: Type.Integer(),
    orderable: Type.Optional(Type.Boolean()),
    categoryUnavailable: Type.Optional(Type.Boolean()),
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
export * from './food.js';
export * from './features.js';
export * from './product-tags.js';
export * from './updates.js';
export * from './quantity-limits.js';
export * from './pricing.js';

export {
  permitsServiceMode,
  permitsOptionServiceMode,
  configurationServiceModes,
  canMatchProductTags,
  possibleProductTags,
  orderReasonDefinitions,
} from './commerce.js';
export type { ServiceMode } from './commerce.js';
export type { HistoryQuery, HistoryPage } from './history.js';
