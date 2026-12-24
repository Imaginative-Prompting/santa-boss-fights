// Draws what is carved into the arena floor: strips of names for the rings, and the seal in the middle.
// Bright = cut into the stone. In the strips the names are red and the lines that strike them out green.
export const NAME_ROWS = 16;

const NAMES = `ADA ALARIC AGNES AMADI ANSEL ASTRID AYA BASTIAN BEATRIX BENNO BRIDA CASIMIR CECILY CHIARA CLEMENS CORMAC DAGNY DARIUS DELPHINE DORIAN
EDDA EGON EILIDH ELIAS ELSBETH EMRE ENZO ESTHER EWAN FARID FELICITY FINN FLORA FREYA GABRIEL GERDA GIDEON GRETA GUSTAV HANNAH HARUKI HEDWIG HENRIK HUGO
IDA IGNATZ ILSE INGRID ISAAC IVAN JANA JASPER JOHANNA JONAS JUNO KAI KATYA KENJI KLARA KNUT LARS LEILA LENA LEOPOLD LIAM LOTTE LUCIAN LUDMILA
MAGNUS MAIA MALACHI MARTA MATHIS MATILDA MINA MIRO MOIRA NADIA NILS NINA NOAM NORA OBI ODETTE OLGA OLIVER OMAR OSKAR OTTILIE PASCAL PETRA PIPPA
QUENTIN QUINN RAFAEL RAGNA REMY ROSALIND RUFUS RUNA SAMIRA SASKIA SELMA SIMON SOFIA STELLAN SVEN TARIQ TESSA THEO TILDA TOBIAS TOMAS ULRICH UMA URSULA
VALERIE VERA VIKTOR VIOLA WALTER WANDA WILHELM WREN XAVER YARA YORICK YUKI ZELDA ZENO ZOFIA ZORA`.split(/\s+/);

const FACE = '"LN Caps", "LN Text", Georgia, "Times New Roman", serif';

/** 16 rows; every row is a closed strip (its end meets its beginning). */
export function drawNames(canvas) {
  const c = canvas.getContext('2d'), W = canvas.width, H = canvas.height / NAME_ROWS;
  let s = 20231224; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  c.fillStyle = '#000'; c.fillRect(0, 0, W, canvas.height);
  c.textBaseline = 'alphabetic'; c.lineCap = 'round'; c.globalCompositeOperation = 'lighter';
  const pool = NAMES.slice().sort(() => rnd() - 0.5); let next = 0;
  for (let row = 0; row < NAME_ROWS; row++) {
    const y = row * H, big = row % 5 === 2;
    c.save(); c.beginPath(); c.rect(0, y + 1, W, H - 2); c.clip();
    const size = big ? 53 : 45; c.font = `600 ${size}px ${FACE}`;
    const words = []; let sum = 0;
    for (let guard = 0; guard < 40; guard++) {
      const w = pool[next++ % pool.length], tw = [...w].reduce((a, ch) => a + c.measureText(ch).width + 5, 0);
      if (sum + tw + 58 > W) break;
      words.push([w, tw]); sum += tw + 58;
    }
    const gap = 58 + (W - sum) / words.length;
    let x = gap / 2;
    for (const [w, tw] of words) {
      const tilt = (rnd() - 0.5) * 3, wear = 0.72 + rnd() * 0.28;
      c.fillStyle = `rgba(255,0,0,${wear.toFixed(2)})`;
      let cx = x; for (const ch of w) { c.fillText(ch, cx, y + H * 0.5 + size * 0.34 + tilt * (cx - x) / tw); cx += c.measureText(ch).width + 5; }
      if (rnd() < 0.62) {                                   // already read: struck out
        c.strokeStyle = 'rgba(0,255,0,0.95)'; c.lineWidth = 3.4; c.beginPath();
        c.moveTo(x - 9, y + H * (0.50 + (rnd() - 0.5) * 0.12)); c.quadraticCurveTo(x + tw / 2, y + H * (0.50 + (rnd() - 0.5) * 0.2), x + tw + 5, y + H * (0.50 + (rnd() - 0.5) * 0.14)); c.stroke();
      }
      const mx = x + tw + gap / 2 - 3, my = y + H / 2;       // a small star between two names
      c.fillStyle = 'rgba(255,0,0,0.8)'; c.beginPath();
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, q = k % 2 ? 2.6 : 9; c.lineTo(mx + Math.cos(a) * q, my + Math.sin(a) * q); }
      c.fill();
      x += tw + gap;
    }
    c.restore();
  }
  c.globalCompositeOperation = 'source-over';
}

/** The seal: a snowflake made of six bishop's crooks, a scale of two words around it. North (towards the cathedral) is up. */
export function drawMedallion(canvas) {
  const c = canvas.getContext('2d'), S = canvas.width, m = S / 2, u = S / 1024;
  c.fillStyle = '#000'; c.fillRect(0, 0, S, S);
  c.strokeStyle = c.fillStyle = '#fff'; c.lineCap = 'round'; c.lineJoin = 'round';
  c.save(); c.translate(m, m); c.scale(u, u);
  const ring = (r, w) => { c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke(); };
  ring(502, 7); ring(486, 3); ring(362, 7); ring(346, 3); ring(66, 6);
  for (let i = 0; i < 6; i++) {
    c.save(); c.rotate(i * Math.PI / 3);
    c.lineWidth = 15; c.beginPath(); c.moveTo(0, -66); c.lineTo(0, -262); c.arc(34, -262, 34, Math.PI, Math.PI * 2.28); c.stroke();
    c.lineWidth = 7;
    for (const [y, l] of [[-120, 44], [-168, 62], [-214, 40]]) { c.beginPath(); c.moveTo(-l, y - l * 0.62); c.lineTo(0, y); c.lineTo(l * (y < -200 ? 0.2 : 1), y - l * (y < -200 ? 0.1 : 0.62)); c.stroke(); }
    c.rotate(Math.PI / 6); c.lineWidth = 5; c.beginPath(); c.moveTo(0, -84); c.lineTo(0, -318); c.stroke();
    c.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, q = k % 2 ? 6 : 22; c.lineTo(Math.sin(a) * q, -318 + Math.cos(a) * q); } c.fill();
    c.restore();
  }
  c.beginPath(); for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, q = k % 2 ? 20 : 52; c.lineTo(Math.sin(a) * q, -Math.cos(a) * q); } c.fill();
  const arc = (text, mid, size) => {
    c.font = `600 ${size}px ${FACE}`; c.textBaseline = 'alphabetic'; c.textAlign = 'center';
    const R = 392, sp = 13, w = [...text].map((ch) => c.measureText(ch).width + sp); let a = mid - w.reduce((x, y) => x + y, 0) / R / 2;
    [...text].forEach((ch, i) => { a += w[i] / R / 2; c.save(); c.rotate(a); c.fillText(ch, 0, -R); c.restore(); a += w[i] / R / 2; });
  };
  arc('NICE', -Math.PI / 2, 100); arc('NAUGHTY', Math.PI / 2, 100);
  for (const a of [0, Math.PI]) { c.save(); c.rotate(a); c.beginPath(); for (let k = 0; k < 8; k++) { const t = k * Math.PI / 4, q = k % 2 ? 9 : 36; c.lineTo(Math.sin(t) * q, -424 + Math.cos(t) * q); } c.fill(); c.restore(); }
  c.restore();
}
