#!/usr/bin/env python3
"""Busca na OpenAlex e no Lattes os artigos dos professores do laboratório.

Grava o resultado em data/publicacoes.json, que a página publicacoes.html lê.

Para quem tem o número do Lattes na lista de professores, a relação de artigos
vem do currículo Lattes e a OpenAlex só completa os dados de cada artigo pelo
DOI (autores, revista, citações e acesso aberto). Isso evita misturar
homônimos, que a OpenAlex confunde com frequência em nomes comuns.

Uso:
    python3 scripts/atualizar_publicacoes.py

Só usa a biblioteca padrão do Python.
"""
import json
import os
import re
import ssl
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import date

API = "https://api.openalex.org/works"
LATTES = "https://busca-cv-lattes-api.cnpq.br/busca-textual-api/v1/busca-curriculo/cv"
CONTATO = "labmet-ufopa@users.noreply.github.com"
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "data", "publicacoes.json")

ANO_INICIAL = 2013

# A OpenAlex divide a produção de uma mesma pessoa em vários perfis e, às
# vezes, mistura homônimos. Por isso cada professor tem uma lista de perfis
# e um padrão que o nome, como aparece no artigo, precisa atender.
# Com "lattes", a lista de artigos vem do currículo Lattes (veja o início).
PROFESSORES = [
    {
        "nome": "Julio Tota",
        "perfis": ["A5107225494", "A5107247453", "A5046440248", "A5073205744",
                   "A5010771375", "A5143401118", "A5140865608"],
        "padrao": r"^(j(\.|[uú]lio)?\b.*t[oó]ta|t[oó]ta.*,\s*j)",
        "padrao_extra": r"^julio t\. silva$",
    },
    {
        "nome": "Antonio Marcos Andrade",
        "perfis": ["A5068434340"],
        "padrao": r"ant[oô]nio.*andrade|andrade.*,\s*a|^a\..*andrade",
        "padrao_extra": None,
    },
    {
        "nome": "Helvecio Neto",
        "perfis": ["A5052835164", "A5005219507"],
        "padrao": r"helv[eé]cio|^h\..*neto",
        "padrao_extra": None,
    },
    {
        "nome": "Rodrigo da Silva",
        "lattes": "9990287494145760",
        "perfis": [],
        "padrao": r"rodrigo.*silva|^r\.?\s*(d\.?\s*|da\s+)?silva$|silva,\s*r\b",
        "padrao_extra": None,
    },
]

# Artigos fora dos temas do laboratório (saúde, qualidade da água, uso da
# terra) ou registros que não são artigos. Inclua aqui o DOI para retirar.
EXCLUIR = {
    "10.14393/hygeia2069916",
    "10.12957/tamoios.2023.58887",
    "10.33448/rsd-v11i4.27359",
    "10.6008/cbpc2179-6858.2020.007.0044",
    "10.11137/2020_2_277_288",
    "10.5902/2179460x34097",
    "10.6008/cbpc2179-6858.2018.005.0030",
    "10.5380/abclima.v23i0.50256",
    "10.5902/2179460x19691",
    "10.1159/000275286",
    "10.21680/2447-3359.2021v7n2id24543",
    "10.21438/rbgas(2021)081939",   # artigo retratado
    "10.26848/rbgf.v11.1.p057-069",  # mesmo artigo que o v10.6 (a OpenAlex juntou os dois)
    # Rodrigo da Silva: ozônio e alta atmosfera no sul do Brasil, índice UV fora
    # da Amazônia, solos, química de rios e uso da terra
    "10.3390/rs16244687",
    "10.3390/rs16112017",
    "10.1590/0001-3765202320210528",
    "10.11137/1982-3908_2021_44_36142",
    "10.1029/2023ja031601",
    "10.5897/ajar2022.16242",
    "10.11137/1982-3908_2021_44_39655",
    "10.9790/2402-1303030814",
    "10.1007/s12665-018-7471-x",
    "10.1002/2016jg003342",
    "10.1016/j.marchem.2015.06.013",
    "10.1098/rstb.2012.0166",
}

FONTES_IGNORADAS = ("agu fall meeting", "agufm", "biblioteca digital", "ssrn", "figshare")

SIGLAS = {"co2", "wrf", "gfs", "sib", "goamazon", "atto", "mgb-iph", "enos", "pa", "am"}


def buscar(url, opcional=False):
    """Lê um JSON. Com opcional=True, devolve None se o recurso não existir."""
    req = urllib.request.Request(url, headers={"User-Agent": f"labmet-site (mailto:{CONTATO})",
                                               "Accept": "application/json"})
    ultimo = None
    for _ in range(3):
        try:
            with urllib.request.urlopen(req, timeout=90, context=ssl.create_default_context()) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as erro:
            if opcional and erro.code == 404:
                return None
            ultimo = erro
        except Exception as erro:  # rede instável: tenta de novo
            ultimo = erro
    raise SystemExit(f"Não foi possível consultar {urllib.parse.urlsplit(url).netloc}: {ultimo}")


CAMPOS = "id,doi,title,publication_year,type,primary_location,authorships,cited_by_count,open_access"


