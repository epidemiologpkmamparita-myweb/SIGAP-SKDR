export type UserRole = 'super_admin' | 'admin' | 'surveilans' | 'kapus';

export interface User {
  id: string;
  dbId?: number;
  puskesmasId?: string | null;
  puskesmasCode?: string | null;
  name: string;
  nip?: string;
  role: UserRole;
  roleTitle: string;
  avatar?: string;
  email: string;
  gender?: 'Laki-laki' | 'Perempuan';
  phone?: string;
  unit?: string;
  kecamatan?: string;
  kabupaten?: string;
  provinsi?: string;
}

export type Gender = 'Laki-laki' | 'Perempuan' | 'L' | 'P';

export type AgeGroup =
  | '0–7 Hari'
  | '8–28 Hari'
  | '<1 Tahun'
  | '1–4 Tahun'
  | '5–9 Tahun'
  | '10–14 Tahun'
  | '15–19 Tahun'
  | '20–44 Tahun'
  | '45–54 Tahun'
  | '55–59 Tahun'
  | '60–70 Tahun'
  | '>70 Tahun';

export interface DiseaseInfo {
  code: string; // e.g. "A", "B", "C", "AA", "AC", etc.
  name: string; // e.g. "Diare Akut", "Suspek Dengue", etc.
  icd10?: string;
  icd10Detail?: string; // Detailed breakdown of ICD-10 codes and descriptions
  notes?: string; // Special epidemiological rules like age restriction or animal contact
  description: string;
  unit: string;
  alertThresholdRule: string; // e.g. "Peningkatan >= 2x lipat dibanding minggu sebelumnya" or ">= 1 kasus (Zero Tolerance)"
  isZeroTolerance?: boolean; // AFP, Difteri, Kolera, Antraks, Campak are zero tolerance
  isCustom?: boolean; // Indikator penyakit ditambahkan/dikustomisasi oleh petugas
  updatedAt?: string; // Tanggal pembaruan nama atau ICD-10
}

export type CaseCategory = 'Kasus Baru' | 'Kasus Alert';

export interface SkdrCase {
  id: string;
  serialNumber?: number; // 1. Nomor (Urutan)
  date: string; // 2. Tanggal (YYYY-MM-DD)
  epiWeek: number; // 13. Minggu Ke (1 - 53)
  month?: number; // 14. Bulan Ke (1 - 12)
  quarter?: number; // 15. Triwulan Ke (1 - 4)
  year: number; // 16. Tahun (e.g. 2026)
  caseCategory?: CaseCategory; // 12. Jenis Kasus ('Kasus Baru' | 'Kasus Alert')
  patientName: string; // 3. Nama Lengkap
  nik?: string;
  gender: Gender; // 4. Jenis Kelamin (L/P)
  ageYears: number; // 5. Umur (Tahun)
  ageMonths?: number; // 6. Umur (Bulan)
  ageDays?: number;
  ageGroup: AgeGroup; // 7. Golongan Umur
  village: string; // 8. Alamat Domisili (Kelola Wilayah Kerja)
  diseaseCode: string; // Kode indikator SKDR
  diseaseName: string; // 10. Jenis/Nama Penyakit
  dataSource: string; // 11. Sumber Data
  phone?: string; // No Telp
  address?: string; // Alamat
  rt?: string; // RT
  rw?: string; // RW
  mainComplaint?: string; // Keluhan Utama
  additionalComplaint?: string; // Keluhan Tambahan
  durationOfIllness?: string; // Lama Sakit
  icd10Code?: string; // 9. ICD 10
  symptomsNote?: string;
  status: 'Terkonfirmasi' | 'Suspek' | 'Probabel';
  verified: boolean;
  peConducted?: boolean; // Penyelidikan Epidemiologi
  reportedBy: string;
  createdAt: string;
  sourceUnitId?: string;
  sourceUnitName?: string;
}

export interface VillageInfo {
  id: string;
  name: string;
  type: 'Kelurahan' | 'Desa' | 'Luar Wilayah';
  population: number;
  coordinates: [number, number]; // lat, lng for Amparita area
  kemendagriCode?: string;
  bpsCode?: string;
  areaKm2?: number;
  areaPercentage?: number;
  isCustom?: boolean;
  updatedAt?: string;
  headOfVillage?: string;
  phone?: string;
  googleMapsUrl?: string;
  officeName?: string;
  sourceUnitId?: string;
  sourceUnitName?: string;
}

