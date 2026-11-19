// Gera o par de chaves das notificações (VAPID). Rode uma vez: node scripts/gerar-vapid.js
// e coloque os dois valores na Vercel como VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY.
const crypto = require("crypto");
const b64u = b => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const { privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const j = privateKey.export({ format: "jwk" });
const pub = Buffer.concat([Buffer.from([4]), Buffer.from(j.x, "base64"), Buffer.from(j.y, "base64")]);
console.log("VAPID_PUBLIC_KEY=" + b64u(pub));
console.log("VAPID_PRIVATE_KEY=" + j.d);
