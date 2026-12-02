// backend > scripts > enviar-email-disclaimer.ts
// Envia UM e-mail de alerta de nível VERMELHO, com o disclaimer, para conferir o
// layout no Gmail. Usa a mesma mensagem-modelo e os mesmos valores da leitura de
// 04/10/2026, 12:25 (S = 0,94; P72 = 120,0 mm) usada no envio da Figura do TCC.
// Não precisa do banco, do frontend nem do dispositivo: só do SMTP do .env.
//
// Uso:  npx ts-node --transpile-only scripts/enviar-email-disclaimer.ts seu@email.com "Seu nome"

import { EmailService } from '../src/services/emailService';
import { MODELOS } from '../src/services/eventosService';

async function main() {
  const email = process.argv[2];
  const nome = process.argv[3] || 'Thamires';
  if (!email) {
    console.error('Informe o e-mail de destino. Ex.: npx ts-node --transpile-only scripts/enviar-email-disclaimer.ts seu@email.com "Thamires"');
    process.exit(1);
  }

  const modelo = MODELOS.VERMELHO;
  const mensagem = modelo.mensagem
    .split('{data_hora}').join('04/10/2026, 12:25')
    .split('{S}').join('0,94')
    .split('{P72}').join('120,0 mm');

  EmailService.init();
  const ok = await EmailService.enviarAlerta({ email, nome }, { tipo: 'VERMELHO', assunto: modelo.assunto, mensagem });
  await EmailService.fechar();
  console.log(ok ? `✅ E-mail enviado para ${email}` : '❌ O envio falhou (veja a mensagem acima).');
  process.exit(ok ? 0 : 1);
}

main();