export interface UploadLogPeriod {
  week: number;
  year: number;
}

export interface UploadLog {
  id: string;
  timestamp: string;
  fileName: string;
  recordsCount: number;
  validCount: number;
  errorCount: number;
  uploadedBy: string;
  status: 'Success' | 'Partial' | 'Failed';
  importedCaseIds?: string[];
  dataPeriods?: UploadLogPeriod[];
  sourceUnitId?: string;
  sourceUnitName?: string;
}

export interface WeeklyAlert {
  diseaseCode: string;
  diseaseName: string;
  village: string;
  currentCount: number;
  previousCount: number;
  thresholdNAB: number; // Nilai Ambang Batas (Mean + 2SD)
  status: 'ALERT_KLB' | 'WASPADA' | 'NORMAL';
  alertReason: string;
  epiWeek?: number;
  year?: number;
  source?: 'upload_alert' | 'zero_tolerance' | 'nab_threshold' | 'surge';
  alertCasesCount?: number;
  caseIds?: string[];
  pendingPeCount?: number;
}

export interface EpiWeekRange {
  startWeek: number;
  endWeek: number;
  year: number;
}

export interface AiChartNarratives {
  trendCurveAnalysis: string;
  diseasePieAnalysis: string;
  villageBarAnalysis: string;
  demographicBarAnalysis: string;
}

export interface AiOutbreakAnalysisResult {
  startWeek?: number;
  endWeek?: number;
  periodLabel?: string;
  summary: string;
  riskLevel: 'TINGGI' | 'SEDANG' | 'RENDAH';
  activeAlerts: {
    disease: string;
    village: string;
    description: string;
    severity: 'danger' | 'warning' | 'info';
  }[];
  clusterFindings: string;
  demographicRisk: string;
  chartNarratives?: AiChartNarratives;
  recommendations: {
    target: 'Petugas Surveilans' | 'Kepala Puskesmas' | 'Kecamatan / Desa' | 'Masyarakat';
    action: string;
    urgency: 'Segera (<24 Jam)' | '1-2 Hari' | 'Rutin';
  }[];
  forecastNote: string;
  generatedAt: string;
}

export type EbsSourceType =
  | 'Masyarakat / Tokoh Warga'
  | 'Kader Kesehatan / Posyandu'
  | 'Media Sosial / Berita Online'
  | 'Fasyankes Ad-Hoc / Bidan Desa'
  | 'Hotline / WhatsApp Surveilans'
  | 'Tim Gerak Cepat (TGC)'
  | 'Sekolah / Lintas Sektor';

export type EbsUrgencyLevel =
  | 'Kritis (<24 Jam)'
  | 'Tinggi (1x24 Jam)'
  | 'Sedang (2x24 Jam)'
  | 'Rendah (Rutin)';

export type EbsVerificationStatus =
  | 'Rumor Baru'
  | 'Dalam Verifikasi'
  | 'Terverifikasi (Sinyal KLB)'
  | 'Investigasi PE Lapangan'
  | 'Bukan KLB / Ditolak'
  | 'Selesai / Terkendali';

export type BulletinPeriodType = 'mingguan' | 'bulanan' | 'tribulanan' | 'semester' | 'tahunan';

export interface EbsReport {
  id: string;
  eventDate: string; // YYYY-MM-DD
  reportDate: string; // YYYY-MM-DD
  epiWeek: number;
  year: number;
  title: string;
  sourceType: EbsSourceType;
  sourceDetail: string;
  reporterName?: string;
  reporterContact?: string;
  village: string;
  locationDetail: string;
  suspectedDiseaseOrSyndrome: string;
  unstructuredDescription: string; // narasi bebas kejadian
  affectedCount: number;
  hospitalizedCount: number;
  deathCount: number;
  urgency: EbsUrgencyLevel;
  status: EbsVerificationStatus;
  verificationNotes?: string;
  actionTaken?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  reportedBy: string;
  createdAt: string;
  sourceUnitId?: string;
  sourceUnitName?: string;
}
