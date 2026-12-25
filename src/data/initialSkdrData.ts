import { AgeGroup, DiseaseInfo, SkdrCase, User, VillageInfo, UploadLog, Gender, EbsReport } from '../types';

function computeLiveWitaEpiPeriod(): { week: number; year: number } {
  const now = new Date();
  let y = now.getFullYear();
  let m = now.getMonth() + 1;
  let d = now.getDate();
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Makassar',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
    if (get('year') > 2000) {
      y = get('year');
      m = get('month');
      d = get('day');
    }
  } catch {
    const wita = new Date(now.getTime() + 8 * 60 * 60 * 1000);
    y = wita.getUTCFullYear();
    m = wita.getUTCMonth() + 1;
    d = wita.getUTCDate();
  }

  const calc = (target: Date): { week: number; year: number } => {
    const dayOfWeek = target.getDay();
    const sunday = new Date(target);
    sunday.setDate(target.getDate() - dayOfWeek);
    const wednesday = new Date(sunday);
    wednesday.setDate(sunday.getDate() + 3);
    const epiYear = wednesday.getFullYear();
    const jan1 = new Date(epiYear, 0, 1);
    const jan1Day = jan1.getDay();
    const week1Sunday =
      jan1Day <= 3 ? new Date(epiYear, 0, 1 - jan1Day) : new Date(epiYear, 0, 1 + (7 - jan1Day));
    const diffDays = Math.round((sunday.getTime() - week1Sunday.getTime()) / (1000 * 60 * 60 * 24));
    const weekNum = Math.floor(diffDays / 7) + 1;
    if (weekNum < 1) return calc(new Date(epiYear - 1, 11, 28));
    return { week: weekNum, year: epiYear };
  };

  return calc(new Date(y, m - 1, d));
}

const LIVE_EPI_PERIOD = computeLiveWitaEpiPeriod();
export const CURRENT_YEAR = LIVE_EPI_PERIOD.year;
export const CURRENT_EPI_WEEK = LIVE_EPI_PERIOD.week;

export const USERS: User[] = [
  {
    id: 'usr-3',
    name: 'Suhairil M. Sadat, S.K.M.',
    nip: '19900412 201705 1 003',
    role: 'admin',
    roleTitle: 'Petugas Surveilans & SKDR',
    email: 'herilepid2014@gmail.com',
    gender: 'Laki-laki',
    phone: '0812-4211-9876',
    unit: 'UPT Puskesmas Amparita',
    kecamatan: 'Tellulimpo E',
    kabupaten: 'Kab. Sidenreng Rappang',
    provinsi: 'Sulawesi Selatan',
  },
];

export const VILLAGES_AMPARITA: VillageInfo[] = [
  {
    id: 'v-1',
    name: 'Kelurahan Amparita',
    officeName: 'Kantor Kelurahan Amparita',
    type: 'Kelurahan',
    population: 6420,
    coordinates: [-3.993156, 119.813866],
    googleMapsUrl: 'https://maps.app.goo.gl/B95zqpYkM3K8GGey7',
    kemendagriCode: '73.14.02.1001',
    bpsCode: '7314020007',
    areaKm2: 6.50,
    areaPercentage: 6.30,
  },
  {
    id: 'v-2',
    name: 'Kelurahan Arateng',
    officeName: 'Kantor Kelurahan Arateng',
    type: 'Kelurahan',
    population: 4310,
    coordinates: [-3.989579, 119.815075],
    googleMapsUrl: 'https://maps.app.goo.gl/9E55hR68y75reWgj9',
    kemendagriCode: '73.14.02.1006',
    bpsCode: '7314020010',
    areaKm2: 8.05,
    areaPercentage: 7.80,
  },
  {
    id: 'v-3',
    name: 'Kelurahan Baula',
    officeName: 'Kantor Kelurahan Baula',
    type: 'Kelurahan',
    population: 3890,
    coordinates: [-3.999623, 119.811400],
    googleMapsUrl: 'https://maps.app.goo.gl/4buAnCiBFZnPkhFH6',
    kemendagriCode: '73.14.02.1005',
    bpsCode: '7314020008',
    areaKm2: 3.38,
    areaPercentage: 3.28,
  },
  {
    id: 'v-4',
    name: 'Kelurahan Toddang Pulu',
    officeName: 'Kantor Kelurahan Toddang Pulu',
    type: 'Kelurahan',
    population: 4120,
    coordinates: [-3.994364, 119.812159],
    googleMapsUrl: 'https://maps.app.goo.gl/GUwmdjd8hak4K69Y7',
    kemendagriCode: '73.14.02.1003',
    bpsCode: '7314020009',
    areaKm2: 6.69,
    areaPercentage: 6.48,
  },
  {
    id: 'v-5',
    name: 'Kelurahan Massepe',
    officeName: 'Kantor Kelurahan Massepe',
    type: 'Kelurahan',
    population: 5780,
    coordinates: [-4.021939, 119.806301],
    googleMapsUrl: 'https://maps.app.goo.gl/EGeXtY75EPNX7cSJA',
    kemendagriCode: '73.14.02.1002',
    bpsCode: '7314020002',
    areaKm2: 13.00,
    areaPercentage: 12.60,
  },
  {
    id: 'v-6',
    name: 'Kelurahan Pajalele',
    officeName: 'Kantor Kelurahan Pajalele',
    type: 'Kelurahan',
    population: 3640,
    coordinates: [-4.014086, 119.807491],
    googleMapsUrl: 'https://maps.app.goo.gl/vfVAFhU3RLZzREH88',
    kemendagriCode: '73.14.02.1004',
    bpsCode: '7314020004',
    areaKm2: 18.02,
    areaPercentage: 17.46,
  },
  {
    id: 'v-7',
    name: 'Desa Teppo',
    officeName: 'Kantor Desa Teppo',
    type: 'Desa',
    population: 2950,
    coordinates: [-4.031487, 119.808494],
    googleMapsUrl: 'https://maps.app.goo.gl/MQHm7Gf8f9YWuLHAA',
    kemendagriCode: '73.14.02.2009',
    bpsCode: '7314020001',
    areaKm2: 39.07,
    areaPercentage: 37.86,
  },
  {
    id: 'v-8',
    name: 'Desa Teteaji',
    officeName: 'Kantor Desa Teteaji',
    type: 'Desa',
    population: 5120,
    coordinates: [-3.999598, 119.828791],
    googleMapsUrl: 'https://maps.app.goo.gl/c9MShYAXkwPiLRao8',
    kemendagriCode: '73.14.02.2007',
    bpsCode: '7314020006',
    areaKm2: 3.54,
    areaPercentage: 3.43,
  },
  {
    id: 'v-9',
    name: 'Desa Polewali',
    officeName: 'Kantor Desa Polewali',
    type: 'Desa',
    population: 3190,
    coordinates: [-3.998260, 119.832465],
    googleMapsUrl: 'https://maps.app.goo.gl/E5UFEpje3be4abdL8',
    kemendagriCode: '73.14.02.2008',
    bpsCode: '7314020005',
    areaKm2: 4.95,
    areaPercentage: 4.80,
  },
  {
    id: 'v-10',
    name: 'Luar Wilayah Kerja',
    officeName: 'Luar Wilayah Kerja',
    type: 'Luar Wilayah',
    population: 0,
    coordinates: [-4.0100, 119.8100],
    kemendagriCode: '-',
    bpsCode: '-',
    areaKm2: 0,
    areaPercentage: 0,
  },
];

