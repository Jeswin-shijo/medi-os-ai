import { escapeHtml, printDocument } from '../utils/print';
import { niceDate, rupees, type EyeBill, type EyeSurgery } from './eyeApi';

/** A bill / receipt for any counter, with GST and every payment. */
export function printBill(b: EyeBill, hospital = 'Eye Hospital') {
  const title = b.category === 'Pharmacy' ? 'Pharmacy bill' : b.category === 'Optical' ? 'Optical invoice' : b.category === 'Surgery' ? 'Surgery package bill' : 'OPD bill / receipt';
  const gross = b.items.reduce((s, i) => s + i.amount, 0);
  printDocument(
    b.billNo,
    `<style>body{font-family:Arial,sans-serif;color:#000;font-size:12.5px} table{border-collapse:collapse;width:100%;margin:8px 0} td,th{border-bottom:1px solid #999;padding:4px 5px;text-align:left} .r{text-align:right} h2{margin:0;font-size:17px}</style>
     <h2>${escapeHtml(hospital)}</h2><div>${title}</div>
     <p><b>${escapeHtml(b.billNo)}</b> · ${niceDate(b.date)}<br>${escapeHtml(b.patientName)} · ${escapeHtml(b.mrn)}${b.insuranceScheme ? `<br>Scheme: ${escapeHtml(b.insuranceScheme)}${b.claimNo ? ` · Claim ${escapeHtml(b.claimNo)}` : ''}` : ''}</p>
     <table><tr><th>Item</th><th>Batch</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">GST</th><th class="r">Amount</th></tr>
     ${b.items.map((i) => `<tr><td>${escapeHtml(i.label)}</td><td>${escapeHtml(i.batch ?? '')}</td><td class="r">${i.qty ?? 1}</td><td class="r">${rupees(i.rate ?? i.amount)}</td><td class="r">${i.gstRate ? `${i.gstRate}%` : '—'}</td><td class="r">${rupees(i.amount)}</td></tr>`).join('')}
     <tr><td colspan="5">Gross</td><td class="r">${rupees(gross)}</td></tr>
     ${b.discount ? `<tr><td colspan="5">Discount${b.discountReason ? ` (${escapeHtml(b.discountReason)})` : ''}</td><td class="r">- ${rupees(b.discount)}</td></tr>` : ''}
     <tr><th colspan="5">Total (incl. GST ${rupees(b.gstAmount ?? 0)})</th><th class="r">${rupees(b.total)}</th></tr>
     ${(b.payments ?? []).map((p) => `<tr><td colspan="5">${escapeHtml(p.mode)}${p.ref ? ` · ${escapeHtml(p.ref)}` : ''}</td><td class="r">${rupees(p.amount)}</td></tr>`).join('')}
     ${b.total - b.paid > 0 ? `<tr><th colspan="5">Balance due</th><th class="r">${rupees(b.total - b.paid)}</th></tr>` : ''}</table>
     <p>Thank you. Get well soon.</p>`,
    { size: 'A5' }
  );
}

// Paper forms for the surgery desk, in English and Tamil. Black on white.

const STYLE = `<style>body{font-family:Arial,'Noto Sans Tamil',Latha,sans-serif;color:#000;font-size:13px;line-height:1.55}
 h1{font-size:18px;margin:0} h2{font-size:14px;margin:14px 0 6px;border-bottom:1px solid #000} .ta{font-size:14px}
 .sig{display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px;margin-top:40px} .sig div{border-top:1px solid #000;padding-top:4px;text-align:center}
 li{margin:3px 0}</style>`;

const head = (s: EyeSurgery, title: string) =>
  `${STYLE}<h1>MediOS Eye Care — ${title}</h1>
   <p><b>${escapeHtml(s.patientName)}</b> · ${s.age} / ${escapeHtml(s.sex)} · ${escapeHtml(s.mrn)}<br>
   ${escapeHtml(s.procedure)} · <b>${s.eye === 'RE' ? 'RIGHT EYE (வலது கண்)' : 'LEFT EYE (இடது கண்)'}</b> · ${escapeHtml(s.anaesthesia || '—')} anaesthesia
   ${s.date ? ` · ${niceDate(s.date)} ${escapeHtml(s.time)}` : ''}${s.iol?.power ? ` · IOL ${escapeHtml(String(s.iol.brand ?? ''))} ${s.iol.power} D` : ''}</p>`;

