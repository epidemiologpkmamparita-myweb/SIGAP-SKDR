import { WeeklyAlert } from '../types';
import {
  WeeklyTrendPoint,
  DiseaseDistributionItem,
  VillageDistributionItem,
  DemographicDistributionItem,
  normalizeVillageKey,
} from './epidemiology';

export interface TrendAnalysisSummary {
  direction: 'Meningkat' | 'Menurun' | 'Stabil';
  tone: 'rose' | 'emerald' | 'amber';
  deltaText: string;
  citizenMeaning: string;
  fullText: string;
}

export interface DiseaseTableRow {
  code: string;
  name: string;
  count: number;
  newCount: number;
  alertCount: number;
  isZero?: boolean;
}

export interface VillageTableRow {
  village: string;
  count: number;
  newCount: number;
  alertCount: number;
  percentage: number;
  isCustom?: boolean;
}

/**
 * Menambahkan arti singkat istilah/singkatan medis dalam tanda kurung
 * agar mudah dipahami oleh warga desa dan kelurahan.
 */
export function explainDiseaseTerm(rawName: string): string {
  const name = (rawName || '').trim();
  if (!name) return 'penyakit tidak tercatat';
  if (name.includes('(') && name.includes(')')) return name;

  const upper = name.toUpperCase();
  if (/\bISPA\b/.test(upper)) return `${name} (batuk, pilek, dan radang saluran napas)`;
  if (/\bDBD\b/.test(upper)) return `${name} (demam berdarah dengue)`;
  if (/\bILI\b/.test(upper)) return `${name} (gejala mirip flu)`;
  if (/\bAFP\b/.test(upper)) return `${name} (lumpuh layu mendadak pada anak)`;
  if (/\bGHPR\b/.test(upper)) return `${name} (gigitan hewan penular rabies)`;
  if (/\bTB\b/.test(upper)) return `${name} (tuberkulosis / batuk lama)`;
  return name;
}

/**
 * Menghitung arah perubahan kurva tren (Meningkat / Menurun / Stabil)
 * dibanding minggu sebelumnya beserta artinya bagi masyarakat,
 * murni ditarik dari angka asli trendData.
 */
