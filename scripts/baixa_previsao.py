"""Baixa do FTP do laboratório o pacote com os mapas da última previsão de um modelo.

Usado por .github/workflows/site.yml. Lê o acesso das variáveis de ambiente FTP_SERVIDOR,
FTP_USUARIO e FTP_SENHA (segredos do repositório). A conexão é criptografada (FTPS) e só
segue se o certificado do servidor for o esperado, para a senha nunca ir a outro lugar.

Uso: python3 scripts/baixa_previsao.py <pasta> [previsao|quimica]
  previsao (padrão)  WRF, previsão do tempo: site/rodada.json + site/previsao.tar
  quimica            WRF-Chem, qualidade do ar: site/quimica.json + site/quimica.tar
"""
import ftplib, hashlib, json, os, re, shutil, sys, tarfile, time
from pathlib import Path

CERTIFICADO = os.environ.get('FTP_CERTIFICADO') or '1c5ae591fad4fbce30e51f3c1d77d231ad7567954642695d80e6d2ba7a31e614'
PACOTES = {'previsao': ('site/rodada.json', 'site/previsao.tar'), 'quimica': ('site/quimica.json', 'site/quimica.tar')}
PACOTE = sys.argv[2] if len(sys.argv) > 2 else 'previsao'
if PACOTE not in PACOTES:
    raise SystemExit(f'pacote desconhecido: {PACOTE} (use {" ou ".join(PACOTES)})')
RESUMO, TAR = PACOTES[PACOTE]
NOME = re.compile(r'd0\d/[a-z0-9_]+/\d{3}\.webp|rodada\.json')
LIMITE = 600 * 1024 * 1024


def conecta():
    ftp = ftplib.FTP_TLS(timeout=60)
    ftp.connect(os.environ['FTP_SERVIDOR'], int(os.environ.get('FTP_PORTA') or 21))
    ftp.auth()
    visto = hashlib.sha256(ftp.sock.getpeercert(binary_form=True)).hexdigest()
    if visto != CERTIFICADO:
        raise SystemExit(f'O certificado do servidor FTP mudou ({visto}). A senha não foi enviada.')
    ftp.login(os.environ['FTP_USUARIO'], os.environ['FTP_SENHA'])
    ftp.prot_p()
    ftp.voidcmd('TYPE I')
    return ftp


def le_resumo():
    ftp, partes = conecta(), []
    ftp.retrbinary(f'RETR {RESUMO}', partes.append)
    ftp.close()
    return json.loads(b''.join(partes))


def baixa(resumo, arquivo):
    """Baixa o pacote, continuando de onde parou se a conexão cair."""
    arquivo.unlink(missing_ok=True)
    for tentativa in range(8):
        feito = arquivo.stat().st_size if arquivo.exists() else 0
        if feito >= resumo['bytes']:
            break
        try:
            ftp = conecta()
            with open(arquivo, 'ab') as f:
                ftp.retrbinary(f'RETR {TAR}', f.write, blocksize=1 << 18, rest=feito or None)
            ftp.close()
        except ftplib.error_perm:
            raise
        except (OSError, EOFError, ftplib.Error) as e:
            print(f'conexão interrompida ({type(e).__name__}); tentando de novo')
            time.sleep(min(5 * (tentativa + 1), 30))
    with open(arquivo, 'rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != resumo['sha256']:
            raise RuntimeError('o pacote chegou incompleto ou foi trocado durante o download')


def main():
    pasta = Path(sys.argv[1])
    try:
        atual = json.loads((pasta / 'origem.json').read_text())['sha256']
    except (OSError, ValueError, KeyError):
        atual = None
    resumo = le_resumo()
    if resumo['sha256'] == atual:
        print(f'{PACOTE}: a rodada {resumo["rodada"]} já está no site')
        return False
    if not 0 < resumo['bytes'] < LIMITE:
        raise RuntimeError(f'tamanho inesperado: {resumo["bytes"]} bytes')
    tar_local, nova = pasta.with_suffix('.tar'), pasta.with_suffix('.nova')
    baixa(resumo, tar_local)
    shutil.rmtree(nova, ignore_errors=True)
    nova.mkdir(parents=True)
    with tarfile.open(tar_local) as tar:
        for m in tar:
            if not m.isreg() or not NOME.fullmatch(m.name):
                raise RuntimeError(f'arquivo inesperado no pacote: {m.name!r}')
            tar.extract(m, nova, filter='data')
    (nova / 'origem.json').write_text(json.dumps({'sha256': resumo['sha256']}))
    tar_local.unlink()
    shutil.rmtree(pasta, ignore_errors=True)
    nova.rename(pasta)
    print(f'{PACOTE}: rodada {resumo["rodada"]}: {resumo["arquivos"]} mapas, {resumo["bytes"] / 1e6:.0f} MB')
    return True


if __name__ == '__main__':
    mudou = main()
    if os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a') as f:
            f.write(f'mudou={str(mudou).lower()}\n')