// Desa Tambahan / Pemekaran / Wilayah Binaan Terintegrasi Default (Kosong secara default, hanya diisi jika admin menambahkan wilayah baru)
export const DEFAULT_ADDITIONAL_VILLAGES: VillageInfo[] = [];

export const OFFICIAL_GENDERS = ['Laki-laki', 'Perempuan'] as const;

export const OFFICIAL_AGE_GROUPS: AgeGroup[] = [
  '0–7 Hari',
  '8–28 Hari',
  '<1 Tahun',
  '1–4 Tahun',
  '5–9 Tahun',
  '10–14 Tahun',
  '15–19 Tahun',
  '20–44 Tahun',
  '45–54 Tahun',
  '55–59 Tahun',
  '60–70 Tahun',
  '>70 Tahun',
];

export const SKDR_DISEASES: DiseaseInfo[] = [
  {
    code: 'A',
    name: 'Diare Akut',
    icd10: 'A02, A04, A08, A09',
    icd10Detail: 'A02 (Other salmonella infection); A04 (Other bacterial intestinal infections); A08 (Viral and other specified intestinal infections); A09 (Other gastroenteritis and colitis of infectious and unspecified origin)',
    description: 'BAB lembek/cair frekuensi >= 3x dalam 24 jam dengan atau tanpa lendir/muntah',
    unit: 'Kasus',
    alertThresholdRule: 'Jumlah kasus minggu ini >= 2x rata-rata 3 minggu sebelumnya atau melebihi NAB',
    isZeroTolerance: false,
  },
  {
    code: 'B',
    name: 'Malaria Konfirmasi',
    icd10: 'B50, B51, B52, B53, B54',
    icd10Detail: 'B50 (Plasmodium falciparum); B51 (Plasmodium vivax); B52 (Plasmodium malariae); B53 (Other parasitologically confirmed); B54 (Unspecified malaria)',
    description: 'Demam menggigil periodik dengan hasil konfirmasi laboratorium mikroskopis/RDT malaria positif',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan >= 1 kasus konfirmasi indigenous (Zero Tolerance di area eliminasi)',
    isZeroTolerance: true,
  },
  {
    code: 'C',
    name: 'Suspek Dengue',
    icd10: 'A90, A91',
    icd10Detail: 'A90 (Dengue fever [classical dengue]); A91 (Dengue haemorrhagic fever)',
    description: 'Demam tinggi mendadak 2-7 hari tanpa sebab jelas, uji tourniquet (+), petekie, atau trombositopenia / kebocoran plasma',
    unit: 'Kasus',
    alertThresholdRule: 'Jumlah kasus melampaui Nilai Ambang Batas (Mean + 2 SD) atau kenaikan 2x lipat',
    isZeroTolerance: false,
  },
  {
    code: 'D',
    name: 'Pneumonia',
    icd10: 'J12, J13, J14, J15, J16, J17, J18',
    icd10Detail: 'J12 (Viral pneumonia); J13 (Streptococcus pneumoniae); J14 (H. influenzae); J15 (Bacterial pneumoniae); J16 (Other infectious organisms); J17 (In diseases classified elsewhere); J18 (Pneumonia organism unspecified)',
    description: 'Batuk atau kesulitan bernapas disertai napas cepat (fast breathing) atau tarikan dinding dada ke dalam',
    unit: 'Kasus',
    alertThresholdRule: 'Peningkatan kasus melampaui Nilai Ambang Batas (NAB)',
    isZeroTolerance: false,
  },
  {
    code: 'E',
    name: 'Diare Berdarah',
    icd10: 'A03, A06',
    icd10Detail: 'A03 (Shigellosis); A06 (Amebiasis)',
    description: 'Diare dengan darah kasat mata dalam tinja, sering disertai tenesmus, kram perut, dan demam',
    unit: 'Kasus',
    alertThresholdRule: 'Peningkatan kasus >= 2x lipat dibanding minggu sebelumnya',
    isZeroTolerance: false,
  },
  {
    code: 'F',
    name: 'Suspek Demam Tifoid',
    icd10: 'A01',
    icd10Detail: 'A01 (Typhoid and paratyphoid fevers - A01.0, A01.1, A01.2, A01.3, A01.4)',
    description: 'Demam bertahap (remiten) naik turun >= 3-7 hari disertai gangguan saluran cerna, lidah tifoid kotor, hepatomegali',
    unit: 'Kasus',
    alertThresholdRule: 'Kenaikan tren kasus 2x lipat dalam kurun 3 minggu beruntun',
    isZeroTolerance: false,
  },
  {
    code: 'G',
    name: 'Sindrom Jaundis Akut',
    icd10: 'R17, A95, B15, B17',
    icd10Detail: 'R17 (Unspecified Jaundice); A95 (Yellow fever); B15 (Acute hepatitis A); B17 (Other acute viral hepatitis)',
    description: 'Mata/kulit kuning mendadak (ikterus akut) disertai urine gelap pekat dan demam',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan klaster kasus jaundis akut (Zero Tolerance untuk Yellow fever)',
    isZeroTolerance: false,
  },
  {
    code: 'H',
    name: 'Suspek Chikungunya',
    icd10: 'A92.0',
    icd10Detail: 'A92.0 (Chikungunya virus disease)',
    description: 'Demam mendadak disertai nyeri sendi hebat (artralgia) mendadak dan ruam makulopapular di area pemukiman',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan klaster kasus demam dan nyeri sendi lumpuh sementara di 1 rukun tetangga',
    isZeroTolerance: false,
  },
  {
    code: 'J',
    name: 'Suspek Flu Burung pada Manusia',
    icd10: 'J09',
    icd10Detail: 'J09 (Influenza due to certain identified influenza viruses)',
    notes: 'Tanyakan riwayat kontak dengan unggas sakit/mati mendadak atau produk unggas dalam waktu 7 hari terakhir',
    description: 'Demam >= 38 C + ISPA berat / sesak napas + riwayat kontak unggas sakit/mati dalam 7 hari terakhir',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan >= 1 kasus (Zero Tolerance Kedaruratan Kesehatan Masyarakat)',
    isZeroTolerance: true,
  },
  {
    code: 'K',
    name: 'Suspek Campak',
    icd10: 'B05, B06, dll.',
    icd10Detail: 'B05 (Measles); B06 (Rubella); A02.9; A27; A32; A38; A39; A51.3; A51.4; A69.2; A75.2; A77; A90; B00; B08.2; B16; B20; B27.9; B34.0; B34.3; B38; J15.7; M30.3; R50.2',
    description: 'Demam disertai ruam makulopapular kemerahan dan salah satu gejala batuk, pilek, atau mata merah (konjungtivitis)',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan >= 1 kasus (Zero Tolerance PD3I - Wajib Pengambilan Sampel Serum Darah & Urin)',
    isZeroTolerance: true,
  },
  {
    code: 'L',
    name: 'Kasus Observasi Difteri',
    icd10: 'A36',
    icd10Detail: 'A36 (Diphtheria - faring, laring, nasofaring, kutan)',
    description: 'Demam tidak tinggi + nyeri menelan + pseudomembran putih keabuan sulit lepas berdarah di faring/tonsil/laring + leher bengkak (bullneck)',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan >= 1 kasus (Zero Tolerance KLB - Isolasi & Tata Laksana ADS Segera)',
    isZeroTolerance: true,
  },
  {
    code: 'M',
    name: 'Suspek Pertussis',
    icd10: 'A37',
    icd10Detail: 'A37 (Whooping cough - Bordetella pertussis)',
    description: 'Batuk berulang terus-menerus paroksismal minimal 2 minggu diikuti tarikan napas berbunyi melengking (whoop) dan muntah pasca batuk',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan >= 1 kasus (Zero Tolerance KLB PD3I)',
    isZeroTolerance: true,
  },
  {
    code: 'N',
    name: 'AFP# (Acute flaccid paralysis / Lumpuh Layu Mendadak)',
    icd10: 'A80, G54, G56, G57, G61.0, G62, G70, G81-G83',
    icd10Detail: 'A80 (Acute poliomyelitis); G54; G56; G57; G61.0 (Guillain-Barre); G61.8; G62; G63.0; G70.0; G70.1; G71.0; G72.3; G73.4-G73.7; G81.0; G82.0; G82.3; G83.0-G83.2',
    notes: 'Untuk AFP, kasus yang harus dilaporkan hanya pada anak umur dibawah 15 tahun. Wajib 2 spesimen tinja dalam interval 24 jam dalam 14 hari pertama kelumpuhan.',
    description: 'Kelumpuhan/kelemahan otot mendadak yang sifatnya flaksid (layuh) pada anak usia < 15 tahun bukan akibat trauma/ruda paksa',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan >= 1 kasus (Zero Tolerance Target Surveilans Eradikasi Polio WHO)',
    isZeroTolerance: true,
  },
  {
    code: 'P',
    name: 'Kasus GHPR (Gigitan Hewan Penular Rabies)',
    icd10: 'A82, W54, W55, Z20.3',
    icd10Detail: 'A82 (Rabies); W54 (Bitten or struck by dog); W55 (Bitten or struck by other mammals); Z20.3 (Contact with and suspected exposure to rabies)',
    description: 'Setiap luka gigitan/cakaran oleh anjing, kucing, kera, atau hewan penular rabies lainnya',
    unit: 'Kasus',
    alertThresholdRule: 'Peningkatan kasus gigitan atau ditemukan kasus suspek rabies pada hewan/manusia',
    isZeroTolerance: false,
  },
  {
    code: 'Q',
    name: 'Suspek Antraks',
    icd10: 'A22',
    icd10Detail: 'A22 (Antrax - A22.0 kutan eschar hitam, A22.1 inhalasi, A22.2 gastrointestinal)',
    description: 'Luka keropeng hitam (eschar) pada kulit tanpa nyeri atau demam batuk sesak pasca riwayat kontak ternak sakit/sembelihan',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan >= 1 kasus (Zero Tolerance Zoonosis Berbahaya)',
    isZeroTolerance: true,
  },
  {
    code: 'R',
    name: 'Suspek Leptospirosis',
    icd10: 'A27',
    icd10Detail: 'A27 (Leptospirosis - icterohaemorrhagica, dll.)',
    description: 'Demam mendadak + nyeri otot hebat terutama betis (gastrocnemius) + mata merah (conjunctival suffusion) riwayat kontak genangan air/tikus',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan >= 1 kasus (Zero Tolerance)',
    isZeroTolerance: true,
  },
  {
    code: 'S',
    name: 'Suspek Kolera',
    icd10: 'A00',
    icd10Detail: 'A00 (Cholera - Vibrio cholerae 01 / 0139)',
    description: 'Diare cair profus sangat encer seperti air cucian beras mendadak dan dehidrasi berat dalam hitungan jam',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan >= 1 kasus (Zero Tolerance KLB Internasional IHR)',
    isZeroTolerance: true,
  },
  {
    code: 'U',
    name: 'Suspek Meningitis/Ensefalitis',
    icd10: 'G00 - G07, A20.3, A83 - A89',
    icd10Detail: 'A20.3; A83-A89 (Viral encephalitis & meningitis); G00 (Bacterial meningitis); G01-G07',
    description: 'Demam mendadak tinggi + kaku kuduk + penurunan kesadaran, muntah proyektil, atau kejang',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan >= 1 kasus (Wajib rujukan dan investigasi lumbal pungsi)',
    isZeroTolerance: false,
  },
  {
    code: 'JE',
    name: 'Japanese Encephalitis',
    icd10: 'A83',
    icd10Detail: 'A83 (Mosquito-borne viral encephalitis [Japanese Encephalitis virus])',
    description: 'Ensefalitis akut yang ditularkan nyamuk Culex di sekitar peternakan/persawahan',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan >= 1 kasus (Zero Tolerance PD3I Terikat)',
    isZeroTolerance: true,
  },
  {
    code: 'V',
    name: 'Suspek Tetanus Neonatorum',
    icd10: 'A33',
    icd10Detail: 'A33 (Tetanus neonatorum)',
    notes: 'Terjadi pada bayi usia 3-28 hari yang sebelumnya bisa menyusu lalu mendadak berhenti menyusu disertai mulut mencucu (trismus) dan kejang kejang rangsang',
    description: 'Bayi usia 3-28 hari berhenti menyusu, mulut mencucu (trismus), kejang rangsang akibat tali pusat tidak steril',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan >= 1 kasus (Zero Tolerance Target Eliminasi Tetanus Neonatorum)',
    isZeroTolerance: true,
  },
  {
    code: 'W',
    name: 'Suspek Tetanus',
    icd10: 'A35',
    icd10Detail: 'A35 (Other tetanus)',
    description: 'Kejang kaku otot (spasme), trismus rahang terkunci, risus sardonicus pasca luka tertusuk benda berkarat atau kotor',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan >= 1 kasus (Zero Tolerance)',
    isZeroTolerance: true,
  },
  {
    code: 'Y',
    name: 'ILI (Influenza like illness)',
    icd10: 'J09, J10, J11',
    icd10Detail: 'J09 (Identified influenza); J10 (Seasonal influenza); J11 (Unidentified influenza virus)',
    description: 'Demam >= 38 C disertai batuk yang timbul dalam kurun 10 hari terakhir',
    unit: 'Kasus',
    alertThresholdRule: 'Peningkatan kasus melampaui batas ambang baseline sentinel mingguan',
    isZeroTolerance: false,
  },
  {
    code: 'Z',
    name: 'Suspek HFMD (Hand, Foot, and Mouth Disease)',
    icd10: 'B08.4',
    icd10Detail: 'B08.4 (Enteroviral vesicular stomatitis with exanthem / Penyakit Mulut Kuku Tangan / Flu Singapura)',
    description: 'Demam disertai ruam lesi vesikular / lepuh khas pada telapak tangan, telapak kaki, dan sariawan/ulkus di rongga mulut',
    unit: 'Kasus',
    alertThresholdRule: 'Ditemukan klaster >= 2 kasus dalam satu sekolah, penitipan anak, atau pemukiman',
    isZeroTolerance: false,
  },
  {
    code: 'AA',
    name: 'ISPA',
    icd10: 'J00 - J06, J20 - J22',
    icd10Detail: 'J00 (Common Cold); J01 (Sinusitis); J02 (Faringitis); J03 (Tonsilitis); J04 (Laringitis); J05 (Croup); J06 (Multiple URTI); J20 (Bronkitis); J21 (Bronkiolitis); J22 (Lower respiratory infection)',
    description: 'Infeksi saluran pernapasan akut atas dan bawah (selain pneumonia berat) yang berlangsung < 14 hari',
    unit: 'Kasus',
    alertThresholdRule: 'Peningkatan tren kasus melampaui rata-rata mingguan',
    isZeroTolerance: false,
  },
  {
    code: 'AC',
    name: 'COVID-19 Konfirmasi',
    icd10: 'U07.1',
    icd10Detail: 'U07.1 (COVID-19, virus identified)',
    description: 'Kasus infeksi SARS-CoV-2 yang terkonfirmasi melalui pemeriksaan laboratorium molekuler (NAAT/PCR) atau Antigen RDT',
    unit: 'Kasus',
    alertThresholdRule: 'Kenaikan klaster kasus konfirmasi baru di suatu wilayah desa',
    isZeroTolerance: false,
  },
];