def obras_do_perfil(perfil):
    cursor = "*"
    while cursor:
        url = (f"{API}?filter=author.id:{perfil},type:article,from_publication_date:{ANO_INICIAL}-01-01"
               f"&per-page=200&select={CAMPOS}&cursor={urllib.parse.quote(cursor)}")
        dados = buscar(url)
        for obra in dados.get("results", []):
            yield obra
        cursor = dados.get("meta", {}).get("next_cursor") if dados.get("results") else None


def arrumar_titulo(titulo):
    titulo = re.sub(r"<[^>]+>", "", titulo or "").strip()
    titulo = re.sub(r"\s+", " ", titulo)
    letras = [c for c in titulo if c.isalpha()]
    if letras and sum(c.isupper() for c in letras) / len(letras) > 0.7:
        palavras = titulo.lower().split(" ")
        palavras = [p.upper() if p.strip("():,.;") in SIGLAS else p for p in palavras]
        titulo = " ".join(palavras)
        titulo = titulo[0].upper() + titulo[1:]
        titulo = re.sub(r"([:.]\s+)([a-zà-ú])", lambda m: m.group(1) + m.group(2).upper(), titulo)
    for errado, certo in (("amazônia", "Amazônia"), ("amazonia", "Amazonia"), ("li-7500a", "LI-7500A"),
                          ("santarém", "Santarém"), ("pará", "Pará"), ("brasil", "Brasil"),
                          ("tapajós", "Tapajós"), ("flona", "Flona"), ("floresta nacional", "Floresta Nacional")):
        titulo = re.sub(rf"\b{errado}\b", certo, titulo)
    return titulo.rstrip(".")


def nome_curto(nome):
    nome = re.sub(r"\s+", " ", nome or "").strip()
    if "," in nome:
        sobrenome, resto = [p.strip() for p in nome.split(",", 1)]
        nome = f"{resto} {sobrenome}"
    if nome.isupper():
        nome = nome.title()
    return nome


def sem_acento(texto):
    return unicodedata.normalize("NFD", texto or "").encode("ascii", "ignore").decode().lower()


def chave_titulo(titulo):
    """Título só com letras e números, para comparar grafias diferentes."""
    return re.sub(r"[^a-z0-9]", "", sem_acento(re.sub(r"<[^>]+>", "", titulo or "")))


def achar_doi(texto):
    m = re.search(r"10\.\d{4,9}/[^\s\"<>]+", texto or "")
    return m.group(0).rstrip(".,;").lower() if m else None


def nome_do_autor(autoria):
    return autoria.get("raw_author_name") or (autoria.get("author") or {}).get("display_name") or ""


def eh_o_professor(prof, nome):
    n = nome.lower().strip()
    return bool(re.search(prof["padrao"], n) or (prof["padrao_extra"] and re.search(prof["padrao_extra"], n)))


def fonte_valida(fonte):
    return bool(fonte) and not any(f in fonte.lower() for f in FONTES_IGNORADAS)


def obra_por_doi(doi):
    return buscar(f"{API}/doi:{urllib.parse.quote(doi, safe='/')}?select={CAMPOS}", opcional=True)


def doi_por_titulo(titulo, ano):
    """Procura na OpenAlex um artigo com o mesmo título, para os que vêm do Lattes sem DOI."""
    termos = re.sub(r"[^\w\s]", " ", re.sub(r"<[^>]+>", "", titulo or ""))
    termos = " ".join(termos.split())
    chave = chave_titulo(titulo)
    if len(chave) < 30:  # título curto demais para comparar com segurança
        return None
    # No Lattes o título às vezes vem cortado no fim ou com espaços no meio das
    # palavras, e a busca exige todas elas. Se não achar, tenta com qualquer uma.
    qualquer = " OR ".join(p for p in termos.split() if len(p) > 3)
    for consulta in (termos, qualquer):
        url = (f"{API}?search={urllib.parse.quote(consulta)}&filter=publication_year:{ano - 1}-{ano + 1}"
               f"&per-page=25&select=doi,title")
        for obra in (buscar(url) or {}).get("results", []):
            outra = chave_titulo(obra.get("title"))
            if obra.get("doi") and len(outra) >= 30 and (outra.startswith(chave) or chave.startswith(outra)):
                return achar_doi(obra["doi"])
    return None


def artigos_do_lattes(id_lattes):
    """Artigos completos publicados em periódicos, como estão no currículo Lattes."""
    pilha, artigos = [buscar(f"{LATTES}/{id_lattes}/producao")], []
    while pilha:
        o = pilha.pop()
        if isinstance(o, list):
            pilha.extend(o)
        elif isinstance(o, dict):
            if "subTipoproducao" in o:
                if "artigos completos" in (o.get("subTipoproducao") or "").lower():
                    artigos.append(o)
            else:
                pilha.extend(o.values())
    return artigos


def registro(doi, titulo, ano, periodico, nomes, lab, citacoes, acesso_aberto):
    return {"doi": doi, "titulo": titulo, "ano": ano, "periodico": periodico, "nomes": nomes,
            "lab": lab, "citacoes": citacoes, "acesso_aberto": acesso_aberto}


