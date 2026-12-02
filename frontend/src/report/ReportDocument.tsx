// PDF rapor şablonu (@react-pdf/renderer). Bu dosya YALNIZCA report/generate.tsx içinden dinamik import ile yüklenir:
// kütüphane büyük olduğu için ana pakete girmez, "PDF rapor"a basılınca indirilir.
//
// react-pdf HTML/CSS çizmez; kendi bileşenleri (Page, View, Text, Image) ve CSS'e benzeyen bir stil alt kümesi vardır
// (flexbox var, grid yok). Birimler punto (pt): A4 = 595 × 842 pt.
//
// Font: Geist'in sabit ağırlıklı TTF dosyaları gömülür (Regular / Medium / SemiBold). Değişken WOFF2 yerine TTF, çünkü
// react-pdf'in font okuyucusu (fontkit) en güvenilir TTF ile çalışır. Türkçe karakterler (ğ ş ı İ ç ö ü) bu dosyalarda var.

import { Document, Font, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import geistMedium from '../assets/fonts/Geist-Medium.ttf';
import geistRegular from '../assets/fonts/Geist-Regular.ttf';
import geistSemiBold from '../assets/fonts/Geist-SemiBold.ttf';
import type { ModelResponse, Mode, Risk } from '../api';
import { className, percent, RISK_LABEL, TYPE_LABEL } from '../api/format';
import { ABCDE_ITEMS, RISK_RULE, riskReasonText, screenNote } from '../api/texts';
import type { RecordEntry } from '../records/db';
import type { ReportImages } from './images';

Font.register({
  family: 'Geist',
  fonts: [
    { src: geistRegular, fontWeight: 400 },
    { src: geistMedium, fontWeight: 500 },
    { src: geistSemiBold, fontWeight: 600 },
  ],
});
// react-pdf satır sonunda kelimeyi İngilizce heceleme kuralıyla böler; Türkçe kelimeler yanlış yerden kesilir.
// Kelimeyi tek parça döndürmek hecelemeyi kapatır (gerekirse kelime bütün olarak alt satıra geçer).
Font.registerHyphenationCallback((word) => [word]);

// DESIGN.md renk token'ları (CSS değişkenleri PDF'te yok, değerler buraya kopyalandı).
const C = {
  metin: '#141414',
  metin2: '#77756f',
  metin3: '#a3a19b',
  kart: '#f6f5f1',
  cizgi: '#e6e4de',
  uyariZemin: '#fbe3d6',
  uyariMetin: '#b4541a',
  risk: { dusuk: '#8fa876', orta: '#d4ae5c', yuksek: '#d0584f' } as Record<Risk, string>,
};

const IMG_H = 130; // görüntü kutusu yüksekliği (pt): rapor tek sayfaya sığsın

const s = StyleSheet.create({
  page: { padding: 36, paddingBottom: 64, fontFamily: 'Geist', fontSize: 9.5, color: C.metin, lineHeight: 1.35 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 12 },
  title: { fontSize: 18, fontWeight: 500, letterSpacing: -0.4, lineHeight: 1.2 },
  sub: { fontSize: 9, color: C.metin2, marginTop: 3 },
  recordNo: { fontSize: 12, fontWeight: 600 },
  facts: { flexDirection: 'row', backgroundColor: C.kart, padding: 9, marginBottom: 10 },
  fact: { flex: 1 },
  label: { fontSize: 7.5, color: C.metin2, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 2 },
  value: { fontSize: 10, fontWeight: 500 },
  images: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  abcdeBox: { flex: 1, height: IMG_H, backgroundColor: C.kart, padding: 10 },
  imageCol: { flex: 1, alignItems: 'center' },
  imageBox: { width: '100%', height: IMG_H, backgroundColor: C.kart, alignItems: 'center', justifyContent: 'center' },
  caption: { fontSize: 8.5, color: C.metin2, marginTop: 4, alignSelf: 'flex-start' },
  section: { backgroundColor: C.kart, padding: 10, marginBottom: 8 },
  decision: { fontSize: 15, fontWeight: 600, letterSpacing: -0.3, lineHeight: 1.25 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  riskSquare: { width: 9, height: 9 },
  riskValue: { fontSize: 12, fontWeight: 600 },
  muted: { color: C.metin2 },
  small: { fontSize: 8.5 },
  tag: { fontSize: 8, fontWeight: 500, paddingVertical: 2, paddingHorizontal: 6, backgroundColor: C.uyariZemin, color: C.uyariMetin },
  warn: { backgroundColor: C.uyariZemin, color: C.uyariMetin, padding: 7, marginTop: 6, fontSize: 9 },
  table: { marginTop: 2 },
  tr: { flexDirection: 'row', paddingVertical: 2, borderBottomWidth: 0.5, borderBottomColor: C.cizgi },
  th: { fontSize: 7.5, color: C.metin2, textTransform: 'uppercase', letterSpacing: 0.4 },
  cName: { flex: 3 },
  cCode: { flex: 1 },
  cType: { flex: 1.6 },
  cProb: { flex: 1, textAlign: 'right' },
  bold: { fontWeight: 600 },
  h2: { fontSize: 10.5, fontWeight: 500, marginBottom: 4 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
  box: { width: 8, height: 8, borderWidth: 0.8, borderColor: C.metin },
  boxOn: { backgroundColor: C.metin },
  // Alt bilgi: sayfaya doğrudan bağlı, mutlak konumlu, "fixed" (taşarsa her sayfada tekrar eder). Sayfa numarası yok:
  // rapor tek sayfa; react-pdf'in dinamik render'lı sayfa numarası bu kurulumda çizilmedi.
  footerMain: { position: 'absolute', left: 36, right: 36, bottom: 38, paddingTop: 6, borderTopWidth: 0.5, borderTopColor: C.cizgi, fontSize: 9, fontWeight: 600 },
  footerLeft: { position: 'absolute', left: 36, bottom: 24, fontSize: 7.5, color: C.metin2 },
});

const modeName = (m: Mode) => (m === 'normal' ? 'Normal' : 'Tarama');
const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export type ReportProps = {
  record: RecordEntry; // abcde alanı ekrandaki güncel işaretleme olmalı (çağıran bunu sağlar)
  info: ModelResponse;
  images: ReportImages;
  heatmapClass: string | null; // "melanom" (Grad-CAM başlığı için)
  patientLabel: string; // isimli: "Elif Kaya"; isimsiz: "İsimsiz (Kayıt #0003)"
  recordLabel: string; // "#0003"
  createdAt: Date; // raporun üretildiği an
};

export function ReportDocument({ record, info, images, heatmapClass, patientLabel, recordLabel, createdAt }: ReportProps) {
  const { result, mode } = record;
  const m = result.modes[mode];
  const other: Mode = mode === 'normal' ? 'tarama' : 'normal';
  const o = result.modes[other];
  const screened = m.decision_reason === 'tarama_esigi_asildi';
  const rows = [...info.classes].sort((a, b) => result.probabilities[b.code] - result.probabilities[a.code]);
  const name = (code: Parameters<typeof className>[0]) => className(code, info);

  // Görüntü kutuya oranını koruyarak sığar (objectFit contain, kırpma yok).
  const imgStyle = { width: '100%', height: '100%', objectFit: 'contain' } as const;

  return (
    <Document title={`Lezyon analizi raporu ${recordLabel}`} author={record.doctor} creator="Cilt lezyonu analizi (demo)" producer="react-pdf" language="tr">
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <View>
            <Text style={s.title}>Lezyon analizi raporu</Text>
            <Text style={s.sub}>Karar destek çıktısı · araştırma amaçlı prototip</Text>
          </View>
          <Text style={s.recordNo}>Kayıt {recordLabel}</Text>
        </View>

        <View style={s.facts}>
          <View style={s.fact}>
            <Text style={s.label}>Hasta</Text>
            <Text style={s.value}>{patientLabel}</Text>
          </View>
          <View style={s.fact}>
            <Text style={s.label}>Analiz tarihi</Text>
            <Text style={s.value}>{dateTime(record.created_at)}</Text>
          </View>
          <View style={s.fact}>
            <Text style={s.label}>Hekim</Text>
            <Text style={s.value}>{record.doctor}</Text>
          </View>
          <View style={s.fact}>
            <Text style={s.label}>Mod</Text>
            <Text style={s.value}>{modeName(mode)}</Text>
          </View>
        </View>

        <View style={s.images}>
          <View style={s.imageCol}>
            <View style={s.imageBox}>
              <Image src={images.original} style={imgStyle} />
            </View>
            <Text style={s.caption}>Orijinal fotoğraf</Text>
          </View>
          <View style={s.imageCol}>
            <View style={s.imageBox}>
              {images.overlay ? <Image src={images.overlay} style={imgStyle} /> : <Text style={s.muted}>Grad-CAM yok</Text>}
            </View>
            <Text style={s.caption}>{heatmapClass ? `Grad-CAM: ${heatmapClass} için` : 'Grad-CAM'}</Text>
          </View>
          <View style={s.abcdeBox}>
            <Text style={s.h2}>Hekim değerlendirmesi (ABCDE)</Text>
            {record.abcde ? (
              ABCDE_ITEMS.map(([key, label]) => (
                <View key={key} style={s.check}>
                  <View style={[s.box, record.abcde![key] ? s.boxOn : {}]} />
                  <Text>{label}</Text>
                </View>
              ))
            ) : (
              <Text style={s.muted}>İşaretleme yapılmadı.</Text>
            )}
            <Text style={[s.small, s.muted, { marginTop: 4 }]}>Hekimin işaretlemesi; modele gönderilmez, skora çevrilmez.</Text>
          </View>
        </View>

        <View style={s.section}>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <Text style={s.decision}>
              Karar: {name(m.decision)}
              {screened ? ` (tarama eşiği ${percent(info.thresholds.screening_mel)} aşıldı)` : ''}
            </Text>
            {result.uncertain && <Text style={s.tag}>Emin değil</Text>}
          </View>
          <Text style={{ marginTop: 3 }}>
            En olası sınıf: {name(result.most_likely.code).toLocaleLowerCase('tr')} {percent(result.most_likely.probability)}
          </Text>
          <View style={[s.row, { marginTop: 6 }]}>
            <View style={[s.riskSquare, { backgroundColor: C.risk[m.risk] }]} />
            <Text style={s.riskValue}>Risk: {RISK_LABEL[m.risk]}</Text>
          </View>
          <Text style={{ marginTop: 3 }}>{riskReasonText(m.risk_reason, info)}</Text>
          <Text style={[s.small, s.muted, { marginTop: 2 }]}>{RISK_RULE}</Text>
          {screened && <Text style={s.warn}>{screenNote(info)}</Text>}
          <Text style={[s.small, { marginTop: 6 }]}>
            {modeName(other)} modda karar: {name(o.decision).toLocaleLowerCase('tr')}, risk {RISK_LABEL[o.risk]}.
          </Text>
        </View>

        <View style={s.section}>
          <Text style={s.h2}>Sınıf olasılıkları (7 sınıf, kalibre edilmiş)</Text>
          <View style={s.table}>
            <View style={s.tr}>
              <Text style={[s.th, s.cName]}>Sınıf</Text>
              <Text style={[s.th, s.cCode]}>Kod</Text>
              <Text style={[s.th, s.cType]}>Tür</Text>
              <Text style={[s.th, s.cProb]}>Olasılık</Text>
            </View>
            {rows.map((c) => (
              <View key={c.code} style={s.tr} wrap={false}>
                <Text style={[s.cName, c.code === m.decision ? s.bold : {}]}>{c.name}</Text>
                <Text style={s.cCode}>{c.code}</Text>
                <Text style={s.cType}>{TYPE_LABEL[c.type]}</Text>
                <Text style={[s.cProb, c.code === m.decision ? s.bold : {}]}>{percent(result.probabilities[c.code])}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={s.section} wrap={false}>
          <View>
            <Text style={s.h2}>Model</Text>
            <Text>
              {result.model.name} · {result.model.version} <Text style={[s.small, s.muted]}>· {info.description}</Text>
            </Text>
            <Text style={[s.small, { marginTop: 2 }]}>
              Tarama eşiği (melanom): {percent(info.thresholds.screening_mel)} · Güven eşiği: {percent(info.thresholds.confidence)}
            </Text>
            <Text style={[s.small, { marginTop: 2 }]}>
              Dış test ({info.metrics.external_test.set}): macro F1 {info.metrics.external_test.macro_f1.toFixed(3)}, melanom
              recall normal {percent(info.metrics.external_test.mel_recall_normal)} / tarama{' '}
              {percent(info.metrics.external_test.mel_recall_screening)}
            </Text>
            <Text style={[s.small, s.muted, { marginTop: 2 }]}>{info.gradcam_note}</Text>
          </View>
        </View>

        <Text style={s.footerMain} fixed>
          Karar destek amaçlıdır, tanı hekime aittir.
        </Text>
        <Text style={s.footerLeft} fixed>
          Rapor tarayıcıda üretildi, sunucuya gönderilmedi · {dateTime(createdAt.toISOString())}
        </Text>
      </Page>
    </Document>
  );
}
