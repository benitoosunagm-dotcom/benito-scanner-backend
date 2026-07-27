// api/guardar.js
// Recibe una imagen desde la app móvil, la sube al bucket "escaneos" de Supabase Storage
// y guarda un registro en la tabla "escaneos".

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Vercel: desactivamos el bodyParser por defecto para poder leer el archivo "crudo"
module.exports.config = {
  api: {
    bodyParser: false,
  },
};

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

module.exports = async function handler(req, res) {
  // CORS: permite que tu app en Netlify llame a esta API
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Nombre-Archivo');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método no permitido. Usa POST.' });
    return;
  }

  try {
    const buffer = await readRawBody(req);

    if (!buffer || buffer.length === 0) {
      res.status(400).json({ error: 'No se recibió ninguna imagen.' });
      return;
    }

    const contentType = req.headers['content-type'] || 'image/jpeg';
    const extension = contentType.includes('png') ? 'png' : 'jpg';
    const nombreArchivo = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;

    // 1. Subir la imagen al bucket "escaneos"
    const { error: errorStorage } = await supabase.storage
      .from('escaneos')
      .upload(nombreArchivo, buffer, {
        contentType,
        upsert: false,
      });

    if (errorStorage) {
      console.error('Error subiendo a Storage:', errorStorage);
      res.status(500).json({ error: 'Error guardando la imagen.', detalle: errorStorage.message });
      return;
    }

    // 2. Guardar el registro en la tabla "escaneos"
    const { data, error: errorTabla } = await supabase
      .from('escaneos')
      .insert({ archivo: nombreArchivo })
      .select()
      .single();

    if (errorTabla) {
      console.error('Error guardando en la tabla:', errorTabla);
      res.status(500).json({ error: 'Error guardando el registro.', detalle: errorTabla.message });
      return;
    }

    res.status(200).json({ ok: true, escaneo: data });
  } catch (err) {
    console.error('Error inesperado:', err);
    res.status(500).json({ error: 'Error inesperado en el servidor.', detalle: err.message });
  }
};
