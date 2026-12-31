const RATE_LIMIT_WINDOW_SECONDS = 60 * 60;
const RATE_LIMIT_MAX_REQUESTS = 10;
const RATE_LIMIT_RETENTION_SECONDS = 24 * 60 * 60;
const MAX_QUESTION_LENGTH = 2000;
const SUB_BORDER_THRESHOLD_DEGREES = 0.1;
const AYANAMSA_MODES = new Set(["KP-New", "legacy-KP"]);

/**
 * @typedef {{ horaryNumber: number, question: string, askedAtUtc: string, timezone: string, lat: number, lng: number, ayanamsaMode: string }} EphemerisInput
 * @typedef {{ chart: object, cusps: Array<object>, significators: { level1: Array<string>, level2: Array<string>, level3: Array<string>, level4: Array<string> }, rulingPlanets: object, nearestSubBorderDistanceDegrees: number | null }} EphemerisResult
 * @typedef {{ calculate: (input: EphemerisInput) => Promise<EphemerisResult> }} EphemerisProvider
 */

/** @type {EphemerisProvider} */
const mockEphemerisProvider = {
  async calculate(input) {
    return {
      chart: {
        provider: "mock-kp-v1",
        status: "stubbed",
        horaryNumber: input.horaryNumber,
        ascendant: { longitudeDegrees: null, sign: null },
        planets: [],
        note: "Placeholder only; no astronomical calculations were performed."
      },
      cusps: Array.from({ length: 12 }, (_, index) => ({
        cusp: index + 1,
        longitudeDegrees: null,
        sign: null,
        starLord: null,
        subLord: null
      })),
      significators: { level1: [], level2: [], level3: [], level4: [] },
      rulingPlanets: {
        weekdayLord: null,
        ascendantLord: null,
        moonSignLord: null,
        moonStarLord: null,
        moonSubLord: null
      },
      nearestSubBorderDistanceDegrees: null
    };
  }
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

function validateInput(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return "Request body must be a JSON object.";
  }
  if (typeof value.question !== "string" || value.question.trim().length === 0) {
    return "Enter a non-empty question.";
  }
  if (value.question.trim().length > MAX_QUESTION_LENGTH) {
    return `Question must be ${MAX_QUESTION_LENGTH} characters or fewer.`;
  }
  if (!Number.isInteger(value.horary_number) || value.horary_number < 1 || value.horary_number > 249) {
    return "Horary number must be a whole number from 1 through 249.";
  }
  if (typeof value.lat !== "number" || !Number.isFinite(value.lat) || value.lat < -90 || value.lat > 90) {
    return "Latitude must be a number from -90 through 90.";
  }
  if (typeof value.lng !== "number" || !Number.isFinite(value.lng) || value.lng < -180 || value.lng > 180) {
    return "Longitude must be a number from -180 through 180.";
  }
  if (typeof value.timezone !== "string" || value.timezone.length > 100) {
    return "Provide a valid IANA timezone.";
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value.timezone }).format();
  } catch {
    return "Provide a valid IANA timezone.";
  }
  if (!AYANAMSA_MODES.has(value.ayanamsa_mode)) {
    return "Ayanamsa mode must be KP-New or legacy-KP.";
  }
  return null;
}

async function getVisitorKey(ip, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`kp-prashna-visitor-v1:${ip}`)
  );
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function consumeRateLimit(db, visitorKey, nowSeconds) {
  const windowStart = Math.floor(nowSeconds / RATE_LIMIT_WINDOW_SECONDS) * RATE_LIMIT_WINDOW_SECONDS;
  await db.prepare("DELETE FROM request_rate_limits WHERE window_start < ?")
    .bind(nowSeconds - RATE_LIMIT_RETENTION_SECONDS)
    .run();

  const row = await db.prepare(`
    INSERT INTO request_rate_limits (visitor_key, window_start, request_count)
    VALUES (?, ?, 1)
    ON CONFLICT(visitor_key) DO UPDATE SET
      window_start = excluded.window_start,
      request_count = CASE
        WHEN request_rate_limits.window_start = excluded.window_start
        THEN request_rate_limits.request_count + 1
        ELSE 1
      END
    RETURNING request_count
  `).bind(visitorKey, windowStart).first();

  if (!row || !Number.isInteger(row.request_count)) {
    throw new Error("D1 did not return the updated rate-limit count.");
  }
  return row.request_count;
}

