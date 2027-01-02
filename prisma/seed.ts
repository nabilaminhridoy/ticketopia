/* eslint-disable no-console */
// Ticketopia demo seed - DEVELOPMENT/DEMO ONLY.
// Everything created here is synthetic and clearly labelled in the UI.
import { PrismaClient, Prisma } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "@node-rs/argon2";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const H = 3600 * 1000;
const D = 24 * H;
const now = Date.now();

async function main() {
  console.log("Seeding Ticketopia demo data…");

  // ── Categories ──
  const categories = [
    { key: "bus", name: "Bus", sortOrder: 1, description: "Intercity and long-route bus tickets from authorized operators.",
      attributes: { fields: [
        { key: "operator", label: "Operator", type: "text", required: true },
        { key: "origin", label: "Origin", type: "text", required: true },
        { key: "destination", label: "Destination", type: "text", required: true },
        { key: "travelDate", label: "Travel date", type: "date", required: true },
        { key: "departureTime", label: "Departure time", type: "time", required: true },
        { key: "seatInfo", label: "Seat information", type: "text", required: false },
        { key: "coachClass", label: "Class", type: "text", required: false },
      ] }, scheduledEndRule: { hoursAfterEvent: 2 } },
    { key: "train", name: "Train", sortOrder: 2, description: "Rail tickets from providers with resale agreements.",
      attributes: { fields: [
        { key: "trainName", label: "Train name", type: "text", required: true },
        { key: "route", label: "Route", type: "text", required: true },
        { key: "coach", label: "Coach", type: "text", required: true },
        { key: "seat", label: "Seat", type: "text", required: true },
        { key: "travelDate", label: "Travel date", type: "date", required: true },
        { key: "departureTime", label: "Departure time", type: "time", required: false },
      ] }, scheduledEndRule: { hoursAfterEvent: 4 } },
    { key: "ship", name: "Ship & Launch", sortOrder: 3, description: "Launch and sea ferry cabin/seat tickets.",
      attributes: { fields: [
        { key: "operator", label: "Operator", type: "text", required: true },
        { key: "route", label: "Route", type: "text", required: true },
        { key: "cabinOrSeat", label: "Cabin or seat", type: "text", required: true },
        { key: "departureDate", label: "Departure date", type: "date", required: true },
        { key: "departureTime", label: "Departure time", type: "time", required: false },
      ] }, scheduledEndRule: { hoursAfterEvent: 6 } },
    { key: "flight", name: "Flight", sortOrder: 4, description: "Domestic and regional flights where the airline authorizes resale.",
      attributes: { fields: [
        { key: "airline", label: "Airline", type: "text", required: true },
        { key: "origin", label: "Origin", type: "text", required: true },
        { key: "destination", label: "Destination", type: "text", required: true },
        { key: "flightNumber", label: "Flight number", type: "text", required: true },
        { key: "departureDate", label: "Departure date", type: "date", required: true },
        { key: "passengerRestrictions", label: "Passenger-related restrictions", type: "text", required: false },
      ] }, scheduledEndRule: { hoursAfterEvent: 3 } },
    { key: "movie", name: "Movie", sortOrder: 5, description: "Cinema tickets from authorized cinema chains.",
      attributes: { fields: [
        { key: "cinema", label: "Cinema", type: "text", required: true },
        { key: "movie", label: "Movie", type: "text", required: true },
        { key: "showDate", label: "Show date", type: "date", required: true },
        { key: "showTime", label: "Show time", type: "time", required: true },
        { key: "seat", label: "Seat", type: "text", required: false },
        { key: "screen", label: "Screen/hall", type: "text", required: false },
      ] }, scheduledEndRule: { hoursAfterEvent: 3 } },
    { key: "event", name: "Event", sortOrder: 6, description: "Concerts, expos and sports events with event-organizer consent.",
      attributes: { fields: [
        { key: "eventName", label: "Event name", type: "text", required: true },
        { key: "venue", label: "Venue", type: "text", required: true },
        { key: "eventDate", label: "Event date", type: "date", required: true },
        { key: "endTime", label: "Approx. end time", type: "time", required: false },
        { key: "ticketType", label: "Ticket type", type: "text", required: true },
      ] }, scheduledEndRule: { hoursAfterEvent: 6 } },
    { key: "park", name: "Park", sortOrder: 7, description: "Theme/ amusement park entry passes.",
      attributes: { fields: [
        { key: "parkName", label: "Park name", type: "text", required: true },
        { key: "visitDate", label: "Visit date", type: "date", required: true },
        { key: "sessionType", label: "Entry / session type", type: "text", required: true },
        { key: "sessionEndTime", label: "Session end time", type: "time", required: false },
      ] }, scheduledEndRule: { hoursAfterEvent: 2 } },
  ];
  for (const c of categories) {
    await prisma.category.upsert({
      where: { key: c.key },
      update: { name: c.name, description: c.description, attributes: JSON.stringify(c.attributes), scheduledEndRule: JSON.stringify(c.scheduledEndRule), sortOrder: c.sortOrder, active: true },
      create: { key: c.key, name: c.name, description: c.description, attributes: JSON.stringify(c.attributes), scheduledEndRule: JSON.stringify(c.scheduledEndRule), sortOrder: c.sortOrder },
    });
  }

  // ── Settings ──
  const settings: [string, unknown, string][] = [
    ["fee_policy", { version: "v1", minFee: 20, rate: 0.02 }, "F = max(minFee, rate × resale price). Buyer pays the fee; seller listing is free."],
    ["platform", { name: "Ticketopia", tagline: "Your Ticket, A New Journey.", currency: "BDT", locale: "en-BD", graceHours: 24 }, "Global platform settings"],
    ["listing_policy", { maxResaleWindowDays: 30, requirePriceVerification: true }, "Listing moderation policy"],
  ];
  for (const [key, value, description] of settings) {
    await prisma.setting.upsert({ where: { key }, update: { value: JSON.stringify(value) }, create: { key, value: JSON.stringify(value), description } });
  }

  // ── Notification templates ──
  const templates = [
    { key: "auth.welcome", name: "Welcome to Ticketopia", category: "REGISTRATION", channels: ["IN_APP", "EMAIL"], bodyTemplate: "Welcome {{name}}! Your Ticketopia account is ready. Verify your email to unlock buying and selling." },
    { key: "auth.otp", name: "Verification code", category: "SECURITY", channels: ["IN_APP", "SMS", "EMAIL"], bodyTemplate: "Your Ticketopia verification code is {{code}}. It expires in 10 minutes. Never share this code." },
    { key: "auth.security_alert", name: "Security alert", category: "SECURITY", channels: ["IN_APP", "EMAIL"], bodyTemplate: "Security event on your account: {{event}}. If this was not you, change your password immediately." },
    { key: "txn.purchase", name: "New purchase", category: "TRANSACTION", channels: ["IN_APP", "EMAIL"], bodyTemplate: "Purchase {{code}} for {{amount}} initiated." },
    { key: "txn.payment", name: "Payment update", category: "PAYMENT", channels: ["IN_APP", "EMAIL"], bodyTemplate: "Payment for {{code}}: {{status}}." },
    { key: "verify.result", name: "Ticket verification result", category: "VERIFICATION", channels: ["IN_APP", "EMAIL"], bodyTemplate: "Ticket {{reference}} verification: {{decision}}." },
    { key: "listing.approved", name: "Listing approved", category: "LISTING", channels: ["IN_APP", "EMAIL"], bodyTemplate: "Listing {{title}} is now {{status}}." },
    { key: "fulfillment.update", name: "Fulfillment update", category: "FULFILLMENT", channels: ["IN_APP", "SMS", "EMAIL"], bodyTemplate: "Fulfillment update for {{code}}: {{status}}." },
    { key: "refund.update", name: "Refund update", category: "REFUND", channels: ["IN_APP", "EMAIL"], bodyTemplate: "Refund {{code}}: {{status}}." },
    { key: "payout.update", name: "Payout update", category: "PAYOUT", channels: ["IN_APP", "EMAIL"], bodyTemplate: "Payout {{code}}: {{status}}." },
    { key: "dispute.update", name: "Dispute update", category: "DISPUTE", channels: ["IN_APP", "EMAIL"], bodyTemplate: "Dispute {{code}}: {{status}}." },
    { key: "admin.alert", name: "Admin alert", category: "ADMIN", channels: ["IN_APP"], bodyTemplate: "{{message}}" },
  ];
  for (const t of templates) {
    await prisma.notificationTemplate.upsert({
      where: { key: t.key },
      update: { channels: JSON.stringify(t.channels), bodyTemplate: t.bodyTemplate, category: t.category },
      create: { key: t.key, name: t.name, category: t.category, channels: JSON.stringify(t.channels), bodyTemplate: t.bodyTemplate },
    });
  }

  // ── Users ──
  if (process.env.NODE_ENV === "production" && process.env.SEED_DEMO !== "true") {
    throw new Error("Refusing to seed demo accounts with published passwords in production");
  }
  const mkUser = async (email: string, name: string, role: "USER" | "ADMIN" | "SUPER_ADMIN", password: string, extra?: Partial<{ phone: string; emailVerified: boolean; phoneVerified: boolean }>) => {
    const hashStr = await hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
    return prisma.user.upsert({
      where: { email },
      update: { name, role, passwordHash: hashStr },
      create: {
        email, name, role, passwordHash: hashStr,
        emailVerifiedAt: extra?.emailVerified ? new Date() : null,
        phone: extra?.phone ?? null,
        phoneVerifiedAt: extra?.phoneVerified ? new Date() : null,
      },
    });
  };

  const superAdmin = await mkUser("superadmin@ticketopia.dev", "Ayesha Rahman", "SUPER_ADMIN", "Super#Admin1");
  const admin = await mkUser("admin@ticketopia.dev", "Farhan Chowdhury", "ADMIN", "Admin#Pass1");
  // Test numbers, so admin accounts can also sign in by phone
  for (const [id, phone] of [[superAdmin.id, "+8801711000005"], [admin.id, "+8801711000006"]]) {
    await prisma.user.update({ where: { id }, data: { phone, phoneVerifiedAt: new Date() } });
  }
  const seller = await mkUser("seller@ticketopia.dev", "Rafiq Ahmed", "USER", "Seller#Pass1", { phone: "+8801711000001", emailVerified: true, phoneVerified: true });
  const seller2 = await mkUser("newseller@ticketopia.dev", "Tanvir Hasan", "USER", "Seller#Pass1", { phone: "+8801711000004", emailVerified: true, phoneVerified: true });
  const buyer = await mkUser("buyer@ticketopia.dev", "Nusrat Jahan", "USER", "Buyer#Pass1", { phone: "+8801711000002", emailVerified: true, phoneVerified: true });
  const buyer2 = await mkUser("buyer2@ticketopia.dev", "Mahin Karim", "USER", "Buyer#Pass1", { phone: "+8801711000003", emailVerified: true, phoneVerified: true });

  await prisma.sellerProfile.upsert({
    where: { userId: seller.id },
    update: { status: "APPROVED", reviewedAt: new Date(), submittedAt: new Date(now - 10 * D), nidMasked: "1990*****721" },
    create: { userId: seller.id, status: "APPROVED", submittedAt: new Date(now - 10 * D), reviewedAt: new Date(now - 9 * D), nidMasked: "1990*****721" },
  });
  await prisma.sellerProfile.upsert({
    where: { userId: seller2.id },
    update: { status: "UNDER_REVIEW", submittedAt: new Date(now - 2 * D), nidMasked: "1988*****102" },
    create: { userId: seller2.id, status: "UNDER_REVIEW", submittedAt: new Date(now - 2 * D), nidMasked: "1988*****102" },
  });
  await prisma.identityVerification.upsert({
    where: { id: "kyc-demo-seller" },
    update: { status: "APPROVED", reviewedAt: new Date(now - 9 * D) },
    create: { id: "kyc-demo-seller", userId: seller.id, docType: "NID", docNumberMasked: "1990*****721", status: "APPROVED", reviewedAt: new Date(now - 9 * D), reviewNotes: "Demo seed record (synthetic)" },
  });
  await prisma.identityVerification.upsert({
    where: { id: "kyc-demo-seller2" },
    update: {},
    create: { id: "kyc-demo-seller2", userId: seller2.id, docType: "PASSPORT", docNumberMasked: "BR09*****4", status: "PENDING" },
  });
  const payoutAccount = await prisma.payoutAccount.upsert({
    where: { id: "payout-demo-1" },
    update: {},
    create: { id: "payout-demo-1", userId: seller.id, method: "BKASH", accountMasked: "01711***001", holderName: "Rafiq Ahmed", status: "VERIFIED", isDefault: true },
  });
  await prisma.notificationPreference.upsert({
    where: { userId: buyer.id },
    update: {},
    create: { userId: buyer.id, prefs: JSON.stringify({ TRANSACTION: { EMAIL: true, SMS: false }, PAYOUT: { EMAIL: true } }) },
  });

  // ── Providers, authorizations, evidence, policies ──
  type ProviderSpec = {
    code: string; name: string; categoryKey: string; authStatus: string; provenance: string;
    evidence: { type: string; reference: string; summary: string } | null;
    conditions?: { key: string; label: string; pass: boolean }[];
    effectiveTo?: Date | null; effectiveFrom?: Date | null;
    rules: Record<string, unknown>;
    ticketBook: Record<string, { status: string; holderMasked: string; officialPrice: number; fields: Record<string, unknown> }>;
  };

  const providers: ProviderSpec[] = [
    {
      code: "GREENLINE", name: "Green Line Paribahan", categoryKey: "bus", authStatus: "AUTHORIZED", provenance: "SIMULATED",
      evidence: { type: "AGREEMENT", reference: "GL-RA-2025-014", summary: "Resale intermediary agreement - intercity coach tickets, Bangladesh territory." },
      rules: { minDaysBeforeEvent: 1, requiresProviderEligibilityCheck: true, maxResaleDiscountPct: 15 },
      ticketBook: {
        "GL-8837421": { status: "VALID", holderMasked: "R*** A***", officialPrice: 1200, fields: { operator: "Green Line Paribahan", origin: "Dhaka", destination: "Chattogram", coachClass: "Business" } },
        "GL-7712093": { status: "VALID", holderMasked: "N*** J***", officialPrice: 1500, fields: { operator: "Green Line Paribahan", origin: "Dhaka", destination: "Cox's Bazar", coachClass: "Business Sleeper" } },
        "GL-9031221": { status: "USED", holderMasked: "M*** K***", officialPrice: 1100, fields: { operator: "Green Line Paribahan", origin: "Dhaka", destination: "Sylhet" } },
      },
    },
    {
      code: "BRAILWAY", name: "Bangladesh Railway (simulated)", categoryKey: "train", authStatus: "CONDITIONAL", provenance: "SIMULATED",
      evidence: { type: "PORTAL_RECORD", reference: "BR-PORTAL-55291", summary: "Rail e-ticket resale participation record - conditional on e-ticket verification and 2-day window." },
      conditions: [ { key: "eticket_verified", label: "Ticket must be e-ticket verified", pass: true }, { key: "window_2_days", label: "Resale window ≥ 2 days before travel", pass: true } ],
      rules: { minDaysBeforeEvent: 2, requiresProviderEligibilityCheck: true, reissueRequired: false },
      ticketBook: {
        "BR-5510233": { status: "VALID", holderMasked: "T*** H***", officialPrice: 620, fields: { trainName: "Parabat Express", route: "Dhaka → Sylhet", coach: "SN", seat: "42A" } },
        "BR-5510442": { status: "VALID", holderMasked: "S*** I***", officialPrice: 940, fields: { trainName: "Lalmoni Express", route: "Dhaka → Rajshahi", coach: "S", seat: "18B" } },
      },
    },
    {
      code: "STARSHIP", name: "Star Line Launch (simulated)", categoryKey: "ship", authStatus: "AUTHORIZED", provenance: "SIMULATED",
      evidence: { type: "LETTER", reference: "SL-LTR-2025-088", summary: "Signed letter authorizing cabin ticket resale via Ticketopia." },
      rules: { minDaysBeforeEvent: 3 },
      ticketBook: {
        "SL-2210054": { status: "VALID", holderMasked: "R*** A***", officialPrice: 2500, fields: { operator: "Star Line", route: "Dhaka (Sadarghat) → Hularhat", cabinOrSeat: "Double Cabin Deck-2" } },
      },
    },
    {
      code: "AIRMOON", name: "AirMoon Domestic (simulated)", categoryKey: "flight", authStatus: "EXPIRED", provenance: "SIMULATED",
      evidence: { type: "AGREEMENT", reference: "AM-RA-2024-002", summary: "Agreement expired - not renewed for 2026." },
      effectiveFrom: new Date(now - 400 * D), effectiveTo: new Date(now - 35 * D),
      rules: { minDaysBeforeEvent: 3 },
      ticketBook: { "AM-3340991": { status: "VALID", holderMasked: "A*** B***", officialPrice: 6500, fields: { airline: "AirMoon", origin: "Dhaka", destination: "Jashore" } } },
    },
    {
      code: "SKYWINGS", name: "SkyWings Air (simulated)", categoryKey: "flight", authStatus: "PENDING_REVIEW", provenance: "SIMULATED",
      evidence: null,
      rules: {},
      ticketBook: { "SW-7712340": { status: "VALID", holderMasked: "K*** R***", officialPrice: 7200, fields: { airline: "SkyWings", origin: "Dhaka", destination: "Sylhet" } } },
    },
    {
      code: "CINEPLEX", name: "CinePlex Bangladesh (simulated)", categoryKey: "movie", authStatus: "AUTHORIZED", provenance: "SIMULATED",
      evidence: { type: "AGREEMENT", reference: "CP-RA-2025-041", summary: "Cinema ticket resale agreement - selected multiplexes." },
      rules: { minDaysBeforeEvent: 0, requiresProviderEligibilityCheck: true },
      ticketBook: {
        "CP-9045210": { status: "VALID", holderMasked: "N*** J***", officialPrice: 450, fields: { cinema: "CinePlex Jamuna", movie: "Avatar: The Way of Water", screen: "Hall 3" } },
        "CP-9045211": { status: "VALID", holderMasked: "M*** K***", officialPrice: 380, fields: { cinema: "CinePlex Bashundhara", movie: "Toofan", screen: "Hall 1" } },
      },
    },
    {
      code: "EVENTX", name: "EventX BD (simulated)", categoryKey: "event", authStatus: "REVOKED", provenance: "SIMULATED",
      evidence: { type: "AGREEMENT", reference: "EX-RA-2025-003", summary: "Agreement revoked after organizer policy change - no resale permitted." },
      rules: {},
      ticketBook: { "EX-1012233": { status: "VALID", holderMasked: "R*** A***", officialPrice: 3000, fields: { eventName: "Dhaka Music Fest", venue: "ICCB, Bashundhara", ticketType: "Regular" } } },
    },
    {
      code: "DREAMLAND", name: "DreamLand Park (simulated)", categoryKey: "park", authStatus: "AUTHORIZED", provenance: "SIMULATED",
      evidence: { type: "API_RESPONSE", reference: "DL-API-2025-119", summary: "Park ticketing API confirms resale partnership scope." },
      rules: { minDaysBeforeEvent: 0, transferRequired: true },
      ticketBook: {
        "DL-5560771": { status: "VALID", holderMasked: "S*** F***", officialPrice: 900, fields: { parkName: "DreamLand Park", sessionType: "Full-day Entry" } },
        "DL-5560772": { status: "VALID", holderMasked: "A*** Z***", officialPrice: 1400, fields: { parkName: "DreamLand Park", sessionType: "Water Park Combo" } },
      },
    },
  ];

  for (const p of providers) {
    const prov = await prisma.provider.upsert({
      where: { code: p.code },
      update: { name: p.name, categoryKey: p.categoryKey, capabilities: JSON.stringify({ authStatus: p.authStatus, permittedCategories: [p.categoryKey], permittedOperations: ["GET_TICKET_STATUS", "VERIFY_TICKET", "CHECK_ELIGIBILITY", "CHECK_PRICE", "REQUEST_TRANSFER", "REQUEST_REISSUE", "CONFIRM_FULFILLMENT"], ticketBook: p.ticketBook }) },
      create: { code: p.code, name: p.name, categoryKey: p.categoryKey, adapterType: "SIMULATED", status: "ACTIVE", capabilities: JSON.stringify({ authStatus: p.authStatus, permittedCategories: [p.categoryKey], permittedOperations: ["GET_TICKET_STATUS", "VERIFY_TICKET", "CHECK_ELIGIBILITY", "CHECK_PRICE", "REQUEST_TRANSFER", "REQUEST_REISSUE", "CONFIRM_FULFILLMENT"], ticketBook: p.ticketBook }), healthStatus: "UP", lastHealthCheckAt: new Date() },
    });

    let evidenceId: string | null = null;
    if (p.evidence) {
      const ev = await prisma.authorizationEvidence.upsert({
        where: { id: `ev-${p.code}` },
        update: { type: p.evidence.type, reference: p.evidence.reference, summary: p.evidence.summary, verifiedAt: new Date(), verifiedBy: admin.id },
        create: { id: `ev-${p.code}`, providerId: prov.id, type: p.evidence.type, reference: p.evidence.reference, summary: p.evidence.summary, submittedBy: "provider", verifiedBy: admin.id, verifiedAt: new Date() },
      });
      evidenceId = ev.id;
    }

    const auth = await prisma.providerAuthorization.upsert({
      where: { id: `auth-${p.code}` },
      update: { status: p.authStatus, evidenceId, effectiveFrom: p.effectiveFrom ?? new Date(now - 30 * D), effectiveTo: p.effectiveTo ?? new Date(now + 300 * D), verifiedAt: evidenceId ? new Date() : null, revokedAt: p.authStatus === "REVOKED" ? new Date(now - 5 * D) : null, conditions: JSON.stringify(p.conditions ?? []), provenance: p.provenance, permittedCategories: JSON.stringify([p.categoryKey]), permittedOperations: JSON.stringify(["GET_TICKET_STATUS", "VERIFY_TICKET", "CHECK_ELIGIBILITY", "CHECK_PRICE", "REQUEST_TRANSFER", "REQUEST_REISSUE", "CONFIRM_FULFILLMENT"]) },
      create: {
        id: `auth-${p.code}`, providerId: prov.id, scope: "RESELL_INTERMEDIARY",
        permittedCategories: JSON.stringify([p.categoryKey]),
        permittedOperations: JSON.stringify(["GET_TICKET_STATUS", "VERIFY_TICKET", "CHECK_ELIGIBILITY", "CHECK_PRICE", "REQUEST_TRANSFER", "REQUEST_REISSUE", "CONFIRM_FULFILLMENT"]),
        territory: "BD", agreementRef: p.evidence?.reference ?? null, evidenceId,
        conditions: JSON.stringify(p.conditions ?? []),
        status: p.authStatus, policyVersion: "v1", provenance: p.provenance,
        effectiveFrom: p.effectiveFrom ?? new Date(now - 30 * D),
        effectiveTo: p.effectiveTo ?? new Date(now + 300 * D),
        verifiedAt: evidenceId ? new Date() : null,
        revokedAt: p.authStatus === "REVOKED" ? new Date(now - 5 * D) : null,
      },
    });

    await prisma.providerPolicy.upsert({
      where: { providerId_version: { providerId: prov.id, version: "v1" } },
      update: { rules: JSON.stringify(p.rules), status: "ACTIVE" },
      create: { providerId: prov.id, version: "v1", rules: JSON.stringify(p.rules), effectiveFrom: new Date(now - 30 * D), status: "ACTIVE" },
    });
  }

  const provByCode = (code: string) => prisma.provider.findUnique({ where: { code } }).then((p) => p!);

  // ── Verified tickets & listings (marketplace) ──
  const mkTicket = async (o: {
    reference: string; categoryKey: string; providerCode: string; sellerId: string; ticketType: "HARDCOPY" | "ONLINE_COPY";
    fields: Record<string, unknown>; price: number; eventDate: Date; scheduledEndHours: number; secretRef: string;
  }) => {
    const provider = await provByCode(o.providerCode);
    const t = await prisma.ticket.upsert({
      where: { reference: o.reference },
      update: { status: "VERIFIED" },
      create: {
        reference: o.reference, categoryKey: o.categoryKey, providerId: provider.id, sellerId: o.sellerId,
        ticketType: o.ticketType, status: "VERIFIED",
        fields: JSON.stringify(o.fields),
        originalPrice: new Prisma.Decimal(o.price),
        eventDate: o.eventDate,
        scheduledEndTime: new Date(o.eventDate.getTime() + o.scheduledEndHours * H),
        secretRef: o.secretRef,
        notes: "Demo seed ticket (synthetic)",
      },
    });
    await prisma.sellerAuthority.upsert({
      where: { ticketId: t.id },
      update: { status: "CONFIRMED" },
      create: { ticketId: t.id, method: "BOOKING_REFERENCE", bookingRefMasked: `****${o.secretRef.slice(-4)}`, purchaserNameMasked: "R*** A***", purchaseDate: new Date(now - 5 * D), status: "CONFIRMED" },
    });
    await prisma.resaleEligibility.upsert({
      where: { ticketId: t.id },
      update: { overall: "ELIGIBLE", providerAuthPassed: true, ticketPassed: true, sellerAuthorityPassed: true, reasons: JSON.stringify(["seed_demo_eligible"]) },
      create: { ticketId: t.id, providerAuthPassed: true, ticketPassed: true, sellerAuthorityPassed: true, overall: "ELIGIBLE", reasons: JSON.stringify(["seed_demo_eligible"]), policyVersion: "v1" },
    });
    await prisma.ticketVerification.upsert({
      where: { id: `tv-${o.reference}` },
      update: { decision: "VERIFIED" },
      create: { id: `tv-${o.reference}`, ticketId: t.id, decision: "VERIFIED", providerAuthStatus: "AUTHORIZED", ticketEligibility: "ELIGIBLE", sellerAuthorityStatus: "CONFIRMED", reasons: JSON.stringify(["seed_demo_verified"]), evidence: JSON.stringify({ provenance: "SIMULATED" }), policyVersion: "v1", riskScore: 0, mode: "SIMULATED" },
    });
    return t;
  };

  const mkListing = async (o: { ticketId: string; sellerId: string; title: string; description: string; categoryKey: string; resale: number; official: number; featured?: boolean }) => {
    const listing = await prisma.listing.upsert({
      where: { code: o.title.toUpperCase().replace(/[^A-Z0-9]+/g, "-").slice(0, 20) + "-" + o.ticketId.slice(-5).toUpperCase() },
      update: { status: "ACTIVE", resalePrice: new Prisma.Decimal(o.resale), officialPrice: new Prisma.Decimal(o.official), priceVerificationStatus: "VERIFIED" },
      create: {
        code: o.title.toUpperCase().replace(/[^A-Z0-9]+/g, "-").slice(0, 20) + "-" + o.ticketId.slice(-5).toUpperCase(),
        ticketId: o.ticketId, sellerId: o.sellerId, title: o.title, description: o.description,
        categoryKey: o.categoryKey,
        resalePrice: new Prisma.Decimal(o.resale), officialPrice: new Prisma.Decimal(o.official),
        officialPriceRef: `SEED-PRICE-${o.ticketId.slice(-6).toUpperCase()}`,
        officialPriceVerifiedAt: new Date(), priceVerificationStatus: "VERIFIED",
        feePolicyVersion: "v1", status: "ACTIVE", approvedBy: admin.id, approvedAt: new Date(now - 3 * D),
        expiresAt: new Date(now + 25 * D), featured: o.featured ?? false,
      },
    });
    await prisma.listingEvent.upsert({
      where: { id: `le-${listing.id}-seed` },
      update: {},
      create: { id: `le-${listing.id}-seed`, listingId: listing.id, type: "APPROVED", actorId: admin.id, data: JSON.stringify({ seeded: true }) },
    });
    return listing;
  };

  // Marketplace listings - a spread of categories, ticket types and prices
  const tBus1 = await mkTicket({ reference: "TKT-BUS-1001", categoryKey: "bus", providerCode: "GREENLINE", sellerId: seller.id, ticketType: "HARDCOPY",
    fields: { operator: "Green Line Paribahan", origin: "Dhaka", destination: "Chattogram", travelDate: new Date(now + 6 * D).toISOString(), departureTime: "07:30", seatInfo: "B-12, 13", coachClass: "Business" }, price: 1200, eventDate: new Date(now + 6 * D), scheduledEndHours: 2, secretRef: "GL-8837421" });
  await mkListing({ ticketId: tBus1.id, sellerId: seller.id, title: "Dhaka → Chattogram Business Class (Green Line)", description: "Front-row business class seats, morning departure from Arambagh. Handover at Banani or courier.", categoryKey: "bus", resale: 1100, official: 1200, featured: true });

  const tBus2 = await mkTicket({ reference: "TKT-BUS-1002", categoryKey: "bus", providerCode: "GREENLINE", sellerId: seller.id, ticketType: "ONLINE_COPY",
    fields: { operator: "Green Line Paribahan", origin: "Dhaka", destination: "Cox's Bazar", travelDate: new Date(now + 9 * D).toISOString(), departureTime: "22:00", seatInfo: "SL-4, 5", coachClass: "Business Sleeper" }, price: 1500, eventDate: new Date(now + 9 * D), scheduledEndHours: 2, secretRef: "GL-7712093" });
  await mkListing({ ticketId: tBus2.id, sellerId: seller.id, title: "Dhaka → Cox's Bazar Business Sleeper", description: "Two adjacent sleeper seats, e-ticket. Instant transfer after purchase.", categoryKey: "bus", resale: 1450, official: 1500, featured: true });

  const tTrain1 = await mkTicket({ reference: "TKT-TRN-2001", categoryKey: "train", providerCode: "BRAILWAY", sellerId: seller.id, ticketType: "ONLINE_COPY",
    fields: { trainName: "Parabat Express", route: "Dhaka → Sylhet", coach: "SN", seat: "42A", travelDate: new Date(now + 8 * D).toISOString(), departureTime: "06:40", pnr: "BR-5510233" }, price: 620, eventDate: new Date(now + 8 * D), scheduledEndHours: 4, secretRef: "BR-5510233" });
  await mkListing({ ticketId: tTrain1.id, sellerId: seller.id, title: "Parabat Express Dhaka → Sylhet (SN-42A)", description: "Shilpakala-class seat, e-ticket with PNR verified against railway records.", categoryKey: "train", resale: 590, official: 620 });

  const tTrain2 = await mkTicket({ reference: "TKT-TRN-2002", categoryKey: "train", providerCode: "BRAILWAY", sellerId: seller.id, ticketType: "ONLINE_COPY",
    fields: { trainName: "Lalmoni Express", route: "Dhaka → Rajshahi", coach: "S", seat: "18B", travelDate: new Date(now + 12 * D).toISOString(), departureTime: "14:20", pnr: "BR-5510442" }, price: 940, eventDate: new Date(now + 12 * D), scheduledEndHours: 4, secretRef: "BR-5510442" });
  const lTrain2 = await mkListing({ ticketId: tTrain2.id, sellerId: seller.id, title: "Lalmoni Express Dhaka → Rajshahi (S-18B)", description: "Second-class seat for next week. E-ticket, transferable per railway policy.", categoryKey: "train", resale: 900, official: 940 });
  await prisma.listing.update({ where: { id: lTrain2.id }, data: { status: "PENDING_APPROVAL" } });

  const tShip1 = await mkTicket({ reference: "TKT-SHP-3001", categoryKey: "ship", providerCode: "STARSHIP", sellerId: seller.id, ticketType: "HARDCOPY",
    fields: { operator: "Star Line", route: "Dhaka (Sadarghat) → Hularhat", cabinOrSeat: "Double Cabin Deck-2", departureDate: new Date(now + 10 * D).toISOString(), departureTime: "18:00" }, price: 2500, eventDate: new Date(now + 10 * D), scheduledEndHours: 6, secretRef: "SL-2210054" });
  await mkListing({ ticketId: tShip1.id, sellerId: seller.id, title: "Star Line Launch - Double Cabin (Deck 2)", description: "Private double cabin, Sadarghat departure 6 PM. Face-to-face handover preferred.", categoryKey: "ship", resale: 2350, official: 2500 });

  const tMovie1 = await mkTicket({ reference: "TKT-MOV-4001", categoryKey: "movie", providerCode: "CINEPLEX", sellerId: seller.id, ticketType: "ONLINE_COPY",
    fields: { cinema: "CinePlex Jamuna", movie: "Avatar: The Way of Water", showDate: new Date(now + 2 * D).toISOString(), showTime: "19:15", seat: "J-7, J-8", screen: "Hall 3", pnr: "CP-9045210" }, price: 450, eventDate: new Date(now + 2 * D), scheduledEndHours: 3, secretRef: "CP-9045210" });
  await mkListing({ ticketId: tMovie1.id, sellerId: seller.id, title: "CinePlex Jamuna - Avatar (2 seats J-7/8)", description: "Two adjacent seats for tomorrow evening show. E-ticket transfer.", categoryKey: "movie", resale: 420, official: 450, featured: true });

  const tMovie2 = await mkTicket({ reference: "TKT-MOV-4002", categoryKey: "movie", providerCode: "CINEPLEX", sellerId: seller.id, ticketType: "HARDCOPY",
    fields: { cinema: "CinePlex Bashundhara", movie: "Toofan", showDate: new Date(now + 3 * D).toISOString(), showTime: "16:45", seat: "H-14", screen: "Hall 1", pnr: "CP-9045211" }, price: 380, eventDate: new Date(now + 3 * D), scheduledEndHours: 3, secretRef: "CP-9045211" });
  await mkListing({ ticketId: tMovie2.id, sellerId: seller.id, title: "CinePlex Bashundhara - Toofan (H-14)", description: "Single seat, hardcopy. Handover near Bashundhara Gate.", categoryKey: "movie", resale: 350, official: 380 });

  const tPark1 = await mkTicket({ reference: "TKT-PRK-5001", categoryKey: "park", providerCode: "DREAMLAND", sellerId: seller.id, ticketType: "ONLINE_COPY",
    fields: { parkName: "DreamLand Park", visitDate: new Date(now + 7 * D).toISOString(), sessionType: "Full-day Entry", sessionEndTime: "20:00", pnr: "DL-5560771" }, price: 900, eventDate: new Date(now + 7 * D), scheduledEndHours: 2, secretRef: "DL-5560771" });
  await mkListing({ ticketId: tPark1.id, sellerId: seller.id, title: "DreamLand Park - Full-day Entry Pass", description: "Weekend full-day pass. Name-change transfer handled by park API.", categoryKey: "park", resale: 850, official: 900, featured: true });

  // Tickets that demonstrate blocked states (no listing)
  await mkTicket({ reference: "TKT-FLT-6001", categoryKey: "flight", providerCode: "AIRMOON", sellerId: seller.id, ticketType: "ONLINE_COPY",
    fields: { airline: "AirMoon", origin: "Dhaka", destination: "Jashore", flightNumber: "AM-213", departureDate: new Date(now + 5 * D).toISOString(), pnr: "AM-3340991" }, price: 6500, eventDate: new Date(now + 5 * D), scheduledEndHours: 3, secretRef: "AM-3340991" }).then(async (t) => {
    await prisma.ticket.update({ where: { id: t.id }, data: { status: "RESALE_INELIGIBLE" } });
    await prisma.resaleEligibility.update({ where: { ticketId: t.id }, data: { overall: "INELIGIBLE", providerAuthPassed: false, reasons: JSON.stringify(["authorization_expired_no_resale"]) } });
    await prisma.ticketVerification.update({ where: { id: `tv-${t.reference}` }, data: { decision: "RESALE_INELIGIBLE", providerAuthStatus: "EXPIRED" } });
  });

  await mkTicket({ reference: "TKT-EVT-7001", categoryKey: "event", providerCode: "EVENTX", sellerId: seller.id, ticketType: "HARDCOPY",
    fields: { eventName: "Dhaka Music Fest", venue: "ICCB, Bashundhara", eventDate: new Date(now + 15 * D).toISOString(), endTime: "22:00", ticketType: "Regular" }, price: 3000, eventDate: new Date(now + 15 * D), scheduledEndHours: 6, secretRef: "EX-1012233" }).then(async (t) => {
    await prisma.ticket.update({ where: { id: t.id }, data: { status: "RESALE_INELIGIBLE" } });
    await prisma.resaleEligibility.update({ where: { ticketId: t.id }, data: { overall: "INELIGIBLE", providerAuthPassed: false, reasons: JSON.stringify(["authorization_revoked_no_resale"]) } });
    await prisma.ticketVerification.update({ where: { id: `tv-${t.reference}` }, data: { decision: "RESALE_INELIGIBLE", providerAuthStatus: "REVOKED" } });
  });

  // A ticket requiring manual review
  const tPending = await mkTicket({ reference: "TKT-SKY-8001", categoryKey: "flight", providerCode: "SKYWINGS", sellerId: seller.id, ticketType: "ONLINE_COPY",
    fields: { airline: "SkyWings", origin: "Dhaka", destination: "Sylhet", flightNumber: "SW-441", departureDate: new Date(now + 14 * D).toISOString(), pnr: "SW-7712340" }, price: 7200, eventDate: new Date(now + 14 * D), scheduledEndHours: 3, secretRef: "SW-7712340" });
  await prisma.ticket.update({ where: { id: tPending.id }, data: { status: "REQUIRES_REVIEW" } });
  await prisma.resaleEligibility.update({ where: { ticketId: tPending.id }, data: { overall: "REQUIRES_REVIEW", providerAuthPassed: false, reasons: JSON.stringify(["authorization_pending_manual_review"]) } });
  await prisma.ticketVerification.update({ where: { id: `tv-${tPending.reference}` }, data: { decision: "REQUIRES_REVIEW", providerAuthStatus: "PENDING_REVIEW" } });

  // ── Demo transactions ──
  const lBus1 = await prisma.listing.findFirst({ where: { ticketId: tBus1.id } });
  const lMovie1 = await prisma.listing.findFirst({ where: { ticketId: tMovie1.id } });
  if (lMovie1) {
    // Completed ONLINE_COPY transaction with payout history
    const fee = new Prisma.Decimal(20);
    const price = lMovie1.resalePrice;
    const total = price.plus(fee);
    const txn = await prisma.transaction.upsert({
      where: { code: "TRX-DEMO-001" },
      update: { status: "COMPLETED" },
      create: {
        code: "TRX-DEMO-001", listingId: lMovie1.id, buyerId: buyer.id, sellerId: seller.id,
        ticketType: "ONLINE_COPY", status: "COMPLETED",
        ticketPrice: price, platformFee: fee, buyerTotal: total, currency: "BDT",
        paymentMode: "FULL_ONLINE",
        scheduledEndTime: new Date(now + 2 * D + 3 * H), graceEndsAt: new Date(now + 2 * D + 27 * H),
      },
    });
    for (const [from, to, actor] of [["AWAITING_PAYMENT", "PAYMENT_CONFIRMED", "SYSTEM"], ["PAYMENT_CONFIRMED", "FULFILLMENT_PROCESSING", "SYSTEM"], ["FULFILLMENT_PROCESSING", "FULFILLED", "SYSTEM"], ["FULFILLED", "AWAITING_COMPLETION", "SYSTEM"], ["AWAITING_COMPLETION", "GRACE_PERIOD", "SYSTEM"], ["GRACE_PERIOD", "AUTO_COMPLETED", "SYSTEM"], ["AUTO_COMPLETED", "COMPLETED", "SYSTEM"]] as [string, string, string][]) {
      await prisma.transactionEvent.upsert({ where: { id: `te-${txn.id}-${to}` }, update: {}, create: { id: `te-${txn.id}-${to}`, transactionId: txn.id, fromStatus: from, toStatus: to, actor, reason: "seed_demo_history" } });
    }
    await prisma.payment.upsert({
      where: { idempotencyKey: `seed-pay-${txn.id}` },
      update: { status: "SUCCEEDED" },
      create: { transactionId: txn.id, kind: "FULL_PAYMENT", gateway: "SSLCOMMERZ", gatewayRef: "SEED-DEMO-01", method: "bkash", amount: total, currency: "BDT", status: "SUCCEEDED", mode: "SANDBOX", idempotencyKey: `seed-pay-${txn.id}`, rawPayload: JSON.stringify({ seeded: true }) },
    });
    await prisma.fulfillmentRecord.upsert({
      where: { transactionId: txn.id },
      update: { status: "CONFIRMED" },
      create: { transactionId: txn.id, method: "DIGITAL_DOWNLOAD", status: "CONFIRMED", buyerConfirmedAt: new Date(now - D) },
    });
    await prisma.completionRecord.upsert({
      where: { transactionId: txn.id },
      update: {},
      create: { transactionId: txn.id, scheduledEndTime: new Date(now + 2 * D + 3 * H), graceEndsAt: new Date(now + 2 * D + 27 * H), completionType: "AUTO", disputeExists: false, proofNote: "Demo seed: auto-completed after grace period. Does NOT prove actual attendance." },
    });
    await prisma.ledgerEntry.createMany({
      data: [
        { transactionId: txn.id, type: "SELLER_TICKET_PRICE", account: "SELLER_RECEIVABLE", credit: price, currency: "BDT", note: "Demo seed entry" },
        { transactionId: txn.id, type: "PLATFORM_FEE", account: "PLATFORM_REVENUE", credit: fee, currency: "BDT", note: "Demo seed entry" },
        { transactionId: txn.id, type: "SELLER_PAYOUT", account: "SELLER_PAID_DIRECT", debit: price, currency: "BDT", note: "Demo seed entry" },
      ],
    });
    await prisma.sellerPayout.upsert({
      where: { code: "PYT-DEMO-001" },
      update: { status: "PAID", processedAt: new Date(now - 2 * H) },
      create: { code: "PYT-DEMO-001", sellerId: seller.id, transactionId: txn.id, method: "BKASH", payoutAccountId: payoutAccount.id, amount: price, status: "PAID", eligibleAt: new Date(now - 4 * H), processedAt: new Date(now - 2 * H), mode: "SIMULATED" },
    });
    await prisma.listing.update({ where: { id: lMovie1.id }, data: { status: "ACTIVE" } });
    await prisma.notification.upsert({
      where: { id: "notif-demo-1" },
      update: {},
      create: { id: "notif-demo-1", userId: buyer.id, category: "TRANSACTION", title: "Transaction completed", body: `Your purchase ${txn.code} is completed. The provider-approved ticket is in your purchases.`, data: JSON.stringify({ transactionId: txn.id }) },
    });
  }

  if (lBus1) {
    // Hardcopy transaction awaiting fulfillment (buyer paid platform fee)
    const feeBus = new Prisma.Decimal(Math.max(20, Math.round(Number(lBus1.resalePrice) * 0.02 * 100) / 100));
    const txnH = await prisma.transaction.upsert({
      where: { code: "TRX-DEMO-002" },
      update: { status: "FULFILLMENT_PENDING" },
      create: {
        code: "TRX-DEMO-002", listingId: lBus1.id, buyerId: buyer2.id, sellerId: seller.id,
        ticketType: "HARDCOPY", status: "FULFILLMENT_PENDING",
        ticketPrice: lBus1.resalePrice, platformFee: feeBus, buyerTotal: feeBus, currency: "BDT",
        paymentMode: "FEE_ONLY_ONLINE",
        scheduledEndTime: new Date(now + 6 * D + 2 * H), graceEndsAt: new Date(now + 6 * D + 26 * H),
      },
    });
    await prisma.payment.upsert({
      where: { idempotencyKey: `seed-pay-${txnH.id}` },
      update: { status: "SUCCEEDED" },
      create: { transactionId: txnH.id, kind: "PLATFORM_FEE", gateway: "SSLCOMMERZ", gatewayRef: "SEED-DEMO-02", method: "bkash", amount: feeBus, currency: "BDT", status: "SUCCEEDED", mode: "SANDBOX", idempotencyKey: `seed-pay-${txnH.id}` },
    });
    await prisma.fulfillmentRecord.upsert({
      where: { transactionId: txnH.id },
      update: { status: "ARRANGED" },
      create: { transactionId: txnH.id, method: "FACE_TO_FACE", status: "ARRANGED", locationHint: "Star Kabab, Banani branch (public meeting point)" },
    });
    await prisma.ledgerEntry.createMany({
      data: [
        { transactionId: txnH.id, type: "PLATFORM_FEE", account: "PLATFORM_REVENUE", credit: feeBus, currency: "BDT", note: "Platform fee collected online (hardcopy flow)" },
        { transactionId: txnH.id, type: "SELLER_TICKET_PRICE", account: "SELLER_RECEIVABLE", credit: lBus1.resalePrice, currency: "BDT", note: "Seller receives ticket price directly at handover" },
      ],
    });
    await prisma.sellerPayout.upsert({
      where: { code: "PYT-DEMO-002" },
      update: {},
      create: { code: "PYT-DEMO-002", sellerId: seller.id, transactionId: txnH.id, method: "BKASH", payoutAccountId: payoutAccount.id, amount: lBus1.resalePrice, status: "PENDING", mode: "SIMULATED" },
    });
    await prisma.notification.upsert({
      where: { id: "notif-demo-2" },
      update: {},
      create: { id: "notif-demo-2", userId: seller.id, category: "FULFILLMENT", title: "Handover arranged", body: "Buyer Mahin K. confirmed the Banani meeting point for TRX-DEMO-002.", data: JSON.stringify({ transactionId: txnH.id }) },
    });
  }

  // ── Research scenarios ──
  const authCases: ResearchCaseJson[] = [
    { id: "A1", label: "Fully authorized provider, clean ticket", provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "approve", category: "clearly_approvable" } },
    { id: "A2", label: "No authorization record at all", provider: { authRecord: null, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "reject", category: "clearly_rejectable" } },
    { id: "A3", label: "Authorization record but no evidence attached", provider: { authRecord: { status: "AUTHORIZED", evidence: false, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "review", category: "needs_review" } },
    { id: "A4", label: "Authorization expired", provider: { authRecord: { status: "EXPIRED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "reject", category: "clearly_rejectable" } },
    { id: "A5", label: "Authorization revoked", provider: { authRecord: { status: "REVOKED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "reject", category: "clearly_rejectable" } },
    { id: "A6", label: "Authorization status unknown", provider: { authRecord: { status: "UNKNOWN", evidence: false, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "review", category: "needs_review" } },
    { id: "A7", label: "Conditional authorization, conditions unmet", provider: { authRecord: { status: "CONDITIONAL", evidence: true, conditionsAllPass: false }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "reject", category: "clearly_rejectable" } },
    { id: "A8", label: "Authorized provider but API incapable (capability ≠ permission)", provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: false, hasPriceApi: false }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "review", category: "needs_review" } },
    { id: "A9", label: "Pending-review authorization", provider: { authRecord: { status: "PENDING_REVIEW", evidence: false, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "review", category: "needs_review" } },
    { id: "A10", label: "Not-authorized provider (explicit)", provider: { authRecord: { status: "NOT_AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "reject", category: "clearly_rejectable" } },
  ];

  const faultCases: ResearchCaseJson[] = [
    { id: "F1", label: "Provider timeout during verification", provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, fault: { timeout: true }, groundTruth: { expected: "approve", category: "clearly_approvable" } },
    { id: "F2", label: "Duplicate webhook replay", provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, fault: { duplicateWebhook: true }, groundTruth: { expected: "approve", category: "clearly_approvable" } },
    { id: "F3", label: "Timeout + duplicate submission", provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: true, identifierPresent: true }, fault: { timeout: true, duplicateWebhook: true }, groundTruth: { expected: "review", category: "needs_review" } },
    { id: "F4", label: "Ticket already used", provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "USED", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "reject", category: "clearly_rejectable" } },
    { id: "F5", label: "Transfer-restricted ticket", provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: true, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "reject", category: "clearly_rejectable" } },
    { id: "F6", label: "Resale price above official cap", provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 1.15, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "reject", category: "clearly_rejectable" } },
  ];

  const fraudCases: ResearchCaseJson[] = [
    { id: "R1", label: "Fraudulent ticket with genuine-looking PNR", provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: false, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: true, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "review", category: "fraudulent" } },
    { id: "R2", label: "Seller authority failed", provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "FAILED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "reject", category: "clearly_rejectable" } },
    { id: "R3", label: "Seller authority evidence missing", provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "MISSING", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "review", category: "needs_review" } },
    { id: "R4", label: "Event already passed", provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: true, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: true }, groundTruth: { expected: "reject", category: "clearly_rejectable" } },
    { id: "R5", label: "No identifier present", provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "NOT_FOUND", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: false, identifierPresent: false }, groundTruth: { expected: "review", category: "needs_review" } },
    { id: "R6", label: "Duplicate submission of same PNR", provider: { authRecord: { status: "AUTHORIZED", evidence: true, conditionsAllPass: true }, adapterCapable: true, hasPriceApi: true }, ticket: { status: "VALID", eventPassed: false, transferRestricted: false, fieldsMatch: true, sellerAuthority: "CONFIRMED", resaleToOfficialRatio: 0.9, isFraudulent: false, duplicateSubmission: true, identifierPresent: true }, groundTruth: { expected: "review", category: "needs_review" } },
  ];

  const scenarios = [
    { code: "SCN-AUTH-GATE", name: "Authorization gate correctness", description: "Does each method approve only providers with verified, non-expired, non-revoked authorization? Missing evidence must NOT approve.", category: "authorization", cases: authCases },
    { code: "SCN-FAULT-DUP", name: "Faults, duplicates & policy violations", description: "Timeouts, duplicate webhooks/submissions, used tickets, transfer restrictions and price-cap violations.", category: "reliability", cases: faultCases },
    { code: "SCN-FRAUD-AUTH", name: "Seller authority & fraud screening", description: "Fraudulent tickets, failed/missing seller authority, expired events and identifier-only weak spots.", category: "fraud", cases: fraudCases },
  ];

  for (const s of scenarios) {
    const truth = s.cases.map((c) => ({ id: c.id, expected: c.groundTruth.expected, category: c.groundTruth.category }));
    await prisma.researchScenario.upsert({
      where: { code: s.code },
      update: { name: s.name, description: s.description, groundTruth: JSON.stringify(truth), testCases: JSON.stringify(s.cases) },
      create: { code: s.code, name: s.name, description: s.description, category: s.category, groundTruth: JSON.stringify(truth), testCases: JSON.stringify(s.cases) },
    });
  }

  console.log("Seed complete.");
  await prisma.user.updateMany({ where: { email: { endsWith: "@ticketopia.dev" }, dateOfBirth: null }, data: { dateOfBirth: new Date("1995-05-15") } });
  console.log("  Super admin : superadmin@ticketopia.dev / Super#Admin1");
  console.log("  Admin       : admin@ticketopia.dev / Admin#Pass1");
  console.log("  Seller      : seller@ticketopia.dev / Seller#Pass1 (KYC approved)");
  console.log("  Seller      : newseller@ticketopia.dev / Seller#Pass1 (KYC under review)");
  console.log("  Buyer       : buyer@ticketopia.dev / Buyer#Pass1");
  console.log("  Buyer       : buyer2@ticketopia.dev / Buyer#Pass1");
}

type ResearchCaseJson = {
  id: string;
  label: string;
  provider: { authRecord: null | { status: string; evidence: boolean; conditionsAllPass: boolean }; adapterCapable: boolean; hasPriceApi: boolean };
  ticket: { status: string; eventPassed: boolean; transferRestricted: boolean; fieldsMatch: boolean; sellerAuthority: string; resaleToOfficialRatio: number; isFraudulent: boolean; duplicateSubmission: boolean; identifierPresent: boolean };
  fault?: { timeout?: boolean; duplicateWebhook?: boolean };
  groundTruth: { expected: "approve" | "reject" | "review"; category: string };
};

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
