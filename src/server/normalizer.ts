/**
 * Deterministic normalisation, fuzzy string similarity, Indian postal validation,
 * and PII masking utilities. Raw values are never destroyed—normalised values
 * are always stored alongside originals for auditability.
 */

export function normaliseWhitespace(value: string | undefined | null): string {
  if (!value) return '';
  return value.trim().replace(/\s+/g, ' ');
}

export function normaliseName(value: string | undefined | null): string {
  if (!value) return '';
  return value
    .trim()
    .toLowerCase()
    .replace(/\b(mr|mrs|ms|shri|smt|dr)\.?\s+/g, '')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normaliseDate(value: string | undefined | null): string {
  const cleaned = normaliseWhitespace(value);
  if (!cleaned) return '';

  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return cleaned;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = cleaned.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  }

  // YYYY/MM/DD
  const ymdSlash = cleaned.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
  if (ymdSlash) {
    return `${ymdSlash[1]}-${ymdSlash[2]}-${ymdSlash[3]}`;
  }

  return cleaned;
}

export function normaliseAddressToken(value: string | undefined | null): string {
  if (!value) return '';
  return value
    .trim()
    .replace(/\brd\.?\b/gi, 'Road')
    .replace(/\bst\.?\b/gi, 'Street')
    .replace(/\bave\.?\b/gi, 'Avenue')
    .replace(/\bm\.?\s*g\.?\b/gi, 'MG')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Masks any full or partial Aadhaar-like 12-digit string so raw Aadhaar numbers
 * never persist in storage, API responses, or logs.
 */
export function maskAadhaar(raw: string | undefined | null): string {
  const cleaned = normaliseWhitespace(raw);
  if (!cleaned) return '';
  if (/^X{4}-X{4}-\d{4}$/i.test(cleaned)) {
    return cleaned.toUpperCase();
  }
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length >= 4) {
    return `XXXX-XXXX-${digits.slice(-4)}`;
  }
  return 'XXXX-XXXX-XXXX';
}

/**
 * Masks PAN identifiers into ABCDE****F / synthetic masked format so raw PANs
 * never leak into logs or unprivileged displays.
 */
export function maskPan(raw: string | undefined | null): string {
  const cleaned = normaliseWhitespace(raw).toUpperCase();
  if (!cleaned) return '';
  if (/^[A-Z]{5}X{4}[A-Z]$/.test(cleaned)) {
    return cleaned;
  }
  if (/^[A-Z]{5}\d{4}[A-Z]$/.test(cleaned)) {
    return `${cleaned.slice(0, 5)}XXXX${cleaned.slice(-1)}`;
  }
  if (cleaned.length >= 6) {
    return `${cleaned.slice(0, 5)}XXXX${cleaned.slice(-1)}`;
  }
  return cleaned;
}

/**
 * Standard Levenshtein edit distance for deterministic name similarity.
 */
function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);

  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

export interface NameSimilarityResult {
  score: number;
  rawRatio: number;
  tokenSortRatio: number;
  variantKind: 'exact' | 'formatting_or_initial' | 'surname_or_token_mismatch' | 'missing';
}

/**
 * Computes explainable name similarity using both raw normalized Levenshtein
 * and token-sorted Levenshtein, plus initial-expansion detection so legitimate
 * Indian naming variants (e.g. "R. Das" vs "Rahul Das") are transparently noted
 * for human review rather than blindly rejected.
 */
export function compareNames(left: string, right: string): NameSimilarityResult {
  const a = normaliseName(left);
  const b = normaliseName(right);
  if (!a || !b) {
    return { score: 0, rawRatio: 0, tokenSortRatio: 0, variantKind: 'missing' };
  }
  if (a === b) {
    return { score: 1, rawRatio: 1, tokenSortRatio: 1, variantKind: 'exact' };
  }

  const maxLen = Math.max(a.length, b.length);
  const rawRatio = Number((1 - levenshteinDistance(a, b) / maxLen).toFixed(3));

  const tokensA = a.split(' ').sort();
  const tokensB = b.split(' ').sort();
  const sortedA = tokensA.join(' ');
  const sortedB = tokensB.join(' ');
  const maxSorted = Math.max(sortedA.length, sortedB.length);
  const tokenSortRatio = Number(
    (1 - levenshteinDistance(sortedA, sortedB) / maxSorted).toFixed(3),
  );

  // Detect pure initial / reordered token match (e.g. "Das Rahul" or "R Das" vs "Rahul Das")
  const rawTokensA = a.split(' ');
  const rawTokensB = b.split(' ');
  const sameLength = rawTokensA.length === rawTokensB.length;
  const initialMatch =
    sameLength &&
    rawTokensA.every((tok, idx) => {
      const other = rawTokensB[idx];
      if (tok === other) return true;
      if (tok.length === 1 && other.startsWith(tok)) return true;
      if (other.length === 1 && tok.startsWith(other)) return true;
      return false;
    });

  if (tokenSortRatio === 1 || initialMatch) {
    return {
      score: Math.max(rawRatio, tokenSortRatio, 0.92),
      rawRatio,
      tokenSortRatio,
      variantKind: 'formatting_or_initial',
    };
  }

  return {
    score: Math.max(rawRatio, tokenSortRatio),
    rawRatio,
    tokenSortRatio,
    variantKind: 'surname_or_token_mismatch',
  };
}

