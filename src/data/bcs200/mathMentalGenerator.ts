import { toBnDigits } from '../modelTestBuilder';
import { buildShuffledMcq, type CompactMcq } from './bcsSyllabusBuilder';

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function lcm(a: number, b: number): number {
  return (a * b) / gcd(a, b);
}

function bnNum(n: number | string): string {
  return toBnDigits(n);
}

function numDistractors(ans: number, deltas: number[], suffix = ''): string[] {
  const seen = new Set<string>([`${bnNum(ans)}${suffix}`]);
  const out: string[] = [];
  for (const d of deltas) {
    const val = ans + d;
    if (val <= 0 && ans > 0) continue;
    const label = `${bnNum(val)}${suffix}`;
    if (!seen.has(label)) {
      seen.add(label);
      out.push(label);
    }
    if (out.length === 3) break;
  }
  let step = 1;
  while (out.length < 3) {
    const val = ans + step;
    const label = `${bnNum(val)}${suffix}`;
    if (!seen.has(label)) {
      seen.add(label);
      out.push(label);
    }
    step++;
  }
  return out;
}

function makeMathItem(idx: number): CompactMcq {
  const type = idx % 18;
  const k = Math.floor(idx / 18); // 0..74

  switch (type) {
    case 0: {
      // Percentage of a number
      const pcts = [12, 15, 18, 20, 22, 24, 25, 30, 35, 40, 45, 55, 60, 65, 75];
      const pct = pcts[k % pcts.length];
      const mult = Math.floor(k / pcts.length) + 1;
      const base = (120 + mult * 80) + (k % 5) * 20;
      const val = (base * pct) / 100;
      const ans = Number.isInteger(val) ? val : Number(val.toFixed(1));
      const q = `${bnNum(base)}-এর ${bnNum(pct)}% কত হবে?`;
      return buildShuffledMcq(q, bnNum(ans), numDistractors(ans, [6, -6, 12, -10, 15]), `math-${idx}`, 'শতকরা');
    }
    case 1: {
      // Profit / Loss selling price
      const cost = 400 + (k % 15) * 100 + Math.floor(k / 15) * 50;
      const pcts = [10, 12, 15, 20, 25];
      const pct = pcts[k % pcts.length];
      const isProfit = k % 2 === 0;
      const sp = isProfit ? cost + (cost * pct) / 100 : cost - (cost * pct) / 100;
      const q = isProfit
        ? `একটি পণ্য ${bnNum(cost)} টাকায় ক্রয় করে ${bnNum(pct)}% লাভে বিক্রয় করলে বিক্রয়মূল্য কত টাকা হবে?`
        : `একটি পণ্য ${bnNum(cost)} টাকায় ক্রয় করে ${bnNum(pct)}% ক্ষতিতে বিক্রয় করলে বিক্রয়মূল্য কত টাকা হবে?`;
      return buildShuffledMcq(
        q,
        `${bnNum(sp)} টাকা`,
        numDistractors(sp, [25, -25, 50, -40, 30], ' টাকা'),
        `math-${idx}`,
        'লাভ ও ক্ষতি'
      );
    }
    case 2: {
      // Simple interest
      const principal = 2000 + (k % 12) * 500;
      const rate = 4 + (Math.floor(k / 12) % 6) * 2; // 4..14
      const years = 2 + (k % 4);
      const interest = (principal * rate * years) / 100;
      const q = `বার্ষিক শতকরা ${bnNum(rate)} টাকা সরল মুনাফায় ${bnNum(principal)} টাকার ${bnNum(years)} বছরের মুনাফা কত টাকা?`;
      return buildShuffledMcq(
        q,
        `${bnNum(interest)} টাকা`,
        numDistractors(interest, [120, -100, 200, -150, 80], ' টাকা'),
        `math-${idx}`,
        'সরল মুনাফা'
      );
    }
    case 3: {
      // Ratio & Sum
      const a = 2 + (k % 5);
      const b = a + 1 + (Math.floor(k / 5) % 4);
      const unit = 5 + (Math.floor(k / 3) % 12);
      const total = (a + b) * unit;
      const askLarger = k % 2 === 0;
      const ans = askLarger ? b * unit : a * unit;
      const q = `দুটি সংখ্যার অনুপাত ${bnNum(a)}:${bnNum(b)} এবং এদের যোগফল ${bnNum(total)} হলে ${
        askLarger ? 'বৃহত্তম' : 'ক্ষুদ্রতম'
      } সংখ্যাটি কত?`;
      return buildShuffledMcq(q, bnNum(ans), numDistractors(ans, [5, -5, 10, -8, 12]), `math-${idx}`, 'অনুপাত');
    }
    case 4: {
      // Age problem
      const son = 8 + (k % 10);
      const ratio = 3 + (Math.floor(k / 10) % 3); // 3, 4, 5
      const father = son * ratio;
      const future = 4 + (k % 7);
      const ans = father + future;
      const q = `বর্তমানে পিতার বয়স পুত্রের বয়সের ${bnNum(ratio)} গুণ। পুত্রের বর্তমান বয়স ${bnNum(
        son
      )} বছর হলে ${bnNum(future)} বছর পর পিতার বয়স কত হবে?`;
      return buildShuffledMcq(
        q,
        `${bnNum(ans)} বছর`,
        numDistractors(ans, [4, -4, 6, -3, 8], ' বছর'),
        `math-${idx}`,
        'বয়স বিষয়ক'
      );
    }
    case 5: {
      // Time & Work (Man-Days inverse proportion)
      const pairs: Array<[number, number, number]> = [
        [12, 15, 10],
        [15, 20, 10],
        [18, 20, 12],
        [24, 15, 18],
        [16, 25, 20],
        [20, 18, 15],
        [30, 12, 20],
        [14, 30, 21],
        [25, 16, 20],
        [36, 10, 15],
      ];
      const [m1, d1, m2Base] = pairs[k % pairs.length];
      const scale = Math.floor(k / pairs.length) + 1;
      const m1s = m1 * scale;
      const m2s = m2Base * scale;
      const ans = (m1s * d1) / m2s;
      const q = `${bnNum(m1s)} জন শ্রমিক একটি কাজ ${bnNum(d1)} দিনে করতে পারে। ওই কাজটি ${bnNum(
        m2s
      )} জন শ্রমিক কত দিনে করতে পারবে?`;
      return buildShuffledMcq(
        q,
        `${bnNum(ans)} দিনে`,
        numDistractors(ans, [2, -2, 4, -3, 5], ' দিনে'),
        `math-${idx}`,
        'কাজ ও সময়'
      );
    }
    case 6: {
      // Combined Two-Worker / Two-Pipe
      const pairs: Array<[number, number]> = [
        [10, 15],
        [12, 24],
        [20, 30],
        [15, 30],
        [18, 36],
        [24, 40],
        [14, 42],
        [20, 60],
        [12, 36],
        [30, 60],
      ];
      const [a, b] = pairs[k % pairs.length];
      const mult = Math.floor(k / pairs.length) + 1;
      const t1 = a * mult;
      const t2 = b * mult;
      const ans = (t1 * t2) / (t1 + t2);
      const isPipe = k % 2 === 1;
      const q = isPipe
        ? `একটি চৌবাচ্চা প্রথম নল দ্বারা ${bnNum(t1)} মিনিটে এবং দ্বিতীয় নল দ্বারা ${bnNum(
            t2
          )} মিনিটে পূর্ণ হয়। নল দুটি একসাথে খুলে দিলে চৌবাচ্চাটি কত মিনিটে পূর্ণ হবে?`
        : `ক একটি কাজ ${bnNum(t1)} দিনে এবং খ একা কাজটি ${bnNum(
            t2
          )} দিনে করতে পারে। তারা একত্রে কাজটি কত দিনে শেষ করতে পারবে?`;
      const unit = isPipe ? ' মিনিট' : ' দিনে';
      return buildShuffledMcq(q, `${bnNum(ans)}${unit}`, numDistractors(ans, [2, -2, 4, -1, 6], unit), `math-${idx}`, 'কাজ ও নল');
    }
    case 7: {
      // Speed / Distance
      const speed = 36 + (k % 12) * 6; // km/h
      const hours = 2 + (Math.floor(k / 12) % 5);
      const dist = speed * hours;
      const askMs = k % 3 === 0;
      if (askMs && speed % 18 === 0) {
        const realSpeed = 36 + (k % 8) * 18 + Math.floor(k / 8) * 18;
        const realMs = (realSpeed * 5) / 18;
        const qClean = `ঘণ্টায় ${bnNum(realSpeed)} কিমি বেগ প্রতি সেকেন্ডে কত মিটারের সমান?`;
        return buildShuffledMcq(
          qClean,
          `${bnNum(realMs)} মিটার`,
          numDistractors(realMs, [5, -5, 10, -4, 8], ' মিটার'),
          `math-${idx}`,
          'গতিবেগ'
        );
      }
      const q = `একটি বাস ঘণ্টায় ${bnNum(speed)} কিমি বেগে চলে। ${bnNum(hours)} ঘণ্টায় বাসটি কত কিলোমিটার পথ অতিক্রম করবে?`;
      return buildShuffledMcq(
        q,
        `${bnNum(dist)} কিমি`,
        numDistractors(dist, [12, -12, 24, -18, 30], ' কিমি'),
        `math-${idx}`,
        'দূরত্ব ও গতি'
      );
    }
    case 8: {
      // Average
      const count = 4 + (k % 5); // 4..8
      const baseAvg = 20 + k;
      const extra = 6 + (k % 4) * 2;
      const newAvg = baseAvg + extra;
      const newNum = newAvg * (count + 1) - baseAvg * count;
      const q = `${bnNum(count)}টি সংখ্যার গড় ${bnNum(baseAvg)}। নতুন একটি সংখ্যা যুক্ত করলে গড় ${bnNum(
        newAvg
      )} হয়। নতুন সংখ্যাটি কত?`;
      return buildShuffledMcq(q, bnNum(newNum), numDistractors(newNum, [4, -4, 8, -6, 10]), `math-${idx}`, 'গড়');
    }
    case 9: {
      // Algebra x + 1/x
      const a = 3 + (k % 15);
      const mode = Math.floor(k / 15) % 3;
      if (mode === 0) {
        const ans = a * a - 2;
        const q = `x + 1/x = ${bnNum(a)} হলে, x² + 1/x² এর মান কত?`;
        return buildShuffledMcq(q, bnNum(ans), numDistractors(ans, [2, 4, -2, 6]), `math-${idx}`, 'বীজগাণিতিক রাশি');
      } else if (mode === 1) {
        const ans = a * a + 2;
        const q = `x - 1/x = ${bnNum(a)} হলে, x² + 1/x² এর মান কত?`;
        return buildShuffledMcq(q, bnNum(ans), numDistractors(ans, [-2, -4, 2, 4]), `math-${idx}`, 'বীজগাণিতিক রাশি');
      } else {
        const ans = a * a * a - 3 * a;
        const q = `x + 1/x = ${bnNum(a)} হলে, x³ + 1/x³ এর মান কত?`;
        return buildShuffledMcq(q, bnNum(ans), numDistractors(ans, [3 * a, -3, 6, -6]), `math-${idx}`, 'বীজগাণিতিক রাশি');
      }
    }
    case 10: {
      // Linear equation / number problem
      const x = 12 + k;
      const mult = 2 + (k % 4);
      const add = 5 + (k % 9);
      const rhs = mult * x + add;
      const q = `কোন সংখ্যার ${bnNum(mult)} গুণের সাথে ${bnNum(add)} যোগ করলে যোগফল ${bnNum(rhs)} হয়?`;
      return buildShuffledMcq(q, bnNum(x), numDistractors(x, [2, -2, 4, -3, 5]), `math-${idx}`, 'সমীকরণ');
    }
    case 11: {
      // LCM & HCF
      const g = 3 + (k % 9);
      const f1 = 2 + (Math.floor(k / 9) % 5);
      const f2 = f1 + 1 + (k % 3);
      const num1 = g * f1;
      const num2 = g * f2;
      const l = lcm(num1, num2);
      const h = gcd(num1, num2);
      const askProduct = k % 2 === 0;
      if (askProduct) {
        const q = `দুটি সংখ্যার গ.সা.গু. ${bnNum(h)} এবং ল.সা.গু. ${bnNum(l)}। একটি সংখ্যা ${bnNum(
          num1
        )} হলে অপর সংখ্যাটি কত?`;
        return buildShuffledMcq(q, bnNum(num2), numDistractors(num2, [g, -g, 2 * g, 3]), `math-${idx}`, 'ল.সা.গু ও গ.সা.গু');
      }
      const q = `${bnNum(num1)} ও ${bnNum(num2)}-এর ল.সা.গু. কত?`;
      return buildShuffledMcq(q, bnNum(l), numDistractors(l, [h, -h, 2 * h, l]), `math-${idx}`, 'ল.সা.গু ও গ.সা.গু');
    }
    case 12: {
      // Exponents & Logarithms
      const bases = [2, 3, 4, 5, 6, 7, 8, 9, 10];
      const base = bases[k % bases.length];
      const exp = 2 + (Math.floor(k / bases.length) % 4); // 2..5
      const val = Math.pow(base, exp);
      const isLog = k % 2 === 0;
      const q = isLog
        ? `log₍${bnNum(base)}₎(${bnNum(val)}) এর মান কত?`
        : `${bnNum(base)}ˣ = ${bnNum(val)} হলে, x-এর মান কত?`;
      return buildShuffledMcq(q, bnNum(exp), numDistractors(exp, [1, -1, 2, 3]), `math-${idx}`, 'সূচক ও লগারিদম');
    }
    case 13: {
      // Arithmetic progression sum
      const n = 10 + (k % 20);
      const d = 1 + (Math.floor(k / 20) % 4);
      const a = 1 + (k % 5) * d;
      const last = a + (n - 1) * d;
      const sum = (n * (a + last)) / 2;
      const q = `${bnNum(a)} + ${bnNum(a + d)} + ${bnNum(a + 2 * d)} + ... + ${bnNum(last)} ধারাটির যোগফল কত?`;
      return buildShuffledMcq(q, bnNum(sum), numDistractors(sum, [n, -n, d * 5, -d * 5]), `math-${idx}`, 'ধারা');
    }
    case 14: {
      // Geometry: Triangle / Polygon Angles
      const mode = k % 3;
      if (mode === 0) {
        const a1 = 35 + (k % 40);
        const a2 = 40 + ((k * 3) % 45);
        const a3 = 180 - a1 - a2;
        const q = `একটি ত্রিভুজের দুটি কোণ যথাক্রমে ${bnNum(a1)}° ও ${bnNum(a2)}° হলে তৃতীয় কোণটি কত ডিগ্রি?`;
        return buildShuffledMcq(q, `${bnNum(a3)}°`, numDistractors(a3, [5, -5, 10, -10], '°'), `math-${idx}`, 'জ্যামিতি');
      } else if (mode === 1) {
        const sides = 5 + (k % 10); // 5..14
        const sumAngles = (sides - 2) * 180;
        const q = `একটি ${bnNum(sides)}-ভুজের অন্তঃকোণগুলোর সমষ্টি কত ডিগ্রি?`;
        return buildShuffledMcq(
          q,
          `${bnNum(sumAngles)}°`,
          numDistractors(sumAngles, [180, -180, 90, 360], '°'),
          `math-${idx}`,
          'জ্যামিতি'
        );
      } else {
        const angle = 20 + (k % 65);
        const isSupp = k % 2 === 0;
        const ans = isSupp ? 180 - angle : 90 - angle;
        const q = `${bnNum(angle)}° কোণের ${isSupp ? 'সম্পূরক' : 'পূরক'} কোণ কত ডিগ্রি?`;
        return buildShuffledMcq(q, `${bnNum(ans)}°`, numDistractors(ans, [10, -10, 15, 20], '°'), `math-${idx}`, 'জ্যামিতি');
      }
    }
    case 15: {
      // Mensuration: Rectangle / Square / Cube
      const mode = k % 3;
      if (mode === 0) {
        const len = 12 + (k % 25);
        const wid = 6 + (Math.floor(k / 25) % 10);
        const area = len * wid;
        const q = `একটি আয়তক্ষেত্রের দৈর্ঘ্য ${bnNum(len)} মিটার এবং প্রস্থ ${bnNum(wid)} মিটার হলে এর ক্ষেত্রফল কত বর্গমিটার?`;
        return buildShuffledMcq(
          q,
          `${bnNum(area)} বর্গমিটার`,
          numDistractors(area, [len, -wid, 2 * (len + wid), 10], ' বর্গমিটার'),
          `math-${idx}`,
          'পরিমিতি'
        );
      } else if (mode === 1) {
        const side = 5 + (k % 20);
        const perim = 4 * side;
        const area = side * side;
        const q = `একটি বর্গক্ষেত্রের পরিসীমা ${bnNum(perim)} সেমি হলে এর ক্ষেত্রফল কত বর্গসেমি?`;
        return buildShuffledMcq(
          q,
          `${bnNum(area)} বর্গসেমি`,
          numDistractors(area, [side, -side, perim, 12], ' বর্গসেমি'),
          `math-${idx}`,
          'পরিমিতি'
        );
      } else {
        const edge = 3 + (k % 12);
        const vol = edge * edge * edge;
        const q = `একটি ঘনকের এক ধারের দৈর্ঘ্য ${bnNum(edge)} সেমি হলে ঘনকটির আয়তন কত ঘনসেমি?`;
        return buildShuffledMcq(
          q,
          `${bnNum(vol)} ঘনসেমি`,
          numDistractors(vol, [edge * edge, -edge, 6 * edge * edge, 12], ' ঘনসেমি'),
          `math-${idx}`,
          'পরিমিতি'
        );
      }
    }
    case 16: {
      // Set Theory n(A U B)
      const nA = 25 + (k % 20);
      const nB = 20 + (Math.floor(k / 20) % 15);
      const inter = 5 + (k % 10);
      const union = nA + nB - inter;
      const q = `কোনো শ্রেণিতে ${bnNum(nA)} জন বাংলায়, ${bnNum(nB)} জন ইংরেজিতে এবং ${bnNum(
        inter
      )} জন উভয় বিষয়ে পাস করেছে। কমপক্ষে একটি বিষয়ে কতজন পাস করেছে?`;
      return buildShuffledMcq(q, `${bnNum(union)} জন`, numDistractors(union, [inter, -inter, 5, -5], ' জন'), `math-${idx}`, 'সেট তত্ত্ব');
    }
    default: {
      // Combinatorics / Probability / Divisibility
      const n = 5 + (k % 8);
      const r = 2 + (Math.floor(k / 8) % 3);
      let num = 1;
      let den = 1;
      for (let i = 0; i < r; i++) {
        num *= n - i;
        den *= i + 1;
      }
      const comb = num / den;
      const q = `${bnNum(n)} জন খেলোয়াড় থেকে ${bnNum(r)} জনের একটি দল কত প্রকারে গঠন করা যায়?`;
      return buildShuffledMcq(q, `${bnNum(comb)} প্রকারে`, numDistractors(comb, [2, -2, 5, -4], ' প্রকারে'), `math-${idx}`, 'বিন্যাস ও সমাবেশ');
    }
  }
}

