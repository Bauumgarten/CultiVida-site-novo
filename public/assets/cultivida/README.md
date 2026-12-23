# Recortes Públicos de Vitrine (`public/assets/cultivida/`)

Somente ativos estáticos de catálogo da marca ficam neste diretório público.
**ATENÇÃO (AppSec):** Uploads de clientes, comprovantes e notas fiscais **jamais** são gravados em `public/`; todo arquivo enviado por usuários vai para o cofre privado `.private-storage/` (ou bucket S3/R2/GCS privado) e só é entregue via URL pré-assinada HMAC-SHA256 de 120s.
