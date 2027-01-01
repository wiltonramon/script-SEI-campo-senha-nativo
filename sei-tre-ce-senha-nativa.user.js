// ==UserScript==
// @name         SEI TRE-CE | Campo de senha nativo
// @namespace    https://sei.tre-ce.jus.br/
// @version      1.4.1
// @author       Ramon Machado
// @license      MIT
// @description  Restaura o campo de senha padrão no login e na assinatura de documentos no SEI do TRE-CE.
// @match        https://sei.tre-ce.jus.br/sip/login.php*
// @match        https://sei.tre-ce.jus.br/sei/controlador.php*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const noLogin = location.pathname === '/sip/login.php' && window.top === window.self;
    const naAssinatura = location.pathname === '/sei/controlador.php'
        && new URLSearchParams(location.search).get('acao') === 'documento_assinar';

    if (!noLogin && !naAssinatura) {
        return;
    }

    const chaveSessao = 'sei-tre-ce.senha-nativa.conta';
    if (noLogin) {
        salvarConta(null);
    }

    const seletorSenha = 'input#pwdSenha[type="text"].masked';
    const campoMascarado = document.querySelector(noLogin ? `form#frmLogin ${seletorSenha}` : seletorSenha);
    const formulario = campoMascarado?.form;
    const usuario = formulario?.querySelector('input#txtUsuario[name="txtUsuario"]');
    const campoOculto = formulario?.querySelector('input[name="pwdSenha"][type="password"]');

    // Só altera o campo quando a máscara e a senha original pertencem ao mesmo formulário.
    if (!campoOculto || (noLogin && !usuario)) {
        return;
    }

    if (!campoOculto.hidden && getComputedStyle(campoOculto).display !== 'none') {
        return;
    }

    // Preserva o onkeypress da assinatura sem copiar os ouvintes da máscara.
    const senha = campoMascarado.cloneNode(false);
    senha.type = 'password';
    senha.name = campoOculto.name;
    senha.autocomplete = 'current-password';
    senha.classList.remove('masked');
    senha.removeAttribute('value');
    senha.value = '';

    if (noLogin) {
        usuario.autocomplete = 'username';
        formulario.addEventListener('submit', (evento) => {
            const login = usuario.value.trim();
            salvarConta(!evento.defaultPrevented && login ? { login } : null);
        });
    } else if (usuario) {
        usuario.autocomplete = 'off';
        prepararAssinatura();
    }

    const senhaEstavaEmFoco = document.activeElement === campoMascarado;
    campoMascarado.replaceWith(senha);
    campoOculto.remove();

    if (senhaEstavaEmFoco) {
        senha.focus();
    }

    function salvarConta(conta) {
        try {
            if (conta) {
                sessionStorage.setItem(chaveSessao, JSON.stringify(conta));
            } else {
                sessionStorage.removeItem(chaveSessao);
            }
        } catch {
            // O campo nativo funciona mesmo quando o navegador bloqueia o armazenamento.
        }
    }

    function prepararAssinatura() {
        let conta;
        try {
            conta = JSON.parse(sessionStorage.getItem(chaveSessao));
        } catch {
            return;
        }

        // Aceita somente o nome inicialmente apresentado pelo SEI, antes de qualquer edição.
        const nome = usuario.defaultValue.trim().toUpperCase();
        if (typeof conta?.login !== 'string' || !conta.login.trim()) {
            return;
        }
        if (!nome || usuario.value.trim().toUpperCase() !== nome) {
            return;
        }

        if (conta.assinante && conta.assinante !== nome) {
            return;
        }
        if (!conta.assinante) {
            salvarConta({ login: conta.login, assinante: nome });
        }

        // Sem name, o identificador auxiliar não integra os dados enviados pelo formulário.
        const identificador = document.createElement('input');
        identificador.type = 'text';
        identificador.id = 'seiLoginParaPreenchimento';
        identificador.autocomplete = 'username';
        identificador.value = conta.login;
        identificador.readOnly = true;
        identificador.hidden = true;
        campoMascarado.before(identificador);

        function desvincularLogin() {
            identificador.remove();
            senha.value = '';
            usuario.removeEventListener('input', desvincularLogin);
            usuario.removeEventListener('change', desvincularLogin);
        }

        usuario.addEventListener('input', desvincularLogin);
        usuario.addEventListener('change', desvincularLogin);
    }
})();
