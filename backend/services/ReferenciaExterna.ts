import type {
    SistemaExterno,
  } from '../generated/client.js';
  
  /**
   * A7 — validação de número externo pertence à aplicação.
   *
   * As expressões abaixo são o catálogo inicial do ArquipChat.
   * Se o Arquivo usar uma variação institucional diferente,
   * altere SOMENTE este arquivo: frontend e criação de ticket
   * continuam usando o mesmo sistemaExterno do Assunto.
   */
  const CONFIGURACAO_REFERENCIA: Record<
    SistemaExterno,
    {
      rotulo: string;
      placeholder: string;
      exemplo?: string;
      regex?: RegExp;
      mensagemFormato?: string;
    }
  > = {
    SEI: {
      rotulo: 'Processo SEI',
      placeholder:
        'Ex.: 6013.2026/0001234-5',
      exemplo:
        '6013.2026/0001234-5',
      regex:
        /^\d{4}\.\d{4}\/\d{7}-\d$/,
      mensagemFormato:
        'Informe o processo SEI no formato 0000.0000/0000000-0.',
    },
  
    SIMPROC: {
      rotulo: 'Processo SIMPROC',
      placeholder:
        'Ex.: 2026-0.123.456-7',
      exemplo:
        '2026-0.123.456-7',
      regex:
        /^\d{4}-\d\.\d{3}\.\d{3}-\d$/,
      mensagemFormato:
        'Informe o processo SIMPROC no formato 0000-0.000.000-0.',
    },
  
    CAC: {
      rotulo: 'Referência CAC',
      placeholder:
        'Informe o identificador CAC',
    },
  
    SIP: {
      rotulo: 'Referência SIP',
      placeholder:
        'Informe o identificador SIP',
    },
  
    DIARIO_OFICIAL: {
      rotulo:
        'Referência do Diário Oficial',
      placeholder:
        'Informe a referência da publicação',
    },
  };
  
  export function obterConfiguracaoReferencia(
    sistema: SistemaExterno
  ) {
    return CONFIGURACAO_REFERENCIA[
      sistema
    ];
  }
  
  export function validarNumeroExterno(
    sistema: SistemaExterno,
    numeroExterno: string
  ):
    | {
        ok: true;
        numeroExterno: string;
      }
    | {
        ok: false;
        erro: string;
      } {
    const valor =
      numeroExterno.trim();
  
    if (!valor) {
      return {
        ok: false,
        erro:
          'A referência externa é obrigatória para este assunto.',
      };
    }
  
    if (valor.length > 100) {
      return {
        ok: false,
        erro:
          'A referência externa deve ter no máximo 100 caracteres.',
      };
    }
  
    const config =
      obterConfiguracaoReferencia(
        sistema
      );
  
    if (
      config.regex &&
      !config.regex.test(valor)
    ) {
      return {
        ok: false,
        erro:
          config.mensagemFormato ??
          'Formato de referência externa inválido.',
      };
    }
  
    return {
      ok: true,
      numeroExterno:
        valor,
    };
  }
  
  export function catalogoReferencias() {
    return Object.fromEntries(
      Object.entries(
        CONFIGURACAO_REFERENCIA
      ).map(
        ([
          sistema,
          config,
        ]) => [
          sistema,
          {
            rotulo:
              config.rotulo,
            placeholder:
              config.placeholder,
            exemplo:
              config.exemplo ??
              null,
            mensagemFormato:
              config.mensagemFormato ??
              null,
          },
        ]
      )
    );
  }
  