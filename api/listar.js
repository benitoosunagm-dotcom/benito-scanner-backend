// api/listar.js
// Devuelve los escaneos guardados en la tabla "escaneos", con una URL firmada
// (temporal) para poder mostrar cada imagen desde el bucket privado "escaneos".

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Método no permitido. Usa GET.' });
    return;
  }

  try {
    const limiteSolicitado = parseInt(req.query.limit, 10);
    const limite = Number.isFinite(limiteSolicitado)
      ? Math.min(Math.max(limiteSolicitado, 1), 100)
      : 30;

    const { data: escaneos, error: errorTabla } = await supabase
      .from('escaneos')
      .select('id, archivo, fecha')
      .order('fecha', { ascending: false })
      .limit(limite);

    if (errorTabla) {
      res.status(500).json({ error: 'Error consultando escaneos.', detalle: errorTabla.message });
      return;
    }

    if (!escaneos || escaneos.length === 0) {
      res.status(200).json({ ok: true, escaneos: [] });
      return;
    }

    const nombresArchivos = escaneos.map((e) => e.archivo);

    const { data: urlsFirmadas, error: errorUrls } = await supabase.storage
      .from('escaneos')
      .createSignedUrls(nombresArchivos, 3600); // válidas por 1 hora

    if (errorUrls) {
      res.status(500).json({ error: 'Error generando URLs de las imágenes.', detalle: errorUrls.message });
      return;
    }

    const resultado = escaneos.map((escaneo, i) => ({
      id: escaneo.id,
      archivo: escaneo.archivo,
      fecha: escaneo.fecha,
      url: urlsFirmadas[i] && !urlsFirmadas[i].error ? urlsFirmadas[i].signedUrl : null,
    }));

    res.status(200).json({ ok: true, escaneos: resultado });
  } catch (err) {
    res.status(500).json({ error: 'Error inesperado en el servidor.', detalle: err.message });
  }
};