export const DATA_SOURCES = [
  'RME PKM',
  'RME Pustu',
  'Manual UGD',
  'Manual Rawat Inap',
  'RSUD Nene Mallomo',
  'RSU Anugrah',
  'RSUD Arifin Nu\'mang',
  'RSU Adinda',
  'Surveilans Aktif Masyarakat',
  'Jejaring Puskesmas',
];

export const INITIAL_UPLOAD_LOGS: UploadLog[] = [];

function toOfficialAgeGroup(years: number, months: number = 0, days?: number): AgeGroup {
  if (days !== undefined && days >= 0 && years === 0 && months === 0) {
    if (days <= 7) return '0–7 Hari';
    if (days <= 28) return '8–28 Hari';
    return '<1 Tahun';
  }
  if (years === 0) {
    return months === 0 ? '0–7 Hari' : '<1 Tahun';
  }
  if (years >= 1 && years <= 4) return '1–4 Tahun';
  if (years >= 5 && years <= 9) return '5–9 Tahun';
  if (years >= 10 && years <= 14) return '10–14 Tahun';
  if (years >= 15 && years <= 19) return '15–19 Tahun';
  if (years >= 20 && years <= 44) return '20–44 Tahun';
  if (years >= 45 && years <= 54) return '45–54 Tahun';
  if (years >= 55 && years <= 59) return '55–59 Tahun';
  if (years >= 60 && years <= 70) return '60–70 Tahun';
  return '>70 Tahun';
}