export function printConsent(s: EyeSurgery) {
  const eyeEn = s.eye === 'RE' ? 'right' : 'left';
  const eyeTa = s.eye === 'RE' ? 'வலது' : 'இடது';
  printDocument(
    `Consent ${s.patientName}`,
    `${head(s, 'Consent for eye surgery / ஆபரேஷன் சம்மதப் படிவம்')}
     <h2>English</h2>
     <p>I, ______________________, agree to undergo <b>${escapeHtml(s.procedure)}</b> on my <b>${eyeEn} eye</b> under ${escapeHtml(s.anaesthesia || 'local')} anaesthesia by ${escapeHtml(s.surgeon || 'the surgeon')} and team.
     The doctor has explained the operation, the expected benefit, the lens (IOL) to be used, and the possible risks: infection, bleeding, raised eye pressure,
     swelling of the cornea, retinal problems, the need for glasses after surgery, a second procedure in some cases, and rarely loss of vision.
     I had the chance to ask questions and I consent freely.</p>
     <h2>தமிழ்</h2>
     <p class="ta">நான், ______________________, என் <b>${eyeTa} கண்ணில்</b> <b>${escapeHtml(s.procedure)}</b> ஆபரேஷன் செய்துகொள்ள சம்மதிக்கிறேன்.
     ஆபரேஷன் பற்றியும், பொருத்தப்படும் லென்ஸ் (IOL) பற்றியும், கிருமித் தொற்று, இரத்தக் கசிவு, கண் அழுத்தம் அதிகரித்தல், கருவிழி வீக்கம்,
     விழித்திரை பிரச்சனைகள், ஆபரேஷனுக்குப் பிறகும் கண்ணாடி தேவைப்படலாம், சிலருக்கு மீண்டும் சிகிச்சை தேவைப்படலாம், மிக அரிதாக பார்வை இழப்பு
     போன்ற அபாயங்கள் பற்றியும் மருத்துவர் எனக்கு விளக்கினார். என் சந்தேகங்களைக் கேட்க வாய்ப்பு கிடைத்தது. நான் முழு மனதுடன் சம்மதிக்கிறேன்.</p>
     <div class="sig"><div>Patient / thumb impression<br>நோயாளி கையொப்பம் / கைரேகை</div><div>Witness (relation)<br>சாட்சி</div><div>Doctor<br>${escapeHtml(s.surgeon)}</div></div>
     <p style="margin-top:18px">Date / தேதி: ______________</p>`
  );
}

const POST_OP_EN = [
  'Put the eye drops exactly as written. Wash your hands first. Keep 5 minutes between two different drops.',
  'Wear the eye shield while sleeping for 1 week. Wear dark glasses when you go out.',
  'No head bath for 7 days. Wipe the face with a clean wet cloth. Do not let water or soap enter the eye.',
  'Do not rub or press the eye. Do not bend down to lift heavy weights for 2 weeks.',
  'Avoid dust, smoke and the cooking fire. No eye make-up (kajal) for 2 weeks.',
  'You may walk, eat normal food, watch TV and read.',
  'Come immediately if pain increases, vision drops, redness increases or there is discharge.',
  'Reviews: Day 1, Week 1 and Month 1. Final glasses are given after 4 to 6 weeks.'
];
const POST_OP_TA = [
  'மருந்துகளை எழுதியபடியே போடவும். முதலில் கைகளைக் கழுவவும். இரண்டு வெவ்வேறு மருந்துகளுக்கு இடையே 5 நிமிடம் இடைவெளி விடவும்.',
  'ஒரு வாரம் தூங்கும்போது கண் கவசம் (shield) அணியவும். வெளியே செல்லும்போது கருப்புக் கண்ணாடி அணியவும்.',
  '7 நாட்களுக்குத் தலைக்குக் குளிக்கக் கூடாது. சுத்தமான ஈரத் துணியால் முகம் துடைக்கவும். கண்ணில் தண்ணீர், சோப்பு படக் கூடாது.',
  'கண்ணைத் தேய்க்கவோ அழுத்தவோ கூடாது. 2 வாரங்களுக்குக் குனிந்து கனமான பொருட்களைத் தூக்கக் கூடாது.',
  'தூசி, புகை, அடுப்புப் புகையைத் தவிர்க்கவும். 2 வாரங்களுக்குக் கண் மை போடக் கூடாது.',
  'நடக்கலாம், வழக்கமான உணவு சாப்பிடலாம், டிவி பார்க்கலாம், படிக்கலாம்.',
  'வலி அதிகரித்தால், பார்வை குறைந்தால், சிவப்பு அதிகரித்தால் அல்லது சீழ் வந்தால் உடனே மருத்துவமனைக்கு வரவும்.',
  'மறுபரிசோதனை: 1வது நாள், 1 வாரம், 1 மாதம். இறுதிக் கண்ணாடி 4 முதல் 6 வாரங்களுக்குப் பிறகு கொடுக்கப்படும்.'
];

export function printPostOp(s: EyeSurgery) {
  printDocument(
    `After surgery ${s.patientName}`,
    `${head(s, 'After your eye surgery / ஆபரேஷனுக்குப் பிறகு')}
     <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px">
       <div><h2>English</h2><ol>${POST_OP_EN.map((x) => `<li>${x}</li>`).join('')}</ol></div>
       <div class="ta"><h2>தமிழ்</h2><ol>${POST_OP_TA.map((x) => `<li>${x}</li>`).join('')}</ol></div>
     </div>
     <h2>Eye drops / சொட்டு மருந்து</h2>
     <table style="width:100%;border-collapse:collapse" border="1" cellpadding="5">
       <tr><th>Medicine</th><th>Week 1</th><th>Week 2</th><th>Week 3</th><th>Week 4</th></tr>
       <tr><td>Antibiotic + steroid drops</td><td>6 times</td><td>4 times</td><td>3 times</td><td>2 times</td></tr>
       <tr><td>Lubricant drops</td><td colspan="4">4 times a day for 1 month</td></tr>
     </table>
     <p>Emergency / அவசரம்: call the hospital at any time.</p>`
  );
}
