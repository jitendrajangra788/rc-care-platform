import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { defaultSettings } from "./defaults";
import {
  hasRemoteDb,
  remoteAcquireLock,
  remoteReadDb,
  remoteReleaseLock,
  remoteStoreLabel,
  remoteWriteDb,
} from "./db-remote";
import { seedDb } from "./seed";
import type { DbShape } from "./types";

/**
 * Local: `.data/db.json` (gitignored).
 * Vercel/serverless: Upstash / Vercel KV (durable). Falls back to /tmp only if
 * no Redis env is configured (data will NOT survive cold starts).
 */
const legacyDbPath = path.join(process.cwd(), "data", "db.json");
const localDbPath = path.join(process.cwd(), ".data", "db.json");
const tmpDbPath = path.join(os.tmpdir(), "rc-care-db.json");
const isServerless =
  process.env.VERCEL === "1" || process.env.AWS_LAMBDA_FUNCTION_NAME != null;

function cloneSeed(): DbShape {
  return ensureArrays(JSON.parse(JSON.stringify(seedDb)) as DbShape);
}

function ensureArrays(db: DbShape): DbShape {
  db.attendance = db.attendance || [];
  db.medications = db.medications || [];
  db.activities = db.activities || [];
  db.salaryPayouts = db.salaryPayouts || [];
  db.monthlySalaries = db.monthlySalaries || [];
  db.careLocations = db.careLocations || [];
  db.siteAllotments = db.siteAllotments || [];
  db.leaves = db.leaves || [];
  db.nurseAvailability = db.nurseAvailability || [];
  db.documents = db.documents || [];
  db.sosAlerts = db.sosAlerts || [];
  db.medSchedules = db.medSchedules || [];
  db.advances = db.advances || [];
  db.doctorNotes = db.doctorNotes || [];
  db.callLogs = db.callLogs || [];
  db.auditLogs = db.auditLogs || [];
  db.patients = db.patients || [];
  db.carePlans = db.carePlans || [];
  db.vitals = db.vitals || [];
  db.careReports = db.careReports || [];
  db.complaints = db.complaints || [];
  db.expenses = db.expenses || [];
  db.payments = db.payments || [];
  db.notifications = db.notifications || [];
  db.homeCareRequests = db.homeCareRequests || [];
  db.careerApplications = db.careerApplications || [];
  db.settings = { ...defaultSettings, ...(db.settings || {}) };
  db.staff = (db.staff || []).map((s) => ({
    ...s,
    salaryPerShift: typeof s.salaryPerShift === "number" ? s.salaryPerShift : 700,
    performanceScore: s.performanceScore ?? 80,
  }));
  // Family + patient are one portal
  db.users = (db.users || []).map((u) =>
    u.role === "patient" ? { ...u, role: "family" as const } : u,
  );
  return db;
}

function needsMigrate(db: Partial<DbShape>) {
  if (!Array.isArray(db.attendance)) return true;
  if (!Array.isArray(db.medications)) return true;
  if (!Array.isArray(db.activities)) return true;
  if (!Array.isArray(db.salaryPayouts)) return true;
  if (!Array.isArray(db.monthlySalaries)) return true;
  if (!Array.isArray(db.careLocations)) return true;
  if (!Array.isArray(db.siteAllotments)) return true;
  if (!Array.isArray(db.leaves)) return true;
  if (!Array.isArray(db.nurseAvailability)) return true;
  if (!Array.isArray(db.documents)) return true;
  if (!Array.isArray(db.sosAlerts)) return true;
  if (!Array.isArray(db.medSchedules)) return true;
  if (!Array.isArray(db.advances)) return true;
  if (!Array.isArray(db.doctorNotes)) return true;
  if (!Array.isArray(db.callLogs)) return true;
  if (!Array.isArray(db.auditLogs)) return true;
  if (!Array.isArray(db.patients)) return true;
  if (!Array.isArray(db.carePlans)) return true;
  if (!Array.isArray(db.vitals)) return true;
  if (!Array.isArray(db.careReports)) return true;
  if (!Array.isArray(db.complaints)) return true;
  if (!Array.isArray(db.expenses)) return true;
  if (!Array.isArray(db.payments)) return true;
  if (!Array.isArray(db.notifications)) return true;
  if (!db.settings) return true;
  const bookings = db.bookings || [];
  if (bookings.length > 0 && !bookings.some((b) => typeof b.lat === "number")) return true;
  const missingSalary = (db.staff || []).some((s) => typeof s.salaryPerShift !== "number");
  if (missingSalary) return true;
  return false;
}

