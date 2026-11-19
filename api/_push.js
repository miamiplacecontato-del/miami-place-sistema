// Web Push (notificação no iPhone com o app fechado), sem bibliotecas: VAPID (RFC 8292) + criptografia aes128gcm (RFC 8291).
// Chaves nas variáveis VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (gere com: node scripts/gerar-vapid.js).
const crypto = require("crypto");

const b64u = buf => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = s => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");
const hmac = (key, data) => crypto.createHmac("sha256", key).update(data).digest();

function vapidKeys() {
  const pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  return pub && priv ? { pub, priv } : null;
}

// Assinatura que prova ao servidor da Apple/Google que a notificação vem deste app
function vapidHeader(endpoint, keys) {
  const aud = new URL(endpoint).origin;
  const enc = o => b64u(JSON.stringify(o));
  const unsigned = enc({ typ: "JWT", alg: "ES256" }) + "." + enc({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: process.env.VAPID_SUBJECT || "https://gerencia-sucesso.vercel.app" });
  const raw = unb64u(keys.pub);
  const key = crypto.createPrivateKey({ key: { kty: "EC", crv: "P-256", d: keys.priv, x: b64u(raw.subarray(1, 33)), y: b64u(raw.subarray(33, 65)) }, format: "jwk" });
  const sig = crypto.sign("sha256", Buffer.from(unsigned), { key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${unsigned}.${b64u(sig)}, k=${keys.pub}`;
}

// Criptografa a mensagem para o aparelho (só ele consegue abrir)
function encrypt(sub, payload) {
  const uaPub = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const ecdh = crypto.createECDH("prime256v1"); ecdh.generateKeys();
  const asPub = ecdh.getPublicKey(), secret = ecdh.computeSecret(uaPub);
  const salt = crypto.randomBytes(16);
  const prkKey = hmac(auth, secret);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from("WebPush: info\0"), uaPub, asPub, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])])).subarray(0, 12);
  const c = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21); salt.copy(head, 0); head.writeUInt32BE(4096, 16); head[20] = asPub.length;
  return Buffer.concat([head, asPub, body]);
}

// Envia uma notificação. Devolve o status HTTP (201 = entregue; 404/410 = aparelho saiu, apagar a inscrição)
async function sendPush(sub, data) {
  const keys = vapidKeys();
  if (!keys) throw new Error("VAPID não configurado");
  const r = await fetch(sub.endpoint, {
    method: "POST",
    headers: { Authorization: vapidHeader(sub.endpoint, keys), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high" },
    body: encrypt(sub, JSON.stringify(data))
  });
  return r.status;
}

module.exports = { sendPush, vapidKeys, encrypt, b64u, unb64u };
