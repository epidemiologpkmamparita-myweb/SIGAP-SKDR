/**
 * Utility helper to format and normalize Puskesmas naming across all SKDR features.
 * Ensures that the word "Puskesmas" is always properly included and synchronized,
 * whether the user inputs "UPT Puskesmas Amparita", "Puskesmas Amparita", or just "Amparita".
 */

export function getPuskesmasDisplayName(unit?: string | null): string {
  if (!unit || !unit.trim()) {
    return 'Puskesmas Terpadu';
  }

  const trimmed = unit.trim();

  // Strip administrative bureaucratic prefixes like UPT, UPTD, BLUD UPT, BLUD
  const strippedAdmin = trimmed
    .replace(/^(UPTD?|BLUD\s+UPTD?|BLUD)\s+/i, '')
    .trim();

  // Preserve health department, hospital, laboratory, clinic, and ministry names without prepending "Puskesmas"
  if (
    /^(Dinas\s+Kesehatan|Dinkes|Kementerian|Kemenkes|Rumah\s+Sakit|RSUD|RSU|RSIA|RS\b|Laboratorium|Labkesda|Labda|Klinik|Balai)\b/i.test(
      strippedAdmin
    )
  ) {
    return strippedAdmin;
  }

  // If already starts with "Puskesmas" (case-insensitive), normalize to proper case
  if (/^Puskesmas\b/i.test(strippedAdmin)) {
    return strippedAdmin.replace(/^Puskesmas\b/i, 'Puskesmas');
  }

  // If the user typed only the place name (e.g., "Amparita", "Lawawoi"), prepend "Puskesmas "
  return `Puskesmas ${strippedAdmin}`;
}

export function getFormalUnitName(unit?: string | null): string {
  if (!unit || !unit.trim()) {
    return 'Unit Kesehatan';
  }

  const trimmed = unit.trim();

  // If it already has an official prefix, health department, hospital, lab, or starts with Puskesmas, preserve it
  if (
    /^(UPTD?|BLUD|Puskesmas|Dinas\s+Kesehatan|Dinkes|Kementerian|Kemenkes|Rumah\s+Sakit|RSUD|RSU|RSIA|RS\b|Laboratorium|Labkesda|Labda|Klinik|Balai)\b/i.test(
      trimmed
    )
  ) {
    return trimmed;
  }

  // Otherwise, ensure "Puskesmas" is present
  return `Puskesmas ${trimmed}`;
}

export function getShortUnitBrandName(unit?: string | null): string {
  if (!unit || !unit.trim()) {
    return 'Puskesmas Terpadu';
  }
  const trimmed = unit.trim();
  if (/^(Dinas\s+Kesehatan|Dinkes)\b/i.test(trimmed)) {
    return 'Dinas Kesehatan';
  }
  return getPuskesmasDisplayName(trimmed);
}
export function stripKecamatanPrefix(kecamatan?: string | null): string {
  if (!kecamatan) return '';
  return kecamatan
    .trim()
    .replace(/^(kecamatan|kec\.?)\s+/i, '')
    .trim();
}

export function formatKecamatanLabel(kecamatan?: string | null): string {
  const clean = stripKecamatanPrefix(kecamatan);
  return clean ? `Kec. ${clean}` : '';
}