interface PostalRule {
  city: string;
  state: string;
  validPrefixes: string[];
}

const INDIAN_POSTAL_DIRECTORY: PostalRule[] = [
  { city: 'mumbai', state: 'maharashtra', validPrefixes: ['400', '401'] },
  { city: 'pune', state: 'maharashtra', validPrefixes: ['411', '412'] },
  { city: 'delhi', state: 'delhi', validPrefixes: ['110'] },
  { city: 'new delhi', state: 'delhi', validPrefixes: ['110'] },
  { city: 'kolkata', state: 'west bengal', validPrefixes: ['700'] },
  { city: 'bengaluru', state: 'karnataka', validPrefixes: ['560'] },
  { city: 'bangalore', state: 'karnataka', validPrefixes: ['560'] },
  { city: 'chennai', state: 'tamil nadu', validPrefixes: ['600'] },
  { city: 'hyderabad', state: 'telangana', validPrefixes: ['500'] },
  { city: 'ahmedabad', state: 'gujarat', validPrefixes: ['380'] },
  { city: 'jaipur', state: 'rajasthan', validPrefixes: ['302'] },
];

export interface AddressValidationCheck {
  valid: boolean;
  pinFormatValid: boolean;
  cityStateConsistent: boolean;
  pinPrefixConsistent: boolean;
  expectedPrefixes: string[];
  reason: string;
}

export function validateIndianAddress(
  city: string,
  state: string,
  pin: string,
  strictPinCity: boolean,
): AddressValidationCheck {
  const cleanPin = normaliseWhitespace(pin);
  const cleanCity = normaliseWhitespace(city).toLowerCase();
  const cleanState = normaliseWhitespace(state).toLowerCase();

  // Indian PINs are 6 digits, first digit 1-8 (9 is Army Postal Service, 999999 invalid placeholder)
  const pinFormatValid = /^[1-8]\d{5}$/.test(cleanPin);
  if (!pinFormatValid) {
    return {
      valid: false,
      pinFormatValid: false,
      cityStateConsistent: true,
      pinPrefixConsistent: false,
      expectedPrefixes: [],
      reason: `PIN "${cleanPin || 'empty'}" fails Indian 6-digit postal range validation (must start with 1–8).`,
    };
  }

  const rule = INDIAN_POSTAL_DIRECTORY.find((r) => r.city === cleanCity);
  if (!rule) {
    return {
      valid: true,
      pinFormatValid: true,
      cityStateConsistent: true,
      pinPrefixConsistent: true,
      expectedPrefixes: [],
      reason: 'Valid 6-digit PIN format; city outside metro lookup table.',
    };
  }

  const cityStateConsistent = cleanState === rule.state;
  const pinPrefixConsistent = rule.validPrefixes.some((p) => cleanPin.startsWith(p));

  if (strictPinCity && (!cityStateConsistent || !pinPrefixConsistent)) {
    return {
      valid: false,
      pinFormatValid: true,
      cityStateConsistent,
      pinPrefixConsistent,
      expectedPrefixes: rule.validPrefixes,
      reason: !pinPrefixConsistent
        ? `PIN ${cleanPin} does not match expected prefix (${rule.validPrefixes.join('/')}) for ${city}, ${state}.`
        : `State "${state}" does not match expected state "${rule.state}" for ${city}.`,
    };
  }

  return {
    valid: true,
    pinFormatValid: true,
    cityStateConsistent,
    pinPrefixConsistent,
    expectedPrefixes: rule.validPrefixes,
    reason: `PIN ${cleanPin} matches ${city}, ${state} postal zone.`,
  };
}