function mergeMigrated(parsed: DbShape): DbShape {
  const merged = ensureArrays({
    ...seedDb,
    users: parsed.users?.length ? parsed.users : seedDb.users,
    staff: Array.isArray(parsed.staff)
      ? parsed.staff.map((s) => {
          const seeded = seedDb.staff.find((x) => x.id === s.id);
          return {
            ...s,
            email: s.email || parsed.users?.find((u) => u.id === s.userId)?.email,
            salaryMonthly: s.salaryMonthly ?? seeded?.salaryMonthly ?? 20000,
            salaryPerShift: s.salaryPerShift ?? seeded?.salaryPerShift ?? 700,
            performanceScore: s.performanceScore ?? 80,
          };
        })
      : seedDb.staff,
    bookings: (Array.isArray(parsed.bookings) ? parsed.bookings : seedDb.bookings).map((b) => {
      const seeded = seedDb.bookings.find((x) => x.id === b.id);
      return {
        ...b,
        lat: b.lat ?? seeded?.lat,
        lng: b.lng ?? seeded?.lng,
        geofenceRadiusM: b.geofenceRadiusM ?? seeded?.geofenceRadiusM ?? 250,
        upiId: b.upiId || "roshancare@upi",
      };
    }),
    attendance: (parsed.attendance || []).map((a) => ({
      ...a,
      dutyDate: a.dutyDate || a.createdAt?.slice(0, 10) || new Date().toISOString().slice(0, 10),
      type: a.type === "present" ? "morning" : a.type === "checkout" ? "evening" : a.type,
    })),
    salaryPayouts: parsed.salaryPayouts || [],
    monthlySalaries: parsed.monthlySalaries || seedDb.monthlySalaries || [],
    careLocations: Array.isArray(parsed.careLocations) ? parsed.careLocations : seedDb.careLocations,
    siteAllotments: Array.isArray(parsed.siteAllotments) ? parsed.siteAllotments : seedDb.siteAllotments,
    medications: parsed.medications || seedDb.medications,
    activities: parsed.activities || seedDb.activities || [],
    careNotes: Array.isArray(parsed.careNotes) ? parsed.careNotes : seedDb.careNotes,
    invoices: Array.isArray(parsed.invoices) ? parsed.invoices : seedDb.invoices,
    leads: Array.isArray(parsed.leads) ? parsed.leads : seedDb.leads,
    leaves: Array.isArray(parsed.leaves) ? parsed.leaves : seedDb.leaves || [],
    nurseAvailability: Array.isArray(parsed.nurseAvailability)
      ? parsed.nurseAvailability
      : seedDb.nurseAvailability || [],
    documents: parsed.documents || [],
    sosAlerts: parsed.sosAlerts || [],
    medSchedules: parsed.medSchedules || seedDb.medSchedules || [],
    advances: parsed.advances || [],
    doctorNotes: parsed.doctorNotes || [],
    callLogs: parsed.callLogs || [],
    auditLogs: parsed.auditLogs || [],
    patients: Array.isArray(parsed.patients) ? parsed.patients : seedDb.patients || [],
    carePlans: parsed.carePlans || seedDb.carePlans || [],
    vitals: parsed.vitals || seedDb.vitals || [],
    careReports: parsed.careReports || seedDb.careReports || [],
    complaints: parsed.complaints || seedDb.complaints || [],
    expenses: parsed.expenses || seedDb.expenses || [],
    payments: parsed.payments || seedDb.payments || [],
    notifications: parsed.notifications || seedDb.notifications || [],
    homeCareRequests: parsed.homeCareRequests || [],
    careerApplications: parsed.careerApplications || [],
    settings: { ...defaultSettings, ...(parsed.settings || seedDb.settings || {}) },
  });

  if (merged.patients?.length) {
    merged.bookings = merged.bookings.map((b) => {
      if (b.patientId) return b;
      const hit = merged.patients.find(
        (p) =>
          p.phone.replace(/\s/g, "") === b.phone.replace(/\s/g, "") ||
          p.name.toLowerCase() === b.patientName.toLowerCase(),
      );
      return hit ? { ...b, patientId: hit.id } : b;
    });
  }
  return merged;
}

type StoreMode = "remote" | "file" | "memory";

let storeMode: StoreMode | null = null;
let activeDbPath = localDbPath;
let memoryCache: { mtimeMs: number; db: DbShape } | null = null;
let remoteBootstrapped = false;
let warnedEphemeral = false;