export function computeTrendAnalysis(trendData: WeeklyTrendPoint[]): TrendAnalysisSummary {
  if (!trendData || trendData.length === 0) {
    const citizenMeaning =
      'Belum ada laporan warga sakit pada periode ini, sehingga kondisi wilayah masih aman dan terkendali.';
    return {
      direction: 'Stabil',
      tone: 'emerald',
      deltaText: '0 kasus sepanjang periode',
      citizenMeaning,
      fullText: `Arah Perubahan: Stabil (0 kasus sepanjang periode). ${citizenMeaning}`,
    };
  }

  const totalAcrossRange = trendData.reduce((sum, p) => sum + p.total, 0);
  if (totalAcrossRange === 0) {
    const citizenMeaning =
      'Tidak ada penambahan kasus sepanjang rentang minggu ini, menandakan situasi kesehatan warga masih aman, namun kebersihan lingkungan tetap perlu dijaga.';
    return {
      direction: 'Stabil',
      tone: 'emerald',
      deltaText: '0 kasus di seluruh minggu pantauan',
      citizenMeaning,
      fullText: `Arah Perubahan: Stabil (0 kasus di seluruh minggu pantauan). ${citizenMeaning}`,
    };
  }

  const latest = trendData[trendData.length - 1];
  let peak = trendData[0];
  for (const pt of trendData) {
    if (pt.total > peak.total) peak = pt;
  }

  if (trendData.length === 1) {
    const hasAlert = latest.alertCount > 0;
    const tone: 'rose' | 'emerald' | 'amber' = hasAlert ? 'rose' : 'amber';
    const deltaText = `${latest.total} kasus pada ${latest.label} (minggu awal pantauan)`;
    const citizenMeaning = hasAlert
      ? 'Terdapat kasus Alert (tanda peringatan dini) yang langsung diperiksa petugas ke lapangan (PE) dalam 24 jam, sehingga warga diimbau waspada dan segera berobat bila mengalami gejala.'
      : 'Belum ada data minggu sebelumnya sebagai pembanding; warga tetap dianjurkan menjaga kebersihan rumah dan sumber air agar kasus tidak bertambah.';
    return {
      direction: 'Stabil',
      tone,
      deltaText,
      citizenMeaning,
      fullText: `Arah Perubahan: Stabil — tercatat ${deltaText}. ${citizenMeaning}`,
    };
  }

  const prev = trendData[trendData.length - 2];
  const diff = latest.total - prev.total;

  if (diff > 0) {
    const deltaText = `naik ${diff} kasus (dari ${prev.total} menjadi ${latest.total} kasus dibanding minggu ${prev.label})`;
    const citizenMeaning =
      'Artinya keluhan sakit di masyarakat sedang bertambah sehingga warga perlu kewaspadaan ekstra dengan menjaga kebersihan, menutup genangan air (3M Plus), dan segera ke Puskesmas bila demam atau diare.';
    return {
      direction: 'Meningkat',
      tone: 'rose',
      deltaText,
      citizenMeaning,
      fullText: `Arah Perubahan: Meningkat — ${deltaText}, dengan puncak tertinggi ${peak.total} kasus pada ${peak.label}. ${citizenMeaning}`,
    };
  }

  if (diff < 0) {
    const drop = Math.abs(diff);
    const deltaText = `turun ${drop} kasus (dari ${prev.total} menjadi ${latest.total} kasus dibanding minggu ${prev.label})`;
    const citizenMeaning =
      'Artinya situasi kesehatan warga mulai membaik karena jumlah kasus berkurang, namun warga tetap diminta tidak lengah dan terus menjaga pola hidup bersih sehat.';
    return {
      direction: 'Menurun',
      tone: 'emerald',
      deltaText,
      citizenMeaning,
      fullText: `Arah Perubahan: Menurun — ${deltaText}, setelah sebelumnya mencapai puncak ${peak.total} kasus pada ${peak.label}. ${citizenMeaning}`,
    };
  }

  const hasAlert = latest.alertCount > 0;
  const deltaText = `tetap ${latest.total} kasus sama seperti minggu ${prev.label}`;
  const citizenMeaning =
    latest.total === 0
      ? 'Tidak ada kasus baru pada minggu terakhir sehingga kondisi lingkungan warga mulai kembali aman terkendali.'
      : hasAlert
      ? 'Jumlah kasus masih bertahan dan terdapat tanda peringatan dini (Alert), sehingga kewaspadaan warga serta pemeriksaan petugas tetap berjalan.'
      : 'Jumlah keluhan warga tidak bertambah maupun berkurang, menandakan kondisi penularan cenderung terkendali.';
  return {
    direction: 'Stabil',
    tone: latest.total === 0 ? 'emerald' : hasAlert ? 'rose' : 'amber',
    deltaText,
    citizenMeaning,
    fullText: `Arah Perubahan: Stabil — ${deltaText} (puncak periode ${peak.total} kasus pada ${peak.label}). ${citizenMeaning}`,
  };
}

/**
 * Kesimpulan langsung Diagram Lingkaran (Perbandingan jenis penyakit terbesar vs terkecil).
 */
export function computeDiseasePieConclusion(
  diseaseData: DiseaseDistributionItem[],
  totalCases: number
): string {
  if (totalCases === 0 || diseaseData.length === 0) {
    return 'Kesimpulan: Belum ada kasus penyakit tercatat (0 kasus), sehingga belum ada penyakit yang dominan di tengah masyarakat.';
  }

  if (diseaseData.length === 1) {
    const only = diseaseData[0];
    return `Kesimpulan: Seluruh laporan pada periode ini (${only.count} kasus atau ${only.percentage}%) adalah ${explainDiseaseTerm(only.name)}, sehingga pencegahan warga difokuskan pada penyakit ini.`;
  }

  const top = diseaseData[0];
  const lowest = diseaseData[diseaseData.length - 1];
  return `Kesimpulan: Penyakit paling dominan adalah ${explainDiseaseTerm(top.name)} sebanyak ${top.count} kasus (${top.percentage}%), paling banyak dibanding penyakit lain yang paling sedikit yaitu ${explainDiseaseTerm(lowest.name)} (${lowest.count} kasus atau ${lowest.percentage}%).`;
}

/**
 * Kesimpulan langsung Diagram Batang Wilayah (Desa/Kelurahan tertinggi vs terendah).
 */
