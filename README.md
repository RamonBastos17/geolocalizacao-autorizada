# Sistema de geolocalização com consentimento

## O que faz
- Painel administrativo protegido por senha.
- Gera links individuais, de uso único, que expiram em 24 horas.
- A página informa a finalidade e exige ação explícita da pessoa.
- O navegador também precisa conceder permissão de GPS.
- Armazena latitude, longitude, precisão e horário; mostra os pontos no mapa.
- Permite excluir registros.

## Requisitos
Node.js 20 ou superior e uma hospedagem que ofereça HTTPS e armazenamento persistente.

## Instalação
1. Extraia o ZIP no computador/servidor.
2. Execute `npm install`.
3. Copie `.env.example` para `.env`.
4. Defina `ADMIN_PASSWORD` com uma senha forte, `SESSION_SECRET` com uma chave aleatória longa e `BASE_URL` com o endereço HTTPS público.
5. Execute `npm start`.
6. Acesse o domínio para entrar no painel.

Para gerar uma chave de sessão, use um gerador criptograficamente seguro. Não compartilhe o arquivo `.env`.

## Importante
- Geolocalização no navegador exige HTTPS (exceto localhost).
- O link não contorna permissões do aparelho e não funciona escondido.
- O sistema foi projetado para compartilhamento voluntário, não para rastreamento secreto ou contínuo.
- Antes de usar em produção, configure armazenamento persistente, backup, política de retenção, HTTPS, monitoramento e um armazenamento de sessões adequado à hospedagem. O armazenamento de sessão padrão do Express não é recomendado para produção.
- Os dados de localização são pessoais. Informe claramente a finalidade, limite o acesso e apague os registros quando não forem mais necessários.
- O mapa usa tiles do OpenStreetMap e Leaflet via CDN; o uso está sujeito às políticas desses serviços.
