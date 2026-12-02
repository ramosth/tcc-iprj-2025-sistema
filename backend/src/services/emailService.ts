// backend > src > services > emailService.ts
// Reaproveitado da versão anterior: mesmo transporter (nodemailer + SMTP do .env)
// e mesmo envio em lote. Agora com os níveis VERDE / AMARELO / VERMELHO e o tipo
// ENERGIA. Sem SMTP no .env, o envio é só registrado no console (modo simulação).

import * as nodemailer from 'nodemailer';
import { env } from '../config/env';

export type TipoEmail = 'VERDE' | 'AMARELO' | 'VERMELHO' | 'ENERGIA';

export interface Destinatario {
  email: string;
  nome: string;
}

export interface DadosEmail {
  tipo: TipoEmail;
  assunto: string;
  mensagem: string; // pode conter {nome}, trocado pelo nome de cada destinatário
}

const CORES: Record<TipoEmail, string> = {
  VERDE: '#16a34a',
  AMARELO: '#ca8a04',
  VERMELHO: '#dc2626',
  ENERGIA: '#2563eb',
};

// Rodapé comum (P1_referencias, item d)
export const RODAPE =
  'Sistema acadêmico de monitoramento (TCC – IPRJ/UERJ). As cores deste sistema não ' +
  'correspondem aos níveis oficiais de emergência da Agência Nacional de Mineração.';

// Disclaimer pedido pelo orientador (Prof. Edgard Poiate Junior, dez. 2026):
// origem de cada dado usado no cálculo do nível, com link para o BNDMET e o OpenWeatherMap.
// Coordenadas UTM SIRGAS2000, fuso 23S. A do higrômetro foi arredondada para 100 m.
const LINK_BNDMET = 'https://api-bndmet.decea.gov.br/docs';
const LINK_OWM = 'https://openweathermap.org/';
const DISCLAIMER_PARTES = {
  inicio:
    'Disclaimer: Resultado baseado na medição do sensor em campo (higrômetro), localizado nas ' +
    'coordenadas UTM SIRGAS2000 (753.700, 7.538.500), em Nova Friburgo (RJ), nos cálculos e nos ' +
    'parâmetros do Trabalho de Conclusão de Curso de Thamires Ramos dos Santos (IPRJ/UERJ, 2026), ' +
    'com a chuva registrada no ',
  meio:
    ', na estação D6594 (Alberto Flores, Brumadinho, MG), coordenadas UTM SIRGAS2000 ' +
    '(587.715, 7.769.850), e nas previsões de tempo segundo o ',
  fim: ', para Córrego do Feijão (Brumadinho, MG), coordenadas UTM SIRGAS2000 (583.642, 7.772.460).',
};

// Versão em texto simples (clientes de e-mail sem HTML): os links vão entre parênteses
export const DISCLAIMER_TEXTO =
  DISCLAIMER_PARTES.inicio + `BNDMET (${LINK_BNDMET})` + DISCLAIMER_PARTES.meio +
  `OpenWeatherMap (${LINK_OWM})` + DISCLAIMER_PARTES.fim;

export class EmailService {
  private static transporter: nodemailer.Transporter | null = null;

  static init() {
    if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
      console.warn('⚠️  SMTP não configurado: e-mails serão apenas registrados no console.');
      return;
    }
    this.transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      pool: true,
      maxConnections: 5,
      rateLimit: 10, // no máximo 10 e-mails por segundo
    });
  }

  static async verificarConexao(): Promise<boolean> {
    if (!this.transporter) return false;
    try {
      await this.transporter.verify();
      return true;
    } catch (erro: any) {
      console.error('❌ Falha ao conectar no SMTP:', erro.message);
      return false;
    }
  }

  static async enviarAlerta(dest: Destinatario, dados: DadosEmail): Promise<boolean> {
    const texto = dados.mensagem.split('{nome}').join(dest.nome) + '\n\n' + RODAPE;
    const textoSimples = texto + '\n\n' + DISCLAIMER_TEXTO;

    if (!this.transporter) {
      console.log(`📧 [SIMULADO] ${dados.assunto} -> ${dest.email}`);
      return true;
    }

    try {
      await this.transporter.sendMail({
        from: `"Monitoramento de Barragem" <${env.SMTP_USER}>`,
        to: dest.email,
        subject: dados.assunto,
        text: textoSimples,
        html: this.gerarHtml(dados.tipo, dados.assunto, texto),
        priority: dados.tipo === 'VERMELHO' ? 'high' : 'normal',
      });
      console.log(`📧 ${dados.assunto} -> ${dest.email}`);
      return true;
    } catch (erro: any) {
      console.error(`❌ Falha ao enviar para ${dest.email}:`, erro.message);
      return false;
    }
  }

  // Envia em grupos de 5 para não sobrecarregar o SMTP
  static async enviarLote(destinatarios: Destinatario[], dados: DadosEmail) {
    let enviados = 0;
    let falhas = 0;
    const tamanhoGrupo = 5;

    for (let i = 0; i < destinatarios.length; i += tamanhoGrupo) {
      const grupo = destinatarios.slice(i, i + tamanhoGrupo);
      const resultados = await Promise.all(grupo.map((d) => this.enviarAlerta(d, dados)));
      resultados.forEach((ok) => (ok ? enviados++ : falhas++));
    }

    return { destinatarios: destinatarios.length, enviados, falhas };
  }

  static async fechar() {
    this.transporter?.close();
  }

  private static escapar(texto: string): string {
    return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  private static gerarHtml(tipo: TipoEmail, assunto: string, texto: string): string {
    return `
<div style="font-family:Arial,sans-serif;max-width:720px;margin:0 auto;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden">
  <div style="background:${CORES[tipo]};color:#fff;padding:16px 20px;font-size:18px;font-weight:bold">
    ${this.escapar(assunto)}
  </div>
  <div style="padding:20px;color:#111827;line-height:1.5">
    ${this.escapar(texto).replace(/\n/g, '<br>')}
  </div>
  <div style="padding:0 20px 20px;color:#4b5563;font-size:12px;line-height:1.5">
    ${this.disclaimerHtml()}
  </div>
</div>`;
  }

  // Disclaimer com os nomes BNDMET e OpenWeatherMap como links
  private static disclaimerHtml(): string {
    const link = (url: string, nome: string) =>
      `<a href="${url}" style="color:#2563eb">${nome}</a>`;
    return (
      this.escapar(DISCLAIMER_PARTES.inicio) + link(LINK_BNDMET, 'BNDMET') +
      this.escapar(DISCLAIMER_PARTES.meio) + link(LINK_OWM, 'OpenWeatherMap') +
      this.escapar(DISCLAIMER_PARTES.fim)
    );
  }
}