function makeMentalItem(idx: number): CompactMcq | null {
  const type = idx % 15;
  const k = Math.floor(idx / 15);

  switch (type) {
    case 0: {
      // Number series: increasing difference
      const start = 2 + (k % 15);
      const baseStep = 2 + (Math.floor(k / 15) % 5);
      const inc = 1 + (k % 3);
      const seq = [start];
      let step = baseStep;
      for (let i = 0; i < 4; i++) {
        seq.push(seq[seq.length - 1] + step);
        step += inc;
      }
      const ans = seq[seq.length - 1] + step;
      const q = `নিচের ধারাটির পরবর্তী সংখ্যা কত? ${seq.map(bnNum).join(', ')}, ?`;
      return buildShuffledMcq(q, bnNum(ans), numDistractors(ans, [inc, -inc, 2 * inc, 3]), `iq-${idx}`, 'সংখ্যার ধারা');
    }
    case 1: {
      // Number series: square + offset or multiply + add
      const a = 2 + (k % 7);
      const mult = 2 + (Math.floor(k / 7) % 2);
      const add = 1 + (k % 5);
      const seq = [a];
      for (let i = 0; i < 3; i++) {
        seq.push(seq[seq.length - 1] * mult + add);
      }
      const ans = seq[seq.length - 1] * mult + add;
      const q = `ধারাটির শূন্যস্থানে কোন সংখ্যাটি বসবে? ${seq.map(bnNum).join(', ')}, ___`;
      return buildShuffledMcq(q, bnNum(ans), numDistractors(ans, [add, -add, mult * 2, -2]), `iq-${idx}`, 'সংখ্যার ধারা');
    }
    case 2: {
      // Letter progression series
      const startCode = k % 10; // A..J
      const step = 2 + (Math.floor(k / 10) % 3); // 2, 3, 4
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const seq = [0, 1, 2, 3].map((i) => letters[(startCode + i * step) % 26]);
      const ans = letters[(startCode + 4 * step) % 26];
      const d1 = letters[(startCode + 4 * step + 1) % 26];
      const d2 = letters[(startCode + 4 * step + 2) % 26];
      const d3 = letters[(startCode + 4 * step + 25) % 26];
      const q = `বর্ণের ধারাটি সম্পূর্ণ করুন: ${seq.join(', ')}, ?`;
      return buildShuffledMcq(q, ans, [d1, d2, d3], `iq-${idx}`, 'বর্ণের ধারা');
    }
    case 3: {
      // Word coding (A=1..Z=26 sum or letter shift)
      const words = [
        'BOOK', 'EXAM', 'PEN', 'DESK', 'LAMP', 'STAR', 'MOON', 'TREE', 'BIRD', 'FISH',
        'GOLD', 'RING', 'WIND', 'RAIN', 'FIRE', 'ROAD', 'CITY', 'HOME', 'WORK', 'TIME',
        'NOTE', 'PAGE', 'MIND', 'HERO', 'KING', 'LION', 'BEAR', 'WOLF', 'SHIP', 'BOAT',
      ];
      const word = words[k % words.length];
      const shift = Math.floor(k / words.length); // 0, 1, 2
      const valOf = (w: string) =>
        w.split('').reduce((acc, ch) => acc + (ch.charCodeAt(0) - 64 + shift), 0);
      const ans = valOf(word);
      const sample = words[(k + 1) % words.length];
      const sampleVal = valOf(sample);
      const q = `যদি কোনো সংকেতে ${sample} = ${bnNum(sampleVal)} হয়, তবে ওই একই সংকেতে ${word} = কত?`;
      return buildShuffledMcq(q, bnNum(ans), numDistractors(ans, [2, -2, 4, -3]), `iq-${idx}`, 'কোডিং-ডিকোডিং');
    }
    case 4: {
      // Clock angle
      const hour = 1 + (k % 11); // 1..11
      const mins = [10, 15, 20, 25, 30, 35, 40, 45];
      const min = mins[Math.floor(k / 11) % mins.length];
      const raw = Math.abs(30 * hour - 5.5 * min);
      const angle = Math.min(raw, 360 - raw);
      const q = `ঘড়িতে যখন ${bnNum(hour)}টা বেজে ${bnNum(min)} মিনিট বাজে, তখন ঘণ্টার কাঁটা ও মিনিটের কাঁটার মধ্যবর্তী ক্ষুদ্রতম কোণ কত ডিগ্রি?`;
      return buildShuffledMcq(
        q,
        `${bnNum(angle)}°`,
        numDistractors(angle, [5, -5, 10, 15], '°'),
        `iq-${idx}`,
        'ঘড়ির কোণ'
      );
    }
    case 5: {
      // Calendar day of week
      const daysBn = ['শনিবার', 'রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার'];
      const baseDayIdx = k % 7;
      const offset = 15 + Math.floor(k / 7) * 3 + (k % 5);
      const ansDay = daysBn[(baseDayIdx + offset) % 7];
      const q = `আজ ${daysBn[baseDayIdx]} হলে, আজ থেকে ${bnNum(offset)} দিন পর কী বার হবে?`;
      return buildShuffledMcq(
        q,
        ansDay,
        daysBn.filter((d) => d !== ansDay),
        `iq-${idx}`,
        'ক্যালেন্ডার'
      );
    }
    case 6: {
      // Direction sense (Pythagorean triples)
      const triples: Array<[number, number, number]> = [
        [3, 4, 5],
        [6, 8, 10],
        [5, 12, 13],
        [8, 15, 17],
        [9, 12, 15],
        [12, 16, 20],
        [7, 24, 25],
        [15, 20, 25],
        [10, 24, 26],
      ];
      const [a, b, c] = triples[k % triples.length];
      const scale = Math.floor(k / triples.length) + 1;
      const d1 = a * scale;
      const d2 = b * scale;
      const ans = c * scale;
      const dirs: Array<[string, string]> = [
        ['উত্তর', 'পূর্ব'],
        ['দক্ষিণ', 'পশ্চিম'],
        ['পূর্ব', 'দক্ষিণ'],
        ['পশ্চিম', 'উত্তর'],
      ];
      const [dir1, dir2] = dirs[k % dirs.length];
      const q = `একজন ব্যক্তি প্রারম্ভিক অবস্থান থেকে ${dir1} দিকে ${bnNum(d1)} কিমি গিয়ে ডানে/বামে ঘুরে ${dir2} দিকে আরও ${bnNum(
        d2
      )} কিমি গেলেন। প্রারম্ভিক স্থান থেকে তাঁর সরাসরি দূরত্ব কত কিমি?`;
      return buildShuffledMcq(
        q,
        `${bnNum(ans)} কিমি`,
        numDistractors(ans, [2, -2, 4, 1], ' কিমি'),
        `iq-${idx}`,
        'দিক নির্ণয়'
      );
    }
    case 7: {
      // Queue / Rank problem
      const fromTop = 5 + (k % 20);
      const fromBottom = 7 + (Math.floor(k / 20) * 4) + (k % 7);
      const total = fromTop + fromBottom - 1;
      const q = `একটি সারিতে আরিফের অবস্থান বাম দিক থেকে ${bnNum(fromTop)}তম এবং ডান দিক থেকে ${bnNum(
        fromBottom
      )}তম। ওই সারিতে মোট কতজন লোক আছে?`;
      return buildShuffledMcq(
        q,
        `${bnNum(total)} জন`,
        [`${bnNum(total + 1)} জন`, `${bnNum(total - 1)} জন`, `${bnNum(total + 2)} জন`],
        `iq-${idx}`,
        'ক্রম ও অবস্থান'
      );
    }
    case 8: {
      // Mirror Clock Time
      const h = 1 + (k % 10); // 1..10
      const m = 10 + (Math.floor(k / 10) % 9) * 5; // 10..50
      const mirrorH = 11 - h;
      const mirrorM = 60 - m;
      const ans = `${bnNum(mirrorH)}টা ${bnNum(mirrorM)} মিনিট`;
      const q = `আয়নায় দেখা একটি ঘড়ির সময় ${bnNum(h)}টা ${bnNum(m)} মিনিট হলে প্রকৃত সময় কত?`;
      return buildShuffledMcq(
        q,
        ans,
        [
          `${bnNum(mirrorH + 1)}টা ${bnNum(mirrorM)} মিনিট`,
          `${bnNum(mirrorH)}টা ${bnNum(Math.max(5, mirrorM - 10))} মিনিট`,
          `${bnNum(mirrorH === 1 ? 12 : mirrorH - 1)}টা ${bnNum(mirrorM)} মিনিট`,
          `${bnNum(mirrorH)}টা ${bnNum((mirrorM + 15) % 60 || 45)} মিনিট`,
        ],
        `iq-${idx}`,
        'দর্পণ প্রতিফলন'
      );
    }
    case 9: {
      // Operator substitution puzzle
      const a = 6 + (k % 12);
      const b = 3 + (Math.floor(k / 12) % 8);
      const c = 2 + (k % 5);
      // '+' means '*', '-' means '+', '*' means '-'
      const ans = a * b + c;
      const q = `যদি '+' অর্থ '×', '−' অর্থ '+' এবং '×' অর্থ '−' হয়, তবে ${bnNum(a)} + ${bnNum(b)} − ${bnNum(
        c
      )}-এর মান কত?`;
      return buildShuffledMcq(q, bnNum(ans), numDistractors(ans, [c, -c, a + b, 4]), `iq-${idx}`, 'গাণিতিক যুক্তি');
    }
    case 10: {
      // Missing number in pattern: a * b + c
      const p1 = 2 + (k % 6);
      const p2 = 3 + (Math.floor(k / 6) % 7);
      const offset = 1 + (k % 5);
      const r1 = p1 * p2 + offset;
      const q1 = p1 + 2;
      const q2 = p2 + 1;
      const r2 = q1 * q2 + offset;
      const t1 = p1 + 3;
      const t2 = p2 + 2;
      const ans = t1 * t2 + offset;
      const q = `যদি (${bnNum(p1)}, ${bnNum(p2)}) → ${bnNum(r1)} এবং (${bnNum(q1)}, ${bnNum(
        q2
      )}) → ${bnNum(r2)} হয়, তবে (${bnNum(t1)}, ${bnNum(t2)}) → কত হবে?`;
      return buildShuffledMcq(q, bnNum(ans), numDistractors(ans, [offset, -offset, 3, -3]), `iq-${idx}`, 'লুপ্ত সংখ্যা');
    }
    case 11: {
      // Verbal analogies (unique curated pairs only — never repeat with artificial tags)
      const analogies: Array<[string, string, string, string, string]> = [
        ['কলম : লেখা :: ছুরি : ?', 'কাটা', 'চামচ', 'থালা', 'রান্না'],
        ['চিকিৎসক : হাসপাতাল :: শিক্ষক : ?', 'বিদ্যালয়', 'বই', 'পরীক্ষা', 'কলম'],
        ['মাছ : জল :: পাখি : ?', 'আকাশ', 'ডানা', 'বাসা', 'ফল'],
        ['হৃদ্‌যন্ত্র : রক্ত :: ফুসফুস : ?', 'বায়ু', 'খাদ্য', 'অস্থি', 'পেশি'],
        ['বই : পৃষ্ঠা :: গাছ : ?', 'পাতা', 'মাটি', 'বন', 'মেঘ'],
        ['চাকা : গাড়ি :: পাতা : ?', 'বৃক্ষ', 'রং', 'নদী', 'বাতাস'],
        ['থার্মোমিটার : তাপমাত্রা :: ব্যারোমিটার : ?', 'বায়ুচাপ', 'বৃষ্টি', 'আর্দ্রতা', 'তাপ'],
        ['শীত : কোট :: বর্ষা : ?', 'ছাতা', 'তাপ', 'সূর্য', 'বাতাস'],
        ['চোখ : দেখা :: কান : ?', 'শোনা', 'বলা', 'হাঁটা', 'স্বাদ'],
        ['দিন : সূর্য :: রাত : ?', 'চাঁদ', 'মেঘ', 'বৃষ্টি', 'নদী'],
        ['গল্প : লেখক :: ভাস্কর্য : ?', 'ভাস্কর', 'চিত্রকর', 'গায়ক', 'অভিনেতা'],
        ['দৌড় : ক্লান্তি :: উপবাস : ?', 'ক্ষুধা', 'ঘুম', 'শক্তি', 'পানীয়'],
        ['বিদ্যুৎ : তার :: পানি : ?', 'পাইপ', 'আগুন', 'বালতি', 'বরফ'],
        ['রাজা : প্রাসাদ :: এস্কিমো : ?', 'ইগলু', 'তাঁবু', 'গুহা', 'নৌকা'],
        ['ক্ষুধা : খাদ্য :: তৃষ্ণা : ?', 'পানি', 'বাতাস', 'বিশ্রাম', 'ঘুম'],
        ['কবি : কবিতা :: দর্জি : ?', 'পোশাক', 'সুতা', 'কাঁচি', 'সেলাই'],
        ['ধান : চাল :: গম : ?', 'আটা', 'রুটি', 'চিনি', 'ভুট্টা'],
        ['টাকা : মানিব্যাগ :: বই : ?', 'ব্যাগ/আলমারি', 'খাতা', 'পেন্সিল', 'চেয়ার'],
        ['ঘণ্টা : সময় :: মিটার : ?', 'দৈর্ঘ্য', 'ভর', 'তাপ', 'শব্দ'],
        ['বাঘ : হিংস্র :: হরিণ : ?', 'ভীরু', 'দৌড়', 'মাংস', 'শিকারি'],
        ['অন্ধকার : আলো :: নীরবতা : ?', 'শব্দ', 'গান', 'রাত', 'ছায়া'],
        ['সৈন্য : সেনাবাহিনী :: নাবিক : ?', 'নৌবাহিনী', 'বিমানবাহিনী', 'পুলিশ', 'বাণিজ্য'],
        ['লবণ : সমুদ্র :: কয়লা : ?', 'খনি', 'পাহাড়', 'নদী', 'আকাশ'],
        ['বীজ : চারা :: কুঁড়ি : ?', 'ফুল', 'ফল', 'পাতা', 'শিকড়'],
        ['জ্বর : প্যারাসিটামল :: তৃষ্ণা : ?', 'জল', 'খাবার', 'বাতাস', 'রোদ'],
        ['অধ্যায় : বই :: দৃশ্য : ?', 'নাটক', 'গল্প', 'ছবি', 'গান'],
        ['ড্রাইভার : বাস :: পাইলট : ?', 'বিমান', 'ট্রেন', 'জাহাজ', 'সাইকেল'],
        ['দুধ : দই :: আঙুর : ?', 'কিশমিশ', 'আপেল', 'কমলা', 'চিনি'],
        ['নদী : বাঁধ :: যানবাহন : ?', 'ব্রেক', 'চাকা', 'সড়ক', 'ইঞ্জিন'],
        ['ভোর : সন্ধ্যা :: জন্ম : ?', 'মৃত্যু', 'শৈশব', 'যৌবন', 'জীবন'],
        ['মানচিত্র : দেশ :: সূচিপত্র : ?', 'বই', 'সংবাদপত্র', 'খাতা', 'পত্র'],
        ['পা : জুতা :: হাত : ?', 'দস্তানা', 'টুপি', 'বেল্ট', 'ঘড়ি'],
        ['আগুন : ধোঁয়া :: যুদ্ধ : ?', 'ধ্বংস', 'শান্তি', 'চুক্তি', 'ভ্রমণ'],
        ['কম্পিউটার : মাউস :: টেলিভিশন : ?', 'রিমোট', 'রেডিও', 'ক্যামেরা', 'স্পিকার'],
        ['শিশু : দোলনা :: রোগী : ?', 'শয্যা', 'ওষুধ', 'চিকিৎসক', 'রোগ'],
        ['কাঁচ : স্বচ্ছ :: কাঠ : ?', 'অস্বচ্ছ', 'নরম', 'তরল', 'গ্যাসীয়'],
        ['স্বর্ণ : অলংকার :: ময়দা : ?', 'রুটি', 'ভাত', 'ডাল', 'তেল'],
        ['ভালো : মন্দ :: উন্নতি : ?', 'অবনতি', 'সাফল্য', 'অগ্রগতি', 'সমৃদ্ধি'],
        ['সিংহ : গর্জন :: পাখি : ?', 'কিচিরমিচির', 'ডাক', 'হুমকি', 'নীরবতা'],
        ['মৌমাছি : মধু :: রেশমপোকা : ?', 'রেশম', 'তুলা', 'পাট', 'উল'],
        ['বায়ু : শ্বাস :: খাদ্য : ?', 'পুষ্টি', 'স্বাদ', 'গন্ধ', 'পান'],
        ['উকিল : আদালত :: বৈমানিক : ?', 'ককপিট', 'থানা', 'মঞ্চ', 'ল্যাব'],
        ['অণুবীক্ষণ : ক্ষুদ্র :: দূরবীক্ষণ : ?', 'দূরবর্তী', 'ভারী', 'শক্ত', 'উষ্ণ'],
        ['সূর্য : সৌরজগৎ :: নিউক্লিয়াস : ?', 'পরমাণু', 'কোষপ্রাচীর', 'পৃথিবী', 'অণু'],
        ['ব্যাটারি : টর্চ :: পেট্রোল : ?', 'ইঞ্জিন', 'চাকা', 'আয়না', 'সিট'],
      ];
      if (k >= analogies.length) return null;
      const item = analogies[k];
      return buildShuffledMcq(item[0], item[1], [item[2], item[3], item[4]], `iq-${idx}`, 'সাদৃশ্য');
    }
    case 12: {
      // Blood relations & logical puzzles (curated unique items only — no repeating tags)
      const rels: Array<[string, string, string, string, string]> = [
        ['ক হলো খ-এর ভাই। গ হলো ক-এর মা। ঘ হলো গ-এর বাবা। খ, ঘ-এর কে হয়?', 'নাতি বা নাতনি', 'ছেলে', 'ভাই', 'চাচা'],
        ['একজন পুরুষকে দেখিয়ে রিনা বলল, "তাঁর মা আমার মায়ের একমাত্র কন্যা।" পুরুষটি রিনার কে?', 'ছেলে', 'ভাই', 'মামা', 'স্বামী'],
        ['অমিত বলল, "সুমনের বাবা আমার বাবার একমাত্র ছেলে।" অমিত সুমনের কে?', 'বাবা', 'ভাই', 'দাদা', 'মামা'],
        ['রহিম করিমের ভাই, সালাম রহিমের বাবা এবং জব্বার সালামের ভাই। করিম জব্বারের কে?', 'ভাতিজা', 'চাচা', 'ছেলে', 'নাতি'],
        ['একটি ছবি দেখিয়ে তানিম বলল, "সে আমার দাদার একমাত্র ছেলের মেয়ে।" ছবিটি কার?', 'তানিমের বোন', 'তানিমের ফুফু', 'তানিমের চাচাতো বোন', 'তানিমের মা'],
        ['যদি ক, খ-এর মেয়ে হয় এবং গ, ক-এর স্বামী হয়, তবে গ, খ-এর কে?', 'জামাতা', 'ভাই', 'শ্বশুর', 'ভাগনে'],
        ['পলাশ ও আকাশ ভাই। আকাশের ছেলে নিলয়। পলাশ নিলয়ের কে হয়?', 'চাচা', 'মামা', 'দাদা', 'ভাই'],
        ['সীমা ও নীরা বোন। নীরার মা রুমার বোন হলে সীমা রুমার কে হয়?', 'ভাগনি', 'খালা', 'ভাতিজি', 'বোন'],
        ['এক ভদ্রলোক বললেন, "এই মেয়েটি আমার মায়ের নাতির স্ত্রী।" ভদ্রলোক মেয়েটির কে?', 'শ্বশুর', 'বাবা', 'স্বামী', 'দাদা'],
        ['মিনার বাবা তপুর বাবার একমাত্র ছেলে। মিনা ও তপুর সম্পর্ক কী?', 'পিতা-কন্যা বা চাচা-ভাতিজি', 'ভাই-বোন', 'মা-ছেলে', 'দাদা-নাতনি'],
        ['যদি তপুর মা মিতার একমাত্র মেয়ে হন, তবে মিতা তপুর কে হন?', 'নানি', 'দাদি', 'খালা', 'ফুফু'],
        ['সাবিনা জানালেন, "আবিরের দাদা আমার বাবার একমাত্র ছেলে।" সাবিনা আবিরের কে হন?', 'ফুফু বা বাবা', 'মা', 'খালা', 'নানি'],
        ['ক, খ-এর বোন; খ, গ-এর ভাই; গ, ঘ-এর পুত্র। ঘ, ক-এর কে হন?', 'পিতা বা মাতা', 'চাচা', 'মামা', 'দাদা'],
        ['যদি A + B অর্থ A, B-এর মা এবং A × B অর্থ A, B-এর ভাই হয়, তবে P + Q × R-এ P, R-এর কে?', 'মা', 'খালা', 'বোন', 'দাদি'],
        ['রফিকের কোনো ভাই বা বোন নেই। একটি ছবির দিকে তাকিয়ে রফিক বলল, "এই লোকটির বাবা আমার বাবার ছেলে।" ছবিটি কার?', 'রফিকের ছেলের', 'রফিকের বাবার', 'রফিকের নিজের', 'রফিকের চাচার'],
        ['পাঁচজন বন্ধু P, Q, R, S, T এক সারিতে উত্তর দিকে মুখ করে বসে আছে। Q ঠিক মাঝখানে, P বাম প্রান্তে এবং T, Q-এর ডানে বসেছে (R ডান প্রান্তে নয়)। ডান প্রান্তে কে বসেছে?', 'S', 'T', 'R', 'P'],
        ['বই : লেখক :: আইন : ?', 'আইনসভা', 'আদালত', 'বিচারক', 'অপরাধ'],
        ['যদি ‘WATER’-কে উল্টো ক্রমে লেখা হয়, তবে বাম দিক থেকে চতুর্থ অক্ষর কোনটি হবে?', 'A', 'T', 'E', 'W'],
        ['ইংরেজি বর্ণমালার B থেকে শুরু করে প্রতি ২য় বর্ণ বাদ দিলে পঞ্চম স্থানে কোন বর্ণটি আসবে?', 'J', 'I', 'H', 'K'],
        ['১০০ মিটার দৌড়ে রাফি, শাফির আগে এবং জয়, রাফির আগে শেষ করে; কিন্তু আদিল সবার আগে শেষ করে। তৃতীয় কে হয়েছে?', 'রাফি', 'শাফি', 'জয়', 'আদিল'],
      ];
      if (k >= rels.length) return null;
      const r = rels[k];
      return buildShuffledMcq(r[0], r[1], [r[2], r[3], r[4]], `iq-${idx}`, 'রক্তের সম্পর্ক ও যুক্তি');
    }
    case 13: {
      // Odd one out (numbers) — vary composite position in the prompt so it's never predictable
      const primes = [11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89];
      const p1 = primes[k % primes.length];
      const p2 = primes[(k + 1) % primes.length];
      const p3 = primes[(k + 2) % primes.length];
      const composites = [15, 21, 27, 33, 35, 39, 45, 49, 51, 55, 57, 63, 65, 69, 75, 77, 81, 85, 87, 91];
      const comp = composites[k % composites.length];
      const nums = [p1, p2, p3];
      nums.splice(k % 4, 0, comp);
      const q = `নিচের কোন সংখ্যাটি অন্য তিনটি থেকে ভিন্ন (মৌলিক/যৌগিক বিচারে)? (${nums.map(bnNum).join(', ')})`;
      return buildShuffledMcq(q, bnNum(comp), [bnNum(p1), bnNum(p2), bnNum(p3)], `iq-${idx}`, 'বেমানান নির্ণয়');
    }
    default: {
      // Handshakes / Matches / Puzzle
      const n = 5 + (k % 15);
      const handshakes = (n * (n - 1)) / 2;
      const isMatch = k % 2 === 1;
      const q = isMatch
        ? `একটি টুর্নামেন্টে ${bnNum(n)}টি দল প্রত্যেকে প্রত্যেকের সাথে একবার করে খেললে মোট কতটি ম্যাচ অনুষ্ঠিত হবে?`
        : `একটি সভায় ${bnNum(n)} জন ব্যক্তি প্রত্যেকে প্রত্যেকের সাথে একবার করে করমর্দন করলে মোট কতবার করমর্দন হবে?`;
      return buildShuffledMcq(
        q,
        `${bnNum(handshakes)}টি`,
        numDistractors(handshakes, [n, -n, 5, -3], 'টি'),
        `iq-${idx}`,
        'গাণিতিক যুক্তি পাজল'
      );
    }
  }
}

export function buildMathPool(needed = 1350): CompactMcq[] {
  const out: CompactMcq[] = [];
  const seen = new Set<string>();
  let i = 0;
  while (out.length < needed) {
    const item = makeMathItem(i++);
    if (!seen.has(item[0])) {
      seen.add(item[0]);
      out.push(item);
    }
  }
  return out;
}

export function buildMentalPool(needed = 1350): CompactMcq[] {
  const out: CompactMcq[] = [];
  const seen = new Set<string>();
  let i = 0;
  while (out.length < needed && i < needed * 4) {
    const item = makeMentalItem(i++);
    if (item && !seen.has(item[0])) {
      seen.add(item[0]);
      out.push(item);
    }
  }
  return out;
}