export function computeVillageBarConclusion(
  villageData: VillageDistributionItem[],
  totalCases: number
): string {
  if (totalCases === 0 || villageData.length === 0) {
    return `Kesimpulan: Seluruh ${villageData.length || 9} desa/kelurahan tercatat 0 kasus, sehingga belum ada wilayah yang memerlukan penanganan khusus.`;
  }

  const active = villageData.filter((v) => v.count > 0);
  if (active.length === 0) {
    return `Kesimpulan: Seluruh ${villageData.length} desa/kelurahan tercatat 0 kasus (kondisi aman).`;
  }

  const top = active[0];
  const zeroCount = villageData.length - active.length;
  if (active.length === 1) {
    return `Kesimpulan: Kasus terbanyak terpusat di ${top.village} (${top.count} kasus atau ${top.percentage}%), sementara ${zeroCount} desa/kelurahan lainnya tercatat 0 kasus (aman).`;
  }

  const lowestNonZero = active[active.length - 1];
  if (zeroCount > 0) {
    return `Kesimpulan: Wilayah tertinggi adalah ${top.village} (${top.count} kasus atau ${top.percentage}%) dan terendah yang terdata adalah ${lowestNonZero.village} (${lowestNonZero.count} kasus), sedangkan ${zeroCount} desa/kelurahan lainnya masih 0 kasus.`;
  }

  return `Kesimpulan: Wilayah dengan beban paling besar adalah ${top.village} (${top.count} kasus atau ${top.percentage}%), jauh lebih tinggi dibanding wilayah terendah yaitu ${lowestNonZero.village} (${lowestNonZero.count} kasus atau ${lowestNonZero.percentage}%).`;
}

/**
 * Kesimpulan langsung Diagram Demografi (Kelompok usia terbesar/terkecil & perbandingan L/P).
 */
export function computeDemographicBarConclusion(
  demographicData: DemographicDistributionItem[],
  totalCases: number
): string {
  if (totalCases === 0 || demographicData.length === 0) {
    return 'Kesimpulan: Belum ada data kelompok umur dan jenis kelamin penderita karena total laporan masih 0 kasus.';
  }

  const activeGroups = demographicData.filter((d) => d.total > 0).sort((a, b) => b.total - a.total);
  if (activeGroups.length === 0) {
    return 'Kesimpulan: Belum ada rincian kelompok umur penderita pada periode ini (0 kasus).';
  }

  const topAge = activeGroups[0];
  const lowAge = activeGroups[activeGroups.length - 1];
  let totalMale = 0;
  let totalFemale = 0;
  for (const d of demographicData) {
    totalMale += d.male;
    totalFemale += d.female;
  }

  const genderSummary =
    totalMale > totalFemale
      ? `lebih banyak laki-laki (${totalMale} orang) dibanding perempuan (${totalFemale} orang)`
      : totalFemale > totalMale
      ? `lebih banyak perempuan (${totalFemale} orang) dibanding laki-laki (${totalMale} orang)`
      : `seimbang antara laki-laki (${totalMale} orang) dan perempuan (${totalFemale} orang)`;

  if (activeGroups.length === 1) {
    return `Kesimpulan: Seluruh penderita berada di kelompok umur ${topAge.ageGroup} (${topAge.total} orang), dengan ${genderSummary}.`;
  }

  return `Kesimpulan: Kelompok usia paling rentan adalah ${topAge.ageGroup} (${topAge.total} kasus) dibanding yang paling sedikit pada usia ${lowAge.ageGroup} (${lowAge.total} kasus), dan secara keseluruhan ${genderSummary}.`;
}

/**
 * Kotak "Penjelasan Singkat:" untuk Tabel Rekapitulasi Penyakit (maksimal 1-2 kalimat).
 */
export function computeDiseaseTableSummary(
  diseaseGrouped: DiseaseTableRow[],
  totalCases: number
): string {
  if (totalCases === 0 || diseaseGrouped.length === 0) {
    return 'Belum ada kasus penyakit yang dilaporkan pada periode ini (0 kasus), sehingga kondisi kesehatan warga terpantau aman.';
  }

  const sorted = [...diseaseGrouped].sort((a, b) => b.count - a.count);
  const top = sorted[0];
  const low = sorted[sorted.length - 1];
  const alertRows = sorted.filter((d) => d.alertCount > 0 || (d.isZero && d.count > 0));

  const sentence1 =
    sorted.length === 1
      ? `Laporan periode ini seluruhnya berasal dari ${explainDiseaseTerm(top.name)} sebanyak ${top.count} kasus (${top.newCount} kasus baru rutin dan ${top.alertCount} kasus peringatan dini).`
      : `Angka tertinggi terdapat pada ${explainDiseaseTerm(top.name)} (${top.count} kasus), sedangkan terendah tercatat pada ${explainDiseaseTerm(low.name)} (${low.count} kasus).`;

  const sentence2 =
    alertRows.length > 0
      ? `Penyakit yang perlu diwaspadai adalah ${explainDiseaseTerm(alertRows[0].name)} karena memiliki ${
          alertRows[0].alertCount > 0
            ? `${alertRows[0].alertCount} kasus Alert (tanda peringatan dini)`
            : `${alertRows[0].count} kasus Zero Tolerance (wajib diperiksa walau hanya 1 kasus)`
        } yang segera diperiksa petugas.`
      : `Belum ada kasus dengan tanda peringatan dini (Alert), sehingga warga cukup menjaga kebersihan lingkungan dan segera berobat bila sakit.`;

  return `${sentence1} ${sentence2}`;
}