function getSubBorderProximity(distanceDegrees) {
  const unavailable = typeof distanceDegrees !== "number" || !Number.isFinite(distanceDegrees);
  const nearBoundary = !unavailable && distanceDegrees <= SUB_BORDER_THRESHOLD_DEGREES;
  return {
    status: unavailable ? "unavailable" : nearBoundary ? "near-boundary" : "clear",
    distanceDegrees: unavailable ? null : distanceDegrees,
    thresholdDegrees: SUB_BORDER_THRESHOLD_DEGREES,
    warning: unavailable || nearBoundary,
    message: unavailable
      ? "Sub-border proximity could not be calculated by the mock provider."
      : nearBoundary
        ? "The result is close to a sub-border; interpret it cautiously."
        : "No sub-border proximity warning at the configured threshold."
  };
}

async function handleApiRequest(request, env, ephemerisProvider) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/horary") {
    return jsonResponse({ error: "Not found." }, 404);
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return jsonResponse({ error: "Content-Type must be application/json." }, 415);
  }
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 16_384) {
    return jsonResponse({ error: "Request body is too large." }, 413);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Request body must contain valid JSON." }, 400);
  }
  const validationError = validateInput(body);
  if (validationError) return jsonResponse({ error: validationError }, 400);

  if (!env.DB || typeof env.RATE_LIMIT_SECRET !== "string" || env.RATE_LIMIT_SECRET.length < 32) {
    return jsonResponse({ error: "The D1 database or rate-limit secret is not configured." }, 503);
  }
  const clientIp = request.headers.get("CF-Connecting-IP");
  if (!clientIp) {
    return jsonResponse({ error: "Cloudflare client IP metadata is unavailable." }, 503);
  }

  const visitorKey = await getVisitorKey(clientIp, env.RATE_LIMIT_SECRET);
  const nowSeconds = Math.floor(Date.now() / 1000);
  const requestCount = await consumeRateLimit(env.DB, visitorKey, nowSeconds);
  if (requestCount > RATE_LIMIT_MAX_REQUESTS) {
    return jsonResponse({ error: "Rate limit reached. Try again after the current hourly window." }, 429);
  }

  const askedAtUtc = new Date(nowSeconds * 1000).toISOString();
  const normalizedInput = {
    horaryNumber: body.horary_number,
    question: body.question.trim(),
    askedAtUtc,
    timezone: body.timezone,
    lat: body.lat,
    lng: body.lng,
    ayanamsaMode: body.ayanamsa_mode
  };
  const ephemeris = await ephemerisProvider.calculate(normalizedInput);
  const inserted = await env.DB.prepare(`
    INSERT INTO horary_cases
      (question, horary_number, asked_at_utc, timezone, lat, lng, ayanamsa_mode, visitor_key, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(visitor_key, horary_number) DO NOTHING
    RETURNING id
  `).bind(
    normalizedInput.question,
    normalizedInput.horaryNumber,
    normalizedInput.askedAtUtc,
    normalizedInput.timezone,
    normalizedInput.lat,
    normalizedInput.lng,
    normalizedInput.ayanamsaMode,
    visitorKey,
    normalizedInput.askedAtUtc
  ).first();

  if (!inserted) {
    return jsonResponse({ error: "This visitor has already used that horary number. Choose another number for a new question." }, 409);
  }

  return jsonResponse({
    caseId: inserted.id,
    audit: {
      askedAtUtc: normalizedInput.askedAtUtc,
      timezone: normalizedInput.timezone,
      latitude: normalizedInput.lat,
      longitude: normalizedInput.lng,
      ayanamsaMode: normalizedInput.ayanamsaMode,
      provider: ephemeris.chart.provider,
      mock: ephemeris.chart.status === "stubbed"
    },
    chart: ephemeris.chart,
    cusps: ephemeris.cusps,
    significators: ephemeris.significators,
    rulingPlanets: ephemeris.rulingPlanets,
    subBorderProximity: getSubBorderProximity(ephemeris.nearestSubBorderDistanceDegrees),
    disclaimer: "Probabilistic informational guidance only; not a prediction guarantee or professional, medical, legal, financial, or emergency advice."
  });
}

/** Create a Worker whose chart engine can be replaced without changing request handling. @param {EphemerisProvider} ephemerisProvider */
export function createWorker(ephemerisProvider = mockEphemerisProvider) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (url.pathname.startsWith("/api/")) {
        return handleApiRequest(request, env, ephemerisProvider);
      }
      return env.ASSETS.fetch(request);
    }
  };
}

export default createWorker();
