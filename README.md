# Guia do Galpão · Anjun Express MG-32

Site estático (HTML, imagens e vídeos). Não precisa de servidor nem de instalação.

## Publicar no GitHub Pages
1. Crie um repositório no GitHub (ex.: `guia-galpao`).
2. Envie **todo o conteúdo desta pasta** para a raiz do repositório (Add file > Upload files, ou `git push`).
3. Em **Settings > Pages**, escolha *Deploy from a branch*, branch `main`, pasta `/ (root)` e salve.
4. Em 1 ou 2 minutos o site abre em `https://SEU-USUARIO.github.io/guia-galpao/`.

## Atualizar
Os textos, slides e usuários são editados no Guia do Galpão no claude.ai.
Depois de editar, gere esta pasta de novo (`python exportar-github.py`) e envie os arquivos para o repositório.

## Logins
Os usuários são os da aba Cadastro do guia no claude.ai, no momento da exportação.
As senhas ficam criptografadas dentro da página: servem para separar quem vê o quê,
não para proteger informação confidencial. Em repositório público, qualquer pessoa pode baixar o HTML.