// Seed initial detailed epidemiological records for Puskesmas Amparita (W34-W38)
const DETAILED_W34_W38_RAW: Array<Omit<SkdrCase, 'ageGroup' | 'gender'> & { ageGroup?: string; gender: string }> = [
  // Week 38 (Current week - notice cluster of Suspek Dengue in Kelurahan Amparita and Diare in Desa Teteaji)
  {
    id: 'CS-2026-38-001',
    date: '2026-09-20',
    epiWeek: 38,
    year: 2026,
    patientName: 'Muh. Aidil',
    nik: '7314041208150001',
    gender: 'L',
    ageYears: 11,
    ageGroup: '10-14 th',
    village: 'Kelurahan Amparita',
    diseaseCode: 'C',
    diseaseName: 'Suspek Dengue',
    dataSource: 'IGD 24 Jam',
    symptomsNote: 'Demam hari ke-4, uji tourniquet positif, trombosit 84.000, hematokrit 44%',
    status: 'Terkonfirmasi',
    verified: true,
    peConducted: true,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-09-20T10:15:00Z',
  },
  {
    id: 'CS-2026-38-002',
    date: '2026-09-20',
    epiWeek: 38,
    year: 2026,
    patientName: 'Siti Nurhaliza',
    nik: '7314044503180002',
    gender: 'P',
    ageYears: 8,
    ageGroup: '5-9 th',
    village: 'Kelurahan Amparita',
    diseaseCode: 'C',
    diseaseName: 'Suspek Dengue',
    dataSource: 'Poli MTBS / Anak',
    symptomsNote: 'Demam mendadak tinggi, petekie di kedua lengan, NS1 Ag reaktif',
    status: 'Terkonfirmasi',
    verified: true,
    peConducted: true,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-09-20T11:00:00Z',
  },
  {
    id: 'CS-2026-38-003',
    date: '2026-09-19',
    epiWeek: 38,
    year: 2026,
    patientName: 'A. Baso Rahman',
    nik: '7314042006120003',
    gender: 'L',
    ageYears: 14,
    ageGroup: '10-14 th',
    village: 'Kelurahan Amparita',
    diseaseCode: 'C',
    diseaseName: 'Suspek Dengue',
    dataSource: 'Ruang Rawat Inap',
    symptomsNote: 'Trombositopenia 68.000, melena ringan, dirawat di ruang Asoka',
    status: 'Terkonfirmasi',
    verified: true,
    peConducted: false,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-09-19T14:30:00Z',
  },
  {
    id: 'CS-2026-38-004',
    date: '2026-09-19',
    epiWeek: 38,
    year: 2026,
    patientName: 'Fitriani',
    nik: '7314045501230004',
    gender: 'P',
    ageYears: 3,
    ageGroup: '1-4 th',
    village: 'Desa Teteaji',
    diseaseCode: 'A',
    diseaseName: 'Diare Akut',
    dataSource: 'Poskesdes Teteaji',
    symptomsNote: 'BAB cair 5x sejak pagi, turgor lambat kembali, dehidrasi ringan-sedang',
    status: 'Suspek',
    verified: true,
    peConducted: true,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-09-19T16:10:00Z',
  },
  {
    id: 'CS-2026-38-005',
    date: '2026-09-19',
    epiWeek: 38,
    year: 2026,
    patientName: 'Muh. Irfan',
    nik: '7314041102220005',
    gender: 'L',
    ageYears: 4,
    ageGroup: '1-4 th',
    village: 'Desa Teteaji',
    diseaseCode: 'A',
    diseaseName: 'Diare Akut',
    dataSource: 'Poskesdes Teteaji',
    symptomsNote: 'Muntah dan diare setelah konsumsi air sumur belum dimasak matang',
    status: 'Suspek',
    verified: true,
    peConducted: true,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-09-19T16:30:00Z',
  },
  {
    id: 'CS-2026-38-006',
    date: '2026-09-18',
    epiWeek: 38,
    year: 2026,
    patientName: 'Nur Aisyah',
    nik: '7314046009240006',
    gender: 'P',
    ageYears: 2,
    ageGroup: '1-4 th',
    village: 'Desa Teteaji',
    diseaseCode: 'A',
    diseaseName: 'Diare Akut',
    dataSource: 'Poli Umum Puskesmas',
    symptomsNote: 'Diare cair 6x, mata cekung, rehidrasi oralit dan zinc',
    status: 'Suspek',
    verified: true,
    peConducted: false,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-09-18T08:45:00Z',
  },
  {
    id: 'CS-2026-38-007',
    date: '2026-09-18',
    epiWeek: 38,
    year: 2026,
    patientName: 'H. Ruslan',
    nik: '7314041005600007',
    gender: 'L',
    ageYears: 66,
    ageGroup: '65+ th',
    village: 'Kelurahan Arateng',
    diseaseCode: 'Y',
    diseaseName: 'ILI (Influenza like illness)',
    dataSource: 'Pustu Arateng',
    symptomsNote: 'Demam 38.5C, batuk pilek, nyeri otot',
    status: 'Suspek',
    verified: true,
    peConducted: false,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-09-18T09:20:00Z',
  },
  {
    id: 'CS-2026-38-008',
    date: '2026-09-17',
    epiWeek: 38,
    year: 2026,
    patientName: 'Kamaluddin',
    nik: '7314041508980008',
    gender: 'L',
    ageYears: 28,
    ageGroup: '20-44 th',
    village: 'Kelurahan Massepe',
    diseaseCode: 'P',
    diseaseName: 'Kasus GHPR (Gigitan Hewan Penular Rabies)',
    dataSource: 'IGD 24 Jam',
    symptomsNote: 'Luka gigitan anjing liar di betis kiri, cuci luka sabun air mengalir, VAR dosis ke-1 diberikan',
    status: 'Terkonfirmasi',
    verified: true,
    peConducted: true,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-09-17T20:10:00Z',
  },
  {
    id: 'CS-2026-38-009',
    date: '2026-09-17',
    epiWeek: 38,
    year: 2026,
    patientName: 'Andi Mappatunru',
    nik: '7314040502160009',
    gender: 'L',
    ageYears: 10,
    ageGroup: '10-14 th',
    village: 'Kelurahan Amparita',
    diseaseCode: 'C',
    diseaseName: 'Suspek Dengue',
    dataSource: 'Poli Umum Puskesmas',
    symptomsNote: 'Demam hari ke-3, nyeri retro-orbital, NS1 reaktif',
    status: 'Terkonfirmasi',
    verified: true,
    peConducted: true,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-09-17T10:00:00Z',
  },
  {
    id: 'CS-2026-38-010',
    date: '2026-09-16',
    epiWeek: 38,
    year: 2026,
    patientName: 'Siti Rahma',
    nik: '7314044101210010',
    gender: 'P',
    ageYears: 5,
    ageGroup: '5-9 th',
    village: 'Kelurahan Baula',
    diseaseCode: 'K',
    diseaseName: 'Suspek Campak',
    dataSource: 'Poli MTBS / Anak',
    symptomsNote: 'Demam tinggi 4 hari, ruam makulopapular mulai dari belakang telinga menyebar ke badan, batuk konjungtivitis',
    status: 'Suspek',
    verified: true,
    peConducted: true,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-09-16T11:40:00Z',
  },

  // Week 37 cases
  {
    id: 'CS-2026-37-001',
    date: '2026-09-13',
    epiWeek: 37,
    year: 2026,
    patientName: 'Resky Pratama',
    nik: '7314041407140011',
    gender: 'L',
    ageYears: 12,
    ageGroup: '10-14 th',
    village: 'Kelurahan Amparita',
    diseaseCode: 'C',
    diseaseName: 'Suspek Dengue',
    dataSource: 'IGD 24 Jam',
    symptomsNote: 'Demam dengue grade I, trombosit 92.000',
    status: 'Terkonfirmasi',
    verified: true,
    peConducted: true,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-09-13T15:00:00Z',
  },
  {
    id: 'CS-2026-37-002',
    date: '2026-09-12',
    epiWeek: 37,
    year: 2026,
    patientName: 'Nurlina',
    nik: '7314045204850012',
    gender: 'P',
    ageYears: 41,
    ageGroup: '20-44 th',
    village: 'Kelurahan Pajalele',
    diseaseCode: 'F',
    diseaseName: 'Suspek Demam Tifoid',
    dataSource: 'Poli Umum Puskesmas',
    symptomsNote: 'Demam 8 hari, lidah kotor tremor, tubex TF score 6',
    status: 'Terkonfirmasi',
    verified: true,
    peConducted: false,
    reportedBy: 'Andi Tenri Sau, A.Md.RMIK',
    createdAt: '2026-09-12T10:15:00Z',
  },
  {
    id: 'CS-2026-37-003',
    date: '2026-09-11',
    epiWeek: 37,
    year: 2026,
    patientName: 'Muh. Zaki',
    nik: '7314041908230013',
    gender: 'L',
    ageYears: 3,
    ageGroup: '1-4 th',
    village: 'Kelurahan Amparita',
    diseaseCode: 'D',
    diseaseName: 'Pneumonia',
    dataSource: 'Poli MTBS / Anak',
    symptomsNote: 'Batuk sesak, tarikan dinding dada ke dalam, RR 52x/menit',
    status: 'Terkonfirmasi',
    verified: true,
    peConducted: false,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-09-11T09:30:00Z',
  },
  {
    id: 'CS-2026-37-004',
    date: '2026-09-10',
    epiWeek: 37,
    year: 2026,
    patientName: 'Wahyu',
    nik: '7314042211990014',
    gender: 'L',
    ageYears: 26,
    ageGroup: '20-44 th',
    village: 'Kelurahan Polewali',
    diseaseCode: 'A',
    diseaseName: 'Diare Akut',
    dataSource: 'Poli Umum Puskesmas',
    symptomsNote: 'BAB encer 4x, tanpa darah',
    status: 'Suspek',
    verified: true,
    peConducted: false,
    reportedBy: 'Andi Tenri Sau, A.Md.RMIK',
    createdAt: '2026-09-10T11:20:00Z',
  },
  {
    id: 'CS-2026-37-005',
    date: '2026-09-09',
    epiWeek: 37,
    year: 2026,
    patientName: 'Hasnawati',
    nik: '7314044812750015',
    gender: 'P',
    ageYears: 50,
    ageGroup: '45-54 th',
    village: 'Kelurahan Arateng',
    diseaseCode: 'Y',
    diseaseName: 'ILI (Influenza like illness)',
    dataSource: 'Pustu Arateng',
    symptomsNote: 'Demam batuk pilek 3 hari',
    status: 'Suspek',
    verified: true,
    peConducted: false,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-09-09T08:50:00Z',
  },

  // Week 36 cases
  {
    id: 'CS-2026-36-001',
    date: '2026-09-05',
    epiWeek: 36,
    year: 2026,
    patientName: 'Farhan',
    nik: '7314040306160016',
    gender: 'L',
    ageYears: 10,
    ageGroup: '10-14 th',
    village: 'Kelurahan Amparita',
    diseaseCode: 'C',
    diseaseName: 'Suspek Dengue',
    dataSource: 'IGD 24 Jam',
    symptomsNote: 'Demam 5 hari, trombosit 98.000',
    status: 'Terkonfirmasi',
    verified: true,
    peConducted: true,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-09-05T16:00:00Z',
  },
  {
    id: 'CS-2026-36-002',
    date: '2026-09-04',
    epiWeek: 36,
    year: 2026,
    patientName: 'Ahmad Dani',
    nik: '7314041112210017',
    gender: 'L',
    ageYears: 4,
    ageGroup: '1-4 th',
    village: 'Desa Teppo',
    diseaseCode: 'A',
    diseaseName: 'Diare Akut',
    dataSource: 'Poskesdes Teppo',
    symptomsNote: 'Diare akut dehidrasi ringan',
    status: 'Suspek',
    verified: true,
    peConducted: false,
    reportedBy: 'Andi Tenri Sau, A.Md.RMIK',
    createdAt: '2026-09-04T10:00:00Z',
  },
  {
    id: 'CS-2026-36-003',
    date: '2026-09-02',
    epiWeek: 36,
    year: 2026,
    patientName: 'Nuraini',
    nik: '7314044907910018',
    gender: 'P',
    ageYears: 35,
    ageGroup: '20-44 th',
    village: 'Kelurahan Massepe',
    diseaseCode: 'F',
    diseaseName: 'Suspek Demam Tifoid',
    dataSource: 'Poli Umum Puskesmas',
    symptomsNote: 'Demam bertangga 6 hari, mual muntah',
    status: 'Suspek',
    verified: true,
    peConducted: false,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-09-02T13:45:00Z',
  },

  // Week 35 cases
  {
    id: 'CS-2026-35-001',
    date: '2026-08-28',
    epiWeek: 35,
    year: 2026,
    patientName: 'Muh. Yusuf',
    nik: '7314040904030019',
    gender: 'L',
    ageYears: 23,
    ageGroup: '20-44 th',
    village: 'Kelurahan Baula',
    diseaseCode: 'Y',
    diseaseName: 'ILI (Influenza like illness)',
    dataSource: 'Pustu Baula',
    symptomsNote: 'Demam batuk pilek',
    status: 'Suspek',
    verified: true,
    peConducted: false,
    reportedBy: 'Andi Tenri Sau, A.Md.RMIK',
    createdAt: '2026-08-28T09:00:00Z',
  },
  {
    id: 'CS-2026-35-002',
    date: '2026-08-26',
    epiWeek: 35,
    year: 2026,
    patientName: 'Sartika',
    nik: '7314046101180020',
    gender: 'P',
    ageYears: 8,
    ageGroup: '5-9 th',
    village: 'Desa Teteaji',
    diseaseCode: 'A',
    diseaseName: 'Diare Akut',
    dataSource: 'Poskesdes Teteaji',
    symptomsNote: 'Diare cair 3x',
    status: 'Suspek',
    verified: true,
    peConducted: false,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-08-26T14:15:00Z',
  },

  // Week 34 cases
  {
    id: 'CS-2026-34-001',
    date: '2026-08-20',
    epiWeek: 34,
    year: 2026,
    patientName: 'Ilyas',
    nik: '7314040209630021',
    gender: 'L',
    ageYears: 63,
    ageGroup: '55-64 th',
    village: 'Kelurahan Amparita',
    diseaseCode: 'Y',
    diseaseName: 'ILI (Influenza like illness)',
    dataSource: 'Poli Umum Puskesmas',
    symptomsNote: 'Batuk pilek demam',
    status: 'Suspek',
    verified: true,
    peConducted: false,
    reportedBy: 'Nurul Fadilah, S.KM',
    createdAt: '2026-08-20T10:30:00Z',
  },
  {
    id: 'CS-2026-34-002',
    date: '2026-08-19',
    epiWeek: 34,
    year: 2026,
    patientName: 'Syamsul',
    nik: '7314041703880022',
    gender: 'L',
    ageYears: 38,
    ageGroup: '20-44 th',
    village: 'Kelurahan Arateng',
    diseaseCode: 'A',
    diseaseName: 'Diare Akut',
    dataSource: 'Pustu Arateng',
    symptomsNote: 'Diare cair',
    status: 'Suspek',
    verified: true,
    peConducted: false,
    reportedBy: 'Andi Tenri Sau, A.Md.RMIK',
    createdAt: '2026-08-19T11:00:00Z',
  },
];

