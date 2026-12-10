import { sqliteTable, text, integer, real, index, primaryKey } from "drizzle-orm/sqlite-core";
export const weatherCache = sqliteTable("weather_cache", {
  key: text("key").primaryKey(), payload: text("payload").notNull(),
  fetchedAt: integer("fetched_at").notNull(), expiresAt: integer("expires_at").notNull(),
});
export const bookings = sqliteTable("bookings", {
  id: text("id").primaryKey(), userId: text("user_id").notNull(),
  name: text("name").notNull(), phone: text("phone").notNull(), email: text("email").notNull(),
  address: text("address").notNull(), postcode: text("postcode").notNull(), place: text("place").notNull(),
  service: text("service").notNull(), property: text("property").notNull(), size: text("size").notNull(),
  timing: text("timing").notNull(), date: text("date").notNull(), notes: text("notes").notNull(),
  status: text("status").notNull().default("registered"), createdAt: integer("created_at").notNull(),
  fixedPriceAmount:integer("fixed_price_amount"),specialScope:integer("special_scope").notNull().default(0),
  adminApprovedAt:integer("admin_approved_at"),
  priceRequired: integer("price_required").notNull().default(0),
  driftAlertReadAt: integer("drift_alert_read_at"), driftSmsState: text("drift_sms_state"), driftSmsAttemptAt: integer("drift_sms_attempt_at"),
}, (table) => [index("bookings_user_created").on(table.userId, table.createdAt),index("bookings_drift_sms_attempt").on(table.driftSmsAttemptAt),index("bookings_drift_alert_read").on(table.driftAlertReadAt,table.createdAt)]);

export const dispatchWorkspace = sqliteTable("dispatch_workspace", {
  id: text("id").primaryKey(), version: integer("version").notNull().default(0),
  state: text("state").notNull(), updatedAt: integer("updated_at").notNull(),
});

export const payments = sqliteTable('payments', {
 bookingId:text('booking_id').primaryKey(), userId:text('user_id').notNull(),
 reference:text('reference').notNull().unique(),amount:integer('amount').notNull(),
 status:text('status').notNull().default('ready'),redirectUrl:text('redirect_url'),
 environment:text('environment').notNull(),merchant:text('merchant').notNull(),
 lockOwner:text('lock_owner'),lockUntil:integer('lock_until').notNull().default(0),
 updatedAt:integer('updated_at').notNull(),createdAt:integer('created_at').notNull(),
});

export const driftSmsPreferences = sqliteTable("drift_sms_preferences",{
  id:text("id").primaryKey().notNull(),phone:text("phone").notNull(),
  enabled:integer("enabled").notNull().default(0),newBooking:integer("new_booking").notNull().default(1),
  cancelledBooking:integer("cancelled_booking").notNull().default(0),newApplication:integer("new_application").notNull().default(0),
});
export const driftSmsEvents = sqliteTable("drift_sms_events",{
  id:text("id").primaryKey().notNull(),kind:text("kind").notNull(),attemptedAt:integer("attempted_at").notNull(),status:text("status").notNull(),
},t=>[index("drift_sms_events_attempt").on(t.attemptedAt)]);

export const bookingPriceOffers=sqliteTable("booking_price_offers",{
  bookingId:text("booking_id").primaryKey().notNull().references(()=>bookings.id),
  revision:text("revision").notNull(),amount:integer("amount").notNull(),scope:text("scope").notNull(),
  status:text("status").notNull(),offeredAt:integer("offered_at").notNull(),expiresAt:integer("expires_at").notNull(),respondedAt:integer("responded_at"),
});

export const bookingFixedCoverage=sqliteTable("booking_fixed_coverage",{place:text("place").primaryKey().notNull()});

export const bookingEstimateRates=sqliteTable("booking_estimate_rates",{
  service:text("service").notNull(),size:text("size").notNull(),amount:integer("amount").notNull(),
},t=>[primaryKey({columns:[t.service,t.size]})]);

export const driftSnowMeasurements=sqliteTable("drift_snow_measurements",{
  id:text("id").primaryKey().notNull(),place:text("place").notNull(),site:text("site").notNull(),
  depthMm:integer("depth_mm").notNull(),measuredAt:integer("measured_at").notNull(),
  notes:text("notes").notNull(),createdAt:integer("created_at").notNull(),
  latitude:real("latitude"),longitude:real("longitude"),publicDepth:integer("public_depth").notNull().default(0),
},t=>[index("drift_snow_measured_at").on(t.measuredAt)]);

export const publicActivityCounts=sqliteTable("public_activity_counts",{
  day:text("day").notNull(),kind:text("kind").notNull(),area:text("area").notNull().default(""),
  total:integer("total").notNull().default(0),
},t=>[primaryKey({columns:[t.day,t.kind,t.area]})]);

export const driftPushKey=sqliteTable("drift_push_key",{
  id:text("id").primaryKey().notNull(),publicKey:text("public_key").notNull(),privateJwk:text("private_jwk").notNull(),
});
export const driftPushDevices=sqliteTable("drift_push_devices",{
  endpoint:text("endpoint").primaryKey().notNull(),origin:text("origin").notNull(),p256dh:text("p256dh").notNull(),
  auth:text("auth").notNull(),updatedAt:integer("updated_at").notNull(),testedAt:integer("tested_at"),
});
export const driftPushEvents=sqliteTable("drift_push_events",{
  id:text("id").primaryKey().notNull(),attemptedAt:integer("attempted_at").notNull(),
},t=>[index("drift_push_attempt").on(t.attemptedAt)]);

export const driftReceiptPhotos=sqliteTable("drift_receipt_photos",{
 id:text("id").primaryKey().notNull(),bookingId:text("booking_id").notNull().references(()=>bookings.id),
 jpegBase64:text("jpeg_base64").notNull(),createdAt:integer("created_at").notNull(),
});

export const snowReports=sqliteTable("snow_reports",{
 id:text("id").primaryKey().notNull(),cell:text("cell").notNull(),area:text("area").notNull(),
 latitude:real("latitude").notNull(),longitude:real("longitude").notNull(),
 depthMm:integer("depth_mm").notNull(),tempTenths:integer("temp_tenths"),createdAt:integer("created_at").notNull(),
 hidden:integer("hidden").notNull().default(0),historyConsent:integer("history_consent").notNull().default(0),
},t=>[index("snow_reports_time").on(t.createdAt),index("snow_reports_cell_time").on(t.cell,t.createdAt)]);
