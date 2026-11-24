const { Client } = require('pg');
require('dotenv').config({ path: '.env.segredos' });

const url = `postgresql://postgres:${process.env.SUPABASE_DB_PASSWORD}@xansyjwvtigmwanmnncf.supabase.co:6543/postgres?pgbouncer=true`;
const client = new Client({ connectionString: url });

client.connect()
  .then(() => client.query(`
    SELECT v.id, v.cliente, v.vendedor, v.total, v.valor_cliente, v.data, v.status, v.tipo, v.canal, v.entrega
    FROM public.vendas v
    ORDER BY v.data DESC
    LIMIT 1
  `))
  .then(res => {
    console.log('Última venda:', JSON.stringify(res.rows[0], null, 2));
    client.end();
  })
  .catch(err => {
    console.error('Erro:', err);
    client.end();
  });