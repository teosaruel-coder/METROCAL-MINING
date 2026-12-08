# MetroCal - Aplicativo de Metrologia e Calibração

Aplicativo web progressivo (PWA) voltado para empresas de mineração, focado em calibração de equipamentos de medição (pHmetros, densímetros, turbidímetros, medidores de pressão, balanças integradoras, etc.).

## Características

- Cadastro de equipamentos
- Processo de calibração com **4 repetições ANTES** e **4 repetições DEPOIS** do ajuste
- Cálculo completo de incerteza conforme **GUM / ISO 17025**:
  - Tipo A: \( u_A = s / \sqrt{n} \)
  - Tipo B: resoluções (retangular a/√3), certificados de padrões (U/k), etc.
  - Combinação: \( u_c = \sqrt{\sum u_i^2} \)
  - Expandida: \( U = k \times u_c \) com **k = 2** (~95%)
- Geração automática de **Certificado de Calibração em PDF**
- Armazenamento local (localStorage) – funciona offline
- Interface responsiva otimizada para celular
- Histórico de calibrações

## Como usar

1. Abra o arquivo `index.html` em qualquer navegador moderno (Chrome, Edge, Safari, Firefox).
2. No celular, acesse via servidor local ou hospede os arquivos.
3. Para instalar como app: no Chrome Android, menu → "Adicionar à tela inicial".

## Estrutura

```
metrologia-app/
├── index.html
├── css/styles.css
├── js/app.js
└── manifest.json
```

## Notas Técnicas

- O cálculo de incerteza é genérico e robusto. Fontes Tipo B são configuráveis por calibração.
- Resolução do instrumento é automaticamente considerada se cadastrada.
- Os PDFs incluem tabela de resultados, orçamento de incerteza resumido e declaração de conformidade ao GUM.
- Dados ficam apenas no dispositivo (privacidade total).

## Próximos passos sugeridos

- Integração com backend (Firebase/Supabase) para sincronização multi-usuário
- Assinatura digital
- Módulos específicos por tipo de instrumento (correções de temperatura, etc.)
- Empacotamento nativo com Capacitor/Cordova para publicar na Play Store

Desenvolvido para uso em campo em operações de mineração.