/**
 * Short-lived read cache. One dashboard click reads the DB several times
 * (auth in layout + page), so concurrent/near-simultaneous reads share a
 * single KV/file read. Writes refresh the cache and write handlers bust it
 * after taking the write lock, so saved data is never stale. Callers always
 * receive a deep clone, preserving the previous fresh-object semantics.
 */
const READ_CACHE_MS = 2000;
let readCache: { at: number; db: DbShape } | null = null;
let readInflight: Promise<DbShape> | null = null;

function cloneDb(db: DbShape): DbShape {
  return JSON.parse(JSON.stringify(db)) as DbShape;
}

function freshReadCache(): DbShape | null {
  if (readCache && Date.now() - readCache.at < READ_CACHE_MS) {
    return cloneDb(readCache.db);
  }
  return null;
}

function bustReadCache() {
  readCache = null;
}

async function canUsePath(filePath: string): Promise<boolean> {
  try {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const probe = `${filePath}.probe`;
    await fs.writeFile(probe, "ok", "utf8");
    await fs.unlink(probe).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

async function resolveStore(): Promise<{ mode: StoreMode; filePath: string }> {
  if (storeMode) return { mode: storeMode, filePath: activeDbPath };

  if (hasRemoteDb()) {
    storeMode = "remote";
    activeDbPath = "remote://upstash";
    return { mode: "remote", filePath: activeDbPath };
  }

  if (isServerless && !warnedEphemeral) {
    warnedEphemeral = true;
    console.warn(
      "[db] No KV/Upstash env on Vercel — add/update/delete will NOT persist. Add Vercel KV (KV_REST_API_URL + KV_REST_API_TOKEN).",
    );
  }

  const candidates = isServerless ? [tmpDbPath, localDbPath] : [localDbPath, tmpDbPath];

  for (const candidate of candidates) {
    if (await canUsePath(candidate)) {
      storeMode = "file";
      activeDbPath = candidate;
      return { mode: "file", filePath: candidate };
    }
  }

  storeMode = "memory";
  activeDbPath = tmpDbPath;
  if (!memoryCache) {
    memoryCache = { mtimeMs: Date.now(), db: cloneSeed() };
  }
  return { mode: "memory", filePath: activeDbPath };
}

async function readJsonFile(filePath: string): Promise<DbShape | null> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return ensureArrays(JSON.parse(raw) as DbShape);
  } catch {
    return null;
  }
}

async function writeJsonFile(filePath: string, db: DbShape) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(db, null, 2), "utf8");
}

function normalizeLoaded(parsed: DbShape): DbShape {
  return needsMigrate(parsed) ? mergeMigrated(parsed) : ensureArrays(parsed);
}

async function ensureRemoteDb() {
  if (remoteBootstrapped && memoryCache) return;
  const remote = await remoteReadDb();
  if (remote) {
    const next = normalizeLoaded(remote);
    memoryCache = { mtimeMs: Date.now(), db: next };
    // Re-save if migration reshaped the document
    if (needsMigrate(remote)) {
      await remoteWriteDb(next);
    }
    remoteBootstrapped = true;
    return;
  }

  // First boot on KV — seed once and persist
  const seeded = cloneSeed();
  memoryCache = { mtimeMs: Date.now(), db: seeded };
  const ok = await remoteWriteDb(seeded);
  if (!ok) {
    console.error("[db] Failed to bootstrap remote DB — falling back to memory");
    storeMode = "memory";
  }
  remoteBootstrapped = true;
}

async function ensureFileDb(filePath: string) {
  try {
    let parsed = await readJsonFile(filePath);
    if (!parsed) {
      const legacy = await readJsonFile(legacyDbPath);
      if (legacy) {
        parsed = legacy;
        await writeJsonFile(filePath, legacy).catch(() => {});
      }
    }

    if (!parsed) {
      const seeded = cloneSeed();
      try {
        await writeJsonFile(filePath, seeded);
      } catch {
        storeMode = "memory";
        memoryCache = { mtimeMs: Date.now(), db: seeded };
        return;
      }
      memoryCache = { mtimeMs: Date.now(), db: seeded };
      return;
    }

    const next = normalizeLoaded(parsed);
    if (needsMigrate(parsed)) {
      try {
        await writeJsonFile(filePath, next);
      } catch {
        /* keep in memory */
      }
    }
    memoryCache = { mtimeMs: Date.now(), db: next };
  } catch {
    storeMode = "memory";
    memoryCache = { mtimeMs: Date.now(), db: cloneSeed() };
  }
}