const DETAILED_W34_W38_CASES: SkdrCase[] = DETAILED_W34_W38_RAW.map((c) => ({
  ...c,
  ageGroup: toOfficialAgeGroup(c.ageYears, c.ageMonths, c.ageDays),
  gender: (c.gender === 'L' || c.gender === 'Laki-laki' ? 'Laki-laki' : 'Perempuan') as Gender,
  dataSource: DATA_SOURCES.some((ds) => ds === c.dataSource)
    ? c.dataSource
    : (DATA_SOURCES.find((ds) => ds.toLowerCase().includes(c.dataSource.toLowerCase().slice(0, 3))) || 'RME PKM'),
}));
function generateHistoricalCasesW01toW33(): SkdrCase[] {
  const historicalCases: SkdrCase[] = [];
  const baseSunday = new Date(2026, 0, 4); // Sunday, Jan 4, 2026 (W01 start)

  const patientFirstNamesL = ['Muh.', 'Andi', 'Ahmad', 'Syahrul', 'Fahrul', 'Risal', 'Herman', 'Junaedi', 'Baharuddin', 'Ilham', 'Fadli', 'Arman'];
  const patientFirstNamesP = ['Nur', 'Siti', 'Andi', 'Sri', 'Putri', 'Kasmawati', 'Fatmawati', 'Risma', 'Hasnah', 'Wardah', 'Indah', 'Fitriani'];
  const patientLastNames = ['Amir', 'Tenri', 'Hasan', 'Yusuf', 'Baso', 'Sultan', 'Mappatunru', 'Rauf', 'Said', 'Latif', 'Sikki', 'Makmur'];

  const diseaseDistribution = [
    { code: 'A', name: 'Diare Akut', weight: 5 },
    { code: 'Y', name: 'ILI (Influenza like illness)', weight: 6 },
    { code: 'S', name: 'Suspek Kolera', weight: 0.1 },
    { code: 'C', name: 'Suspek Dengue', weight: 3 },
    { code: 'F', name: 'Suspek Demam Tifoid', weight: 2 },
    { code: 'D', name: 'Pneumonia', weight: 2.5 },
    { code: 'K', name: 'Suspek Campak', weight: 0.5 },
    { code: 'P', name: 'Kasus GHPR (Gigitan Hewan Penular Rabies)', weight: 0.4 },
    { code: 'Z', name: 'Suspek HFMD (Hand, Foot, and Mouth Disease)', weight: 1.5 },
    { code: 'AA', name: 'ISPA', weight: 4 },
  ];

  const villages = VILLAGES_AMPARITA.map((v) => v.name);
  const dataSources = DATA_SOURCES;

  for (let w = 1; w <= 33; w++) {
    // Determine case count for the week (between 8 and 18 cases)
    // Note: W06 has a slight diarrheal surge in Massepe; W17 has an ILI rise in Arateng
    let casesInWeek = 9 + ((w * 7) % 8);
    if (w === 6) casesInWeek = 22; // historical diarrheal peak
    if (w === 17) casesInWeek = 24; // historical ILI peak
    if (w === 24) casesInWeek = 19; // historical dengue surge

    for (let c = 1; c <= casesInWeek; c++) {
      const dayOffset = (c * 2 + w) % 7;
      const caseDate = new Date(baseSunday);
      caseDate.setDate(baseSunday.getDate() + (w - 1) * 7 + dayOffset);

      const isMale = (c + w) % 2 === 0;
      const firstName = isMale
        ? patientFirstNamesL[(c + w) % patientFirstNamesL.length]
        : patientFirstNamesP[(c + w) % patientFirstNamesP.length];
      const lastName = patientLastNames[(c * 3 + w) % patientLastNames.length];
      const fullName = `${firstName} ${lastName}`;

      // Pick disease
      let diseaseItem = diseaseDistribution[(c + w * 2) % diseaseDistribution.length];
      if (w === 6 && c % 2 === 0) diseaseItem = diseaseDistribution[0]; // Diare surge W06
      if (w === 17 && c % 2 === 0) diseaseItem = diseaseDistribution[1]; // ILI surge W17
      if (w === 24 && c % 3 === 0) diseaseItem = diseaseDistribution[3]; // DBD surge W24

      // Pick village
      let village = villages[(c * 2 + w) % villages.length];
      if (w === 6 && c % 2 === 0) village = 'Kelurahan Massepe';
      if (w === 17 && c % 2 === 0) village = 'Kelurahan Arateng';
      if (w === 24 && c % 3 === 0) village = 'Kelurahan Amparita';

      // Age calculation
      let ageYears = 0;
      let ageMonths = 0;
      let ageDays: number | undefined = undefined;
      if (diseaseItem.code === 'D') {
        ageYears = 1 + (c % 4); // Pneumonia in children
      } else if (diseaseItem.code === 'A') {
        ageYears = c % 4 === 0 ? 2 : 12 + ((c * 5) % 45);
      } else {
        ageYears = 5 + ((c * 9 + w * 3) % 65);
      }

      // Occasional infant
      if (c === 1 && w % 4 === 0) {
        ageYears = 0;
        ageMonths = 3;
      }

      let ageGroup: AgeGroup = '20–44 Tahun';
      if (ageYears === 0) {
        ageGroup = ageMonths > 0 ? '<1 Tahun' : '8–28 Hari';
      } else if (ageYears <= 4) ageGroup = '1–4 Tahun';
      else if (ageYears <= 9) ageGroup = '5–9 Tahun';
      else if (ageYears <= 14) ageGroup = '10–14 Tahun';
      else if (ageYears <= 19) ageGroup = '15–19 Tahun';
      else if (ageYears <= 44) ageGroup = '20–44 Tahun';
      else if (ageYears <= 54) ageGroup = '45–54 Tahun';
      else if (ageYears <= 59) ageGroup = '55–59 Tahun';
      else if (ageYears <= 70) ageGroup = '60–70 Tahun';
      else ageGroup = '>70 Tahun';

      const dateStr = caseDate.toISOString().split('T')[0];
      const caseId = `CS-2026-${w < 10 ? '0' + w : w}-${c < 10 ? '00' + c : '0' + c}`;

      historicalCases.push({
        id: caseId,
        date: dateStr,
        epiWeek: w,
        year: 2026,
        patientName: fullName,
        nik: `731404${isMale ? '12' : '52'}${10 + (w % 12)}${80 + (c % 20)}00${(c % 90) + 10}`,
        gender: isMale ? 'L' : 'P',
        ageYears,
        ageMonths,
        ageDays,
        ageGroup,
        village,
        diseaseCode: diseaseItem.code,
        diseaseName: diseaseItem.name,
        dataSource: dataSources[(c + w) % dataSources.length],
        symptomsNote: `Laporan surveilans W${w}: Gejala klinis ${diseaseItem.name}`,
        status: (c + w) % 5 === 0 ? 'Probabel' : 'Terkonfirmasi',
        verified: true,
        peConducted: diseaseItem.code === 'K' || (w === 6 && diseaseItem.code === 'A'),
        reportedBy: 'Suhairil M. Sadat, S.K.M.',
        createdAt: `${dateStr}T11:00:00Z`,
      });
    }
  }

  return historicalCases;
}

// Full comprehensive dataset - Dimulai bersih (0 kasus), data bertambah murni dari input form & unggah Excel pengguna
export const INITIAL_CASES: SkdrCase[] = [];

export const AVAILABLE_EPI_WEEKS: number[] = Array.from({ length: 53 }, (_, i) => i + 1);

export const INITIAL_EBS_REPORTS: EbsReport[] = [];


