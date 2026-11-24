const API_TOKEN = process.env.API_TOKEN || '01c8b9a6df9f6716249523b06cbf21f3cb459e1b03bc403a';
const BASE_URL = 'https://miamiphone.miamiplace.com.br/api/crm';

async function getLastSale() {
  try {
    const res = await fetch(BASE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_TOKEN}`
      },
      body: JSON.stringify({ op: 'mp', v: 'vendaslista', limite: 1 })
    });
    const data = await res.json();
    console.log('Última venda:', JSON.stringify(data, null, 2));
  } catch (err) {
    console.error('Erro:', err.message);
  }
}

getLastSale();