async function ensureDb() {
  const store = await resolveStore();
  if (store.mode === "remote") {
    await ensureRemoteDb();
    return;
  }
  if (store.mode === "memory") {
    if (!memoryCache) memoryCache = { mtimeMs: Date.now(), db: cloneSeed() };
    return;
  }
  await ensureFileDb(store.filePath);
}

export async function getDbStoreInfo() {
  const store = await resolveStore();
  return {
    mode: store.mode,
    remote: remoteStoreLabel(),
    durable: store.mode === "remote" || (store.mode === "file" && !isServerless),
    serverless: isServerless,
    path: store.filePath,
  };
}

export async function readDb(): Promise<DbShape> {
  await ensureDb();

  if (storeMode === "memory") {
    if (!memoryCache) memoryCache = { mtimeMs: Date.now(), db: cloneSeed() };
    return memoryCache.db;
  }

  const cached = freshReadCache();
  if (cached) return cached;

  if (!readInflight) {
    readInflight = (async () => {
      if (storeMode === "remote") {
        const remote = await remoteReadDb();
        if (!remote) throw new Error("Database is empty or unavailable");
        return ensureArrays(remote);
      }
      const raw = await fs.readFile(activeDbPath, "utf8");
      return ensureArrays(JSON.parse(raw) as DbShape);
    })();
  }
  try {
    const fresh = await readInflight;
    readCache = { at: Date.now(), db: fresh };
    memoryCache = { mtimeMs: Date.now(), db: fresh };
    return cloneDb(fresh);
  } finally {
    readInflight = null;
  }
}

let fileWriteChain: Promise<void> = Promise.resolve();

export async function withDbWrite<T>(fn: () => Promise<T>): Promise<T> {
  await ensureDb();

  if (storeMode === "remote") {
    const token = await remoteAcquireLock();
    bustReadCache();
    try {
      return await fn();
    } finally {
      await remoteReleaseLock(token);
    }
  }

  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const previous = fileWriteChain;
  fileWriteChain = previous.catch(() => {}).then(() => gate);
  await previous.catch(() => {});
  bustReadCache();
  try {
    return await fn();
  } finally {
    release();
  }
}

export async function writeDb(db: DbShape) {
  await ensureDb();
  const next = ensureArrays(db);
  memoryCache = { mtimeMs: Date.now(), db: next };

  if (storeMode === "remote") {
    const ok = await remoteWriteDb(next);
    if (!ok) {
      bustReadCache();
      throw new Error("Could not save changes. Please try again.");
    }
    readCache = { at: Date.now(), db: cloneDb(next) };
    return;
  }

  if (storeMode === "memory") {
    throw new Error("Database storage is unavailable");
  }

  await writeJsonFile(activeDbPath, next);
  memoryCache = { mtimeMs: Date.now(), db: next };
  readCache = { at: Date.now(), db: cloneDb(next) };
}

export async function resetDb() {
  const seeded = cloneSeed();
  bustReadCache();
  memoryCache = { mtimeMs: Date.now(), db: seeded };
  const store = await resolveStore();
  if (store.mode === "remote") {
    await remoteWriteDb(seeded);
    remoteBootstrapped = true;
    return seeded;
  }
  if (store.mode === "file") {
    try {
      await writeJsonFile(store.filePath, seeded);
    } catch {
      storeMode = "memory";
    }
  }
  return seeded;
}

export async function saveDataUrlImage(
  dataUrl: string,
  folder: "profiles" | "attendance" | "medications" | "documents" | "reports" | "branding",
  prefix: string,
) {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+|application\/pdf);base64,(.+)$/.exec(dataUrl);
  if (!match) throw new Error("Invalid file data");
  const ext = match[1].includes("png") ? "png" : match[1].includes("pdf") ? "pdf" : "jpg";
  const fileName = `${prefix}-${Date.now()}.${ext}`;

  const publicDir = path.join(process.cwd(), "public", "uploads", folder);
  try {
    await fs.mkdir(publicDir, { recursive: true });
    await fs.writeFile(path.join(publicDir, fileName), Buffer.from(match[2], "base64"));
    return `/uploads/${folder}/${fileName}`;
  } catch {
    // Vercel: persist under /tmp (not publicly served; still keeps API from crashing)
    const tmpDir = path.join(os.tmpdir(), "rc-uploads", folder);
    await fs.mkdir(tmpDir, { recursive: true });
    await fs.writeFile(path.join(tmpDir, fileName), Buffer.from(match[2], "base64"));
    return `/uploads/${folder}/${fileName}`;
  }
}
