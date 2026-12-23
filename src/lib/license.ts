// The licence gate. Every text Sefaria returns carries the licence of its
// edition; this decides whether the words may be shown here or only linked.
//
//   Public Domain, CC0            -> show
//   CC-BY, CC-BY-SA               -> show with attribution
//   CC-BY-NC (and -SA / -ND)      -> show with attribution in a free build only
//   unknown, copyright, missing   -> link only
//
// A paid build must set VITE_COMMERCIAL=true, which turns every
// non-commercial edition into a link.

export type LicenseClass = 'open' | 'attribution' | 'noncommercial' | 'link-only';

export function classifyLicense(license: string | null | undefined): LicenseClass {
  const l = (license ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (!l) return 'link-only';
  if (l === 'public-domain' || l === 'cc0' || l === 'pd') return 'open';
  if (/^cc-by-nc/.test(l)) return 'noncommercial';
  if (l === 'cc-by' || l === 'cc-by-sa') return 'attribution';
  return 'link-only';
}

export interface DisplayOptions { commercial: boolean }

export function mayDisplay(license: string | null | undefined, opts: DisplayOptions): boolean {
  const c = classifyLicense(license);
  if (c === 'link-only') return false;
  if (c === 'noncommercial') return !opts.commercial;
  return true;
}

export function needsAttribution(license: string | null | undefined): boolean {
  const c = classifyLicense(license);
  return c === 'attribution' || c === 'noncommercial';
}

/** Human wording for a licence string. */
export function licenseLabel(license: string | null | undefined): string {
  const c = classifyLicense(license);
  if (c === 'link-only') return 'licence not stated';
  return (license ?? '').replace(/-/g, ' ').replace(/^CC /, 'CC ').trim();
}
