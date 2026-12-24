// index.html の収集ルールから、通知つきカレンダーファイルを作る
// 使い方： node tools/make-ics.mjs [開始日 YYYY-MM-DD]   （省略時は明日から）
// COL・EXCEPTIONS・FY_END を直したら、これを実行し直す
import fs from "node:fs";
process.env.TZ = "Asia/Tokyo";
const root = new URL("../", import.meta.url);
const html = fs.readFileSync(new URL("index.html", root), "utf8");
const js = html.slice(html.indexOf("const COL = {"), html.indexOf("const PLACES"))
  + html.slice(html.indexOf('const DOW ='), html.indexOf("/* 実際に出せる区分"));
const { COL, EXCEPTIONS, FY_END, dayInfo, addDays, ymd } =
  new Function(js + "return {COL,EXCEPTIONS,FY_END,dayInfo,addDays,ymd}")();

const start = process.argv[2] ? new Date(process.argv[2] + "T00:00:00") : addDays(new Date(), 1);
const utc = d => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
const esc = s => s.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\n/g, "\\n");
const fold = line => { // 75バイトで折り返す（文字の途中では切らない）
  let out = "", n = 0;
  for (const ch of line) { const b = Buffer.byteLength(ch); if (n + b > 73) { out += "\r\n "; n = 1; } out += ch; n += b; }
  return out;
};
const MODES = [
  { file: "gomi-yoru.ics", id: "yoru", shift: -1, h: 20, word: "あした" },
  { file: "gomi-asa.ics",  id: "asa",  shift: 0,  h: 7,  word: "きょう" },
];
for (const m of MODES) {
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//gominavi//showa2//JA", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:ごみの日（昭和地区2）"];
  let n = 0;
  for (let d = start; ymd(d) <= FY_END; d = addDays(d, 1)) {
    const { keys, ex } = dayInfo(d);
    if (!keys.length || (ex && ex.type === "off")) continue;
    const c = COL[keys[0]];
    const at = addDays(d, m.shift); at.setHours(m.h);
    const title = ex ? `${m.word}の${c.name}は要確認` : `${m.word}は ${c.name}`;
    const desc = ex ? ex.note : `${c.also}\n朝8時30分までに`;
    L.push("BEGIN:VEVENT", `UID:${ymd(d)}-${m.id}@fukuchiyama-gomi`, `DTSTAMP:${utc(new Date())}`,
      `DTSTART:${utc(at)}`, `DTEND:${utc(new Date(+at + 15 * 60000))}`, `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(desc)}`,
      "TRANSP:TRANSPARENT", "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:PT0S", `DESCRIPTION:${esc(title)}`, "END:VALARM", "END:VEVENT");
    n++;
  }
  L.push("END:VCALENDAR");
  fs.writeFileSync(new URL("calendar/" + m.file, root), L.map(fold).join("\r\n") + "\r\n");
  console.log(m.file, n + "件");
}