/**
 * Kotak "Penjelasan Singkat:" untuk Tabel Sebaran Wilayah Desa/Kelurahan (maksimal 1-2 kalimat).
 */
export function computeVillageTableSummary(
  villageRows: VillageTableRow[],
  totalCases: number
): string {
  if (totalCases === 0 || villageRows.length === 0) {
    return `Seluruh ${villageRows.length || 9} desa dan kelurahan mencatat 0 kasus pada periode ini sehingga kondisi wilayah sementara aman.`;
  }

  const sorted = [...villageRows].sort((a, b) => b.count - a.count);
  const top = sorted[0];
  const active = sorted.filter((v) => v.count > 0);
  const zeroCount = sorted.length - active.length;
  const lowestNonZero = active.length > 0 ? active[active.length - 1] : top;
  const alertVillages = sorted.filter((v) => v.alertCount > 0);

  const sentence1 =
    zeroCount > 0
      ? `Kasus tertinggi berada di ${top.village} (${top.count} kasus), sedangkan ${zeroCount} desa/kelurahan lainnya masih mencatat 0 kasus (aman).`
      : `Kasus tertinggi berada di ${top.village} (${top.count} kasus) dan terendah di ${lowestNonZero.village} (${lowestNonZero.count} kasus).`;

  const sentence2 =
    alertVillages.length > 0
      ? `Wilayah yang paling perlu diwaspadai adalah ${alertVillages
          .slice(0, 2)
          .map((v) => v.village)
          .join(' dan ')} karena terdapat kasus Alert (tanda peringatan dini) yang ditangani tim kesehatan.`
      : `Tidak ada desa dengan tanda peringatan dini (Alert), sehingga pencegahan tetap difokuskan pada wilayah dengan kasus tertinggi yaitu ${top.village}.`;

  return `${sentence1} ${sentence2}`;
}

/**
 * Kotak "Penjelasan Singkat:" untuk Tabel / Daftar Sinyal Peringatan Dini (Alert) (maksimal 1-2 kalimat).
 */
export function computeAlertTableSummary(activeAlerts: WeeklyAlert[]): string {
  if (!activeAlerts || activeAlerts.length === 0) {
    return 'Tidak ada sinyal Alert (tanda peringatan dini) maupun potensi KLB (kejadian luar biasa / wabah) pada periode ini, karena semua penyakit berada di bawah NAB (batas aman mingguan).';
  }

  const sorted = [...activeAlerts].sort((a, b) => b.currentCount - a.currentCount);
  const top = sorted[0];
  const pendingPe = activeAlerts.reduce((sum, a) => sum + (a.pendingPeCount || 0), 0);

  const s1 = `Terdapat ${activeAlerts.length} sinyal Alert (tanda peringatan dini) dengan jumlah paling menonjol di ${top.village} untuk penyakit ${explainDiseaseTerm(top.diseaseName)} (${top.currentCount} kasus).`;
  const s2 =
    pendingPe > 0
      ? `Sebanyak ${pendingPe} kasus masih menunggu pemeriksaan lapangan (PE) cepat dalam 24 jam agar tidak meluas ke warga lain.`
      : `Semua sinyal peringatan ini telah ditindaklanjuti dengan pemeriksaan lapangan (PE) oleh tim Puskesmas.`;

  return `${s1} ${s2}`;
}

/**
 * Menghitung jumlah Kasus Alert per desa untuk sinkronisasi pewarnaan diagram batang wilayah.
 */
export function buildVillageAlertCountMap(activeAlerts: WeeklyAlert[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const a of activeAlerts) {
    const key = normalizeVillageKey(a.village);
    if (!key) continue;
    map[key] = (map[key] || 0) + (a.alertCasesCount || a.currentCount || 1);
  }
  return map;
}