def registro_da_obra(obra, doi, periodico, nomes, lab):
    return registro(doi, obra.get("title"), obra.get("publication_year"), periodico, nomes, lab,
                    obra.get("cited_by_count", 0), bool((obra.get("open_access") or {}).get("is_oa")))


def registros_da_openalex(prof):
    for perfil in prof["perfis"]:
        for obra in obras_do_perfil(perfil):
            doi = achar_doi(obra.get("doi"))
            fonte = ((obra.get("primary_location") or {}).get("source") or {}).get("display_name") or ""
            if not doi or doi in EXCLUIR or not fonte_valida(fonte):
                continue
            nomes, lab = [], set()
            for i, a in enumerate(obra.get("authorships", [])):
                nome = nome_do_autor(a)
                perfil_autor = ((a.get("author") or {}).get("id") or "").split("/")[-1]
                if perfil_autor in prof["perfis"] and eh_o_professor(prof, nome):
                    lab.add(i)
                nomes.append(nome)
            if lab:
                yield registro_da_obra(obra, doi, fonte, nomes, lab)


def registros_do_lattes(prof):
    for art in artigos_do_lattes(prof["lattes"]):
        titulo = art.get("tituloProducao") or ""
        ano = int(re.sub(r"\D", "", art.get("anoProducao") or "") or 0)
        if ano < ANO_INICIAL:
            continue
        complementos = art.get("complementos") or {}
        doi = (achar_doi(art.get("urlProducao")) or achar_doi(complementos.get("homepage"))
               or doi_por_titulo(titulo, ano))
        if not doi:
            print(f"  Lattes sem DOI, fica de fora: {ano} · {titulo}", file=sys.stderr)
            continue
        if doi in EXCLUIR:
            continue

        coautores = art.get("coautores") or []
        posicao = next((i for i, c in enumerate(coautores) if c.get("nroIdCnpq") == prof["lattes"]), None)
        revista = art.get("tituloPeriodicoPublic") or art.get("nmePeriodico") or ""
        obra = obra_por_doi(doi)

        if not obra:  # artigo que a OpenAlex não tem: usa os dados do Lattes
            nomes = [c.get("nomeCitacaoBibliografica") or "" for c in coautores]
            lab = {posicao} if posicao is not None else set()
            yield registro(doi, titulo, ano, revista, nomes, lab, 0, False)
            continue

        fonte = ((obra.get("primary_location") or {}).get("source") or {}).get("display_name") or ""
        nomes = [nome_do_autor(a) for a in obra.get("authorships", [])]
        # o professor é quem tem o nome dele; se houver dúvida, vale a posição no Lattes
        candidatos = [i for i, n in enumerate(nomes) if eh_o_professor(prof, n)]
        if len(candidatos) > 1 and posicao is not None:
            candidatos = [min(candidatos, key=lambda i: abs(i - posicao))]
        if not candidatos and posicao is not None and len(nomes) == len(coautores):
            candidatos = [posicao]
        if not candidatos:
            print(f"  autor não identificado na OpenAlex: {doi}", file=sys.stderr)
        yield registro_da_obra(obra, doi, fonte if fonte_valida(fonte) else revista, nomes, set(candidatos))


def registrar(publicacoes, prof, r):
    if not r["ano"] or r["ano"] < ANO_INICIAL:
        return
    autores = [{"nome": nome_curto(n), "lab": i in r["lab"]} for i, n in enumerate(r["nomes"])]
    item = publicacoes.get(r["doi"])
    if item:
        # o mesmo artigo pode ter dois professores do laboratório
        for novo, antigo in zip(autores, item["autores"]):
            antigo["lab"] = antigo["lab"] or novo["lab"]
        if prof["nome"] not in item["professores"]:
            item["professores"].append(prof["nome"])
        return
    publicacoes[r["doi"]] = {
        "titulo": arrumar_titulo(r["titulo"]),
        "ano": r["ano"],
        "periodico": r["periodico"],
        "doi": r["doi"],
        "autores": autores,
        "professores": [prof["nome"]],
        "citacoes": r["citacoes"],
        "acesso_aberto": r["acesso_aberto"],
    }


def main():
    publicacoes = {}
    for prof in PROFESSORES:
        registros = registros_do_lattes(prof) if prof.get("lattes") else registros_da_openalex(prof)
        for r in registros:
            registrar(publicacoes, prof, r)

    lista = sorted(publicacoes.values(), key=lambda p: (-p["ano"], p["titulo"].lower()))
    os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
    with open(SAIDA, "w", encoding="utf-8") as f:
        json.dump({"atualizado_em": date.today().isoformat(), "fonte": "OpenAlex e Lattes",
                   "ano_inicial": ANO_INICIAL, "publicacoes": lista}, f, ensure_ascii=False, indent=1)
    print(f"{len(lista)} publicações gravadas em {os.path.relpath(SAIDA, RAIZ)}")
    return lista


if __name__ == "__main__":
    sys.exit(0 if main() else 1)
