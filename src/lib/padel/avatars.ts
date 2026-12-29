import { compressSource } from "./image";

const NAMES = ["Facu", "Mica", "Juani", "Sofi", "Tomi", "Cata", "Nico", "Luli", "Agus", "Valen"];

function hash(value: string) {
  let h = 0;
  for (let i = 0; i < value.length; i += 1) h = (h * 31 + value.charCodeAt(i)) >>> 0;
  return h;
}

export function makeAvatar(name: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const n = hash(name);
  const grounds = ["#102019", "#0c2430", "#241c08", "#14240c"];
  const inks = ["#d6ff3f", "#7fd4ff", "#f5c451", "#f4f7f2"];
  ctx.fillStyle = grounds[n % grounds.length] ?? "#102019";
  ctx.fillRect(0, 0, 320, 320);
  ctx.strokeStyle = inks[n % inks.length] ?? "#d6ff3f";
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(160, 168, 108, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(40, 70 + (n % 40));
  ctx.quadraticCurveTo(160, 150, 280, 60 + (n % 30));
  ctx.stroke();
  ctx.fillStyle = inks[(n + 1) % inks.length] ?? "#f4f7f2";
  ctx.font = "800 108px Barlow Condensed, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name.slice(0, 2).toUpperCase(), 160, 176);
  return compressSource(canvas, 320, 320);
}

export function testRoster() {
  return NAMES.map((name) => ({ name, photo: makeAvatar(name) }));
}
