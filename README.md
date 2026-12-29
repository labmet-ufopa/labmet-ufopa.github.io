# LabMet UFOPA

Site do Laboratório de Instrumentação Meteorológica Multidisciplinar (LabMet) da Universidade Federal do Oeste do Pará, em Santarém (PA).

Publicado em <https://labmet-ufopa.github.io/> pelo GitHub Pages. A cada alteração na branch `main`, o workflow `.github/workflows/site.yml` monta e publica o site.

## Páginas

| Arquivo | Conteúdo |
| --- | --- |
| `index.html` | Apresentação, projetos em andamento e notícias |
| `carbonara.html` | Projeto CarbonARA-Brazil |
| `radiossondas.html` | Projeto de rastreamento de radiossondas |
| `previsao.html` | Mapas da previsão do tempo (WRF) e, na seção Química, de partículas e gases (WRF-Chem), atualizados todo dia |
| `produtos.html` | Ferramentas desenvolvidas no laboratório |
| `publicacoes.html` | Artigos dos professores, lidos de `data/publicacoes.json` |
| `equipe.html` | Professores do laboratório, colaboradores e estudantes |
| `contato.html` | Endereço e contatos |

Os estilos ficam em `assets/css/style.css` e as imagens em `assets/img/`.

Os links para o CSS e os scripts terminam com `?v=` e uma data (por exemplo, `style.css?v=20260929c`). Ao alterar `style.css` ou um arquivo em `assets/js/`, troque esse valor em todas as páginas, inclusive as de `en/`. Assim os navegadores baixam a versão nova, em vez de usar a antiga guardada em cache junto com o HTML novo.

## Versão em inglês

O português é o idioma principal. A versão em inglês fica em `en/`, com os mesmos nomes de arquivo (`en/index.html`, `en/carbonara.html` etc.). O seletor com as bandeiras, no canto superior direito, leva à mesma página no outro idioma.

Ao mudar o texto de uma página, atualize também a página correspondente em `en/`. Nas páginas em inglês, os caminhos para `assets/` e `data/` começam com `../`.

## Como editar

O site é HTML estático, sem etapa de build. O cabeçalho e o rodapé se repetem em cada página, então uma mudança no menu precisa ser feita em todos os arquivos `.html`.

Para ver localmente:

```sh
python3 -m http.server 8000
```

Depois abra <http://localhost:8000>.

Para incluir uma notícia, copie um item `<li>` da lista `noticias` em `index.html` e troque a data, o link e o título.

## Previsão do WRF e do WRF-Chem

Os mapas não ficam no repositório. São dois pacotes no FTP do laboratório:

| Pacote no FTP | Modelo | Pasta no site | Em `previsao.html` |
| --- | --- | --- | --- |
| `site/rodada.json` + `site/previsao.tar` | WRF CarbonARA (tempo) | `previsao-dados/` | áreas e seções de tempo |
| `site/quimica.json` + `site/quimica.tar` | WRF-Chem GOCART (química) | `quimica-dados/` | seção Química |

Quando um pacote fica pronto, o servidor do laboratório dispara o workflow `.github/workflows/site.yml` (script `publica_site.py`, com uma chave do GitHub que vence em 25/12/2027). O agendamento do próprio workflow é só reserva: o GitHub costuma rodá-lo de poucas em poucas horas, não a cada 15 minutos. O workflow baixa os pacotes novos com `scripts/baixa_previsao.py <pasta> previsao|quimica` e publica o site com eles. Se o FTP estiver fora do ar, continua no site a previsão anterior.

Tudo fica numa página só, com `assets/js/previsao.js`. O `data-base` do elemento `#previsao` é a fonte principal (tempo); o fieldset com `data-fonte="quimica-dados/"` traz as variáveis de química, e o label de área com o mesmo `data-fonte` é a área delas. Ao escolher uma variável de outra fonte, o visualizador troca a área e mantém o horário. Se um pacote faltar, só a sua seção some. `data-area` e `data-variavel` escolhem o mapa inicial. A data da rodada aparece em UTC, como no nome da pasta do FTP: a rodada `2026122900` começa às 21h do dia 28 em Santarém.

O acesso ao FTP fica nos segredos do repositório (Settings > Secrets and variables > Actions), nunca nos arquivos:

| Segredo | Conteúdo |
| --- | --- |
| `FTP_SERVIDOR` | Endereço do servidor FTP |
| `FTP_USUARIO` | Conta só de leitura |
| `FTP_SENHA` | Senha da conta |

Em Settings > Pages, a opção Source precisa estar em "GitHub Actions". O script só envia a senha se o certificado do servidor for o esperado; se ele for trocado, atualize `CERTIFICADO` em `scripts/baixa_previsao.py`.

O GitHub desativa workflows agendados após 60 dias sem alterações no repositório. Se a previsão parar de atualizar, reative em Actions > Site e previsão > Enable workflow.

Para ver a página localmente com mapas, extraia `previsao.tar` em `previsao-dados/` e `quimica.tar` em `quimica-dados/`.

## Publicações

A lista vem da base aberta [OpenAlex](https://openalex.org/) e da [Plataforma Lattes](https://lattes.cnpq.br/). Para atualizar:

```sh
python3 scripts/atualizar_publicacoes.py
```

O script grava `data/publicacoes.json`. No início dele ficam a lista de professores, o ano inicial e os DOIs excluídos (artigos fora dos temas do laboratório, duplicados ou retratados). Para incluir um professor, acrescente o identificador de autor dele na OpenAlex ou o número do currículo Lattes. Com o Lattes, a lista de artigos vem do próprio currículo e a OpenAlex só completa os dados de cada artigo pelo DOI, o que evita confundir homônimos.

## Fotos

As imagens ficam em `assets/img/fotos/` e o crédito aparece na legenda de cada uma.

- Arquivos sem prefixo: Assessoria de Comunicação da Ufopa, publicados nas notícias do portal da universidade.
- `assets/img/equipe/`: retratos do portal público do SIGAA/Ufopa e da página pessoal do professor.
- Arquivos com prefixo `esa-`: página do projeto CarbonARA no portal de clima da Agência Espacial Europeia. Os termos de uso do portal pedem autorização por escrito para reprodução, então o uso aqui deve ser confirmado com a coordenação do projeto.

## Fontes das informações

- [Relação de laboratórios do IEG](https://ieg.ufopa.edu.br/ieg/laboratorios-2/)
- [Projetos de pesquisa no SIGAA/Ufopa](https://sigaa.ufopa.edu.br/sigaa/public/pesquisa/consulta_projetos.jsf), projeto PIIE970-2023
- [CarbonARA na Agência Espacial Europeia](https://climate.esa.int/en/supporting-the-paris-agreement/CarbonARA/)
- [Notícias da Ufopa](https://www.ufopa.edu.br/ufopa/comunica/noticias/) sobre o CarbonARA-Brazil
