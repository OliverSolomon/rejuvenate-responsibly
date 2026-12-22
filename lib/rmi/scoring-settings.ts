/**
 * The knobs an admin can turn on how an assessment is scored.
 *
 * They are kept per company (see StoredSettings.scoring) and fall back to the
 * defaults here, which are the values the RMI East Africa 2027 model starts
 * from. No server imports: the dashboard, the assessment form and the admin
 * settings page all read the same rules.
 */

export type Bands = { advanced: number; developing: number; emerging: number };

export type ScoringSettings = {
  /** Credit given to a "Partial" answer, 0 to 1. */
  partialFactor: number;
  /**
   * How much of the combined score comes from the main question. The rest comes
   * from the follow-up. 0.5 means they count equally, which is what the 2026
   * workbook did.
   */
  baseWeightShare: number;
  /** Readiness band floors as shares of 1. Anything under `emerging` is Baseline. */
  bands: Bands;
  /**
   * Multiplier on the weight of dual-lens questions (impact as well as
   * financial), by ISO country code of the primary reporting country. A higher
   * number makes impact questions count for more where regulators or lenders
   * are looking at them harder.
   */
  multipliers: Record<string, number>;
};

export const DEFAULT_SCORING: ScoringSettings = {
  partialFactor: 0.5,
  baseWeightShare: 0.5,
  bands: { advanced: 0.75, developing: 0.5, emerging: 0.25 },
  multipliers: { KE: 1, UG: 1.25, TZ: 1.25, RW: 1, BI: 1.5, CD: 1.5 },
};

export type BandName = "Advanced" | "Developing" | "Emerging" | "Baseline";

export const BAND_NOTES: Record<BandName, string> = {
  Advanced: "Ready to disclose and to take limited assurance.",
  Developing: "Most foundations are in place, with clear gaps to close.",
  Emerging: "Some practice exists. Ownership, data and evidence are still thin.",
  Baseline: "Starting out. Put governance and a data owner in place first.",
};

export function bandFor(value: number | null | undefined, s: ScoringSettings = DEFAULT_SCORING): BandName | null {
  if (typeof value !== "number" || Number.isNaN(value)) return null;
  if (value >= s.bands.advanced) return "Advanced";
  if (value >= s.bands.developing) return "Developing";
  if (value >= s.bands.emerging) return "Emerging";
  return "Baseline";
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Whatever was stored, read back as a complete and sensible set of settings. */
export function resolveScoring(stored: Partial<ScoringSettings> | undefined | null): ScoringSettings {
  const d = DEFAULT_SCORING;
  const s = stored ?? {};
  const advanced = isNum(s.bands?.advanced) ? clamp(s.bands.advanced, 0, 1) : d.bands.advanced;
  const developing = isNum(s.bands?.developing) ? clamp(s.bands.developing, 0, 1) : d.bands.developing;
  const emerging = isNum(s.bands?.emerging) ? clamp(s.bands.emerging, 0, 1) : d.bands.emerging;
  // Keep the floors in order, whatever was typed.
  const ordered = [advanced, developing, emerging].sort((a, b) => b - a);

  const multipliers = { ...d.multipliers };
  for (const [code, v] of Object.entries(s.multipliers ?? {})) {
    if (code in multipliers && isNum(v)) multipliers[code] = clamp(Math.round(v * 100) / 100, 0, 10);
  }

  return {
    partialFactor: isNum(s.partialFactor) ? clamp(s.partialFactor, 0, 1) : d.partialFactor,
    baseWeightShare: isNum(s.baseWeightShare) ? clamp(s.baseWeightShare, 0, 1) : d.baseWeightShare,
    bands: { advanced: ordered[0], developing: ordered[1], emerging: ordered[2] },
    multipliers,
  };
}

/** Takes a request body and keeps only what scoring may be given. */
export function cleanScoringInput(input: unknown): Partial<ScoringSettings> {
  if (!input || typeof input !== "object") return {};
  const raw = input as Record<string, unknown>;
  const out: Partial<ScoringSettings> = {};
  const num = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v);

  if (isNum(num(raw.partialFactor))) out.partialFactor = clamp(Number(num(raw.partialFactor)), 0, 1);
  if (isNum(num(raw.baseWeightShare))) out.baseWeightShare = clamp(Number(num(raw.baseWeightShare)), 0, 1);

  if (raw.bands && typeof raw.bands === "object") {
    const b = raw.bands as Record<string, unknown>;
    const advanced = Number(num(b.advanced));
    const developing = Number(num(b.developing));
    const emerging = Number(num(b.emerging));
    if ([advanced, developing, emerging].every(Number.isFinite)) {
      out.bands = {
        advanced: clamp(advanced, 0, 1),
        developing: clamp(developing, 0, 1),
        emerging: clamp(emerging, 0, 1),
      };
    }
  }

  if (raw.multipliers && typeof raw.multipliers === "object") {
    const m: Record<string, number> = {};
    for (const [code, v] of Object.entries(raw.multipliers as Record<string, unknown>)) {
      const n = Number(num(v));
      if (code in DEFAULT_SCORING.multipliers && Number.isFinite(n)) m[code] = clamp(n, 0, 10);
    }
    out.multipliers = m;
  }
  return out;
}
