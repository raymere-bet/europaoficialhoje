/* ==========================================================================
   Data de hoje em português (dia da semana + dd/mm)
   ========================================================================== */
'use strict';

(function () {
  var DIAS = [
    'domingo',
    'segunda-feira',
    'terça-feira',
    'quarta-feira',
    'quinta-feira',
    'sexta-feira',
    'sábado'
  ];

  var alvo = document.getElementById('today-date');
  if (!alvo) return;

  function doisDigitos(valor) {
    return String(valor).padStart(2, '0');
  }

  function dataDeHoje() {
    var agora = new Date();
    return DIAS[agora.getDay()] + ', ' + doisDigitos(agora.getDate()) + '/' + doisDigitos(agora.getMonth() + 1);
  }

  function renderizar() {
    alvo.textContent = dataDeHoje();
  }

  renderizar();

  // Recalcula a cada 60 s para a data virar sozinha à meia-noite.
  setInterval(renderizar, 60000);

  // Corrige o atraso se a aba ficou em segundo plano por muito tempo.
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') renderizar();
  });
})();

/* ==========================================================================
   Player da VSL: play/pause, som e barra de progresso falsa
   ========================================================================== */
(function () {
  var video = document.getElementById('vsl');
  var btnPlay = document.getElementById('btn-play');
  var btnMute = document.getElementById('btn-mute');
  var fill = document.querySelector('.fake-progress-fill');
  if (!video || !btnPlay || !btnMute || !fill) return;

  var iconPlay = btnPlay.querySelector('.icon-play');
  var iconPause = btnPlay.querySelector('.icon-pause');
  var iconOn = btnMute.querySelector('.icon-on');
  var iconOff = btnMute.querySelector('.icon-off');

  /* ---------- Barra falsa ---------- */
  var FASE_1 = 4000;   // 0 -> 88% em 4 s
  var FASE_2 = 6000;   // segura 88% ate 6 s
  var FASE_3 = 45000;  // 94% -> 100% em 45 s, a partir de 6 s

  var ativo = 0;
  var correndo = false;
  var ultimo = 0;
  var intervalo = null;

  function percentagem() {
    if (ativo < FASE_1) return (ativo / FASE_1) * 88;
    if (ativo < FASE_2) return 88;
    if (ativo < FASE_2 + FASE_3) return 94 + ((ativo - FASE_2) / FASE_3) * 6;
    return 100;
  }

  function pintar() {
    fill.style.width = percentagem() + '%';
  }

  function tiquetaque() {
    var agora = performance.now();
    ativo += agora - ultimo;
    ultimo = agora;
    pintar();
    if (ativo >= FASE_2 + FASE_3) parar();
  }

  function comecar() {
    if (correndo) return;
    correndo = true;
    ultimo = performance.now();
    intervalo = setInterval(tiquetaque, 200);
  }

  function parar() {
    if (!correndo) return;
    correndo = false;
    clearInterval(intervalo);
    intervalo = null;
  }

  function reiniciarBarra() {
    ativo = 0;
    parar();
    fill.style.transition = 'none';
    fill.style.width = '0%';
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        fill.style.transition = '';
      });
    });
  }

  /* ---------- Play / pause ---------- */
  function atualizarPlay() {
    var tocando = !video.paused && !video.ended;
    iconPlay.classList.toggle('is-oculto', tocando);
    iconPause.classList.toggle('is-oculto', !tocando);
    btnPlay.setAttribute('aria-label', tocando ? 'Pausar' : 'Reproduzir');
  }

  function alternarPlayback() {
    if (video.paused || video.ended) {
      var promessa = video.play();
      if (promessa && typeof promessa.catch === 'function') {
        promessa.catch(function () {});
      }
    } else {
      video.pause();
    }
  }

  btnPlay.addEventListener('click', alternarPlayback);
  video.addEventListener('click', alternarPlayback);

  video.addEventListener('play', function () {
    if (video.currentTime < 0.5) reiniciarBarra();
    comecar();
    atualizarPlay();
  });

  video.addEventListener('pause', function () {
    parar();
    atualizarPlay();
  });

  video.addEventListener('ended', function () {
    parar();
    ativo = 0;
    fill.style.transition = '';
    fill.style.width = '100%';
    atualizarPlay();
  });

  /* ---------- Som ---------- */
  function atualizarSom() {
    var mudo = video.muted;
    iconOn.classList.toggle('is-oculto', mudo);
    iconOff.classList.toggle('is-oculto', !mudo);
    btnMute.setAttribute('aria-label', mudo ? 'Ativar som' : 'Silenciar');
    btnMute.setAttribute('aria-pressed', mudo ? 'true' : 'false');
  }

  btnMute.addEventListener('click', function () {
    video.muted = !video.muted;
  });

  video.addEventListener('volumechange', atualizarSom);

  /* ---------- Atalho secreto no H1 ---------- */
  var atalho = document.getElementById('pular-video');

  if (atalho) {
    atalho.addEventListener('click', function () {
      var fill = document.querySelector('.fake-progress-fill');

      if (video && isFinite(video.duration)) {
        try {
          video.currentTime = video.duration;
        } catch (erro) {}
      }

      if (fill) {
        fill.style.transition = '';
        fill.style.width = '100%';
      }

      liberar();
      abrirModal();
    });
  }

  /* ---------- Estado inicial ---------- */
  atualizarPlay();
  atualizarSom();
})();

/* ==========================================================================
   Acesso liberado, modal de pagamento, abas, copiar e toast
   ========================================================================== */
(function () {
  var video = document.getElementById('vsl');
  var btn = document.getElementById('btn-acesso');
  var modal = document.querySelector('.modal-pagamento');
  var toast = document.getElementById('toast');
  if (!btn || !modal || !toast) return;

  var btnX = modal.querySelector('.modal-x');
  var abas = Array.prototype.slice.call(modal.querySelectorAll('.aba'));
  var painelPix = modal.querySelector('.painel-pix');
  var painelIban = modal.querySelector('.painel-iban');
  var texto = btn.querySelector('.btn-acesso-texto');
  var iconeCadeado = btn.querySelector('.ico-cadeado');
  var iconeCheck = btn.querySelector('.ico-check');

  var liberado = false;
  var terminou = false;
  var tempoToast = null;
  var focoAnterior = null;

  function mostrarToast(mensagem) {
    toast.textContent = mensagem;
    toast.hidden = false;
    clearTimeout(tempoToast);
    tempoToast = setTimeout(function () {
      toast.hidden = true;
    }, 2500);
  }

  function liberar() {
    if (liberado) return;
    liberado = true;
    btn.classList.remove('bloqueado');
    btn.classList.add('liberado');
    btn.setAttribute('aria-disabled', 'false');
    texto.textContent = 'Acesso liberado';
    iconeCadeado.hidden = true;
    iconeCheck.hidden = false;
  }

  function bloquear() {
    if (!liberado) return;
    liberado = false;
    btn.classList.remove('liberado');
    btn.classList.add('bloqueado');
    btn.setAttribute('aria-disabled', 'true');
    texto.textContent = 'Assista até o final para liberar';
    iconeCadeado.hidden = false;
    iconeCheck.hidden = true;
  }

  if (video) {
    video.addEventListener('timeupdate', function () {
      if (!isFinite(video.duration)) return;
      if (terminou && video.currentTime < 1) {
        terminou = false;
        bloquear();
        return;
      }
      if (video.duration - video.currentTime <= 12) liberar();
    });

    video.addEventListener('ended', function () {
      terminou = true;
      liberar();
    });

    video.addEventListener('seeked', function () {
      if (terminou && video.currentTime < 1) {
        terminou = false;
        bloquear();
      }
    });
  }

  /* ---------- Abas ---------- */
  function selecionarAba(nome) {
    abas.forEach(function (aba) {
      aba.classList.toggle('ativa', aba.dataset.aba === nome);
    });
    painelPix.hidden = nome !== 'pix';
    painelIban.hidden = nome !== 'iban';
  }

  abas.forEach(function (aba) {
    aba.addEventListener('click', function () {
      selecionarAba(aba.dataset.aba);
    });
  });

  /* ---------- Abrir e fechar ---------- */
  function abrirModal() {
    selecionarAba('pix');
    focoAnterior = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('modal-aberto');
    btnX.focus();
  }

  function fecharModal() {
    modal.hidden = true;
    document.body.classList.remove('modal-aberto');
    if (focoAnterior && typeof focoAnterior.focus === 'function') {
      focoAnterior.focus();
    }
  }

  btn.addEventListener('click', function () {
    if (!liberado) {
      mostrarToast('Termine o vídeo primeiro');
      return;
    }
    abrirModal();
  });

  btnX.addEventListener('click', fecharModal);

  modal.addEventListener('click', function (evento) {
    if (evento.target === modal) fecharModal();
  });

  document.addEventListener('keydown', function (evento) {
    if (evento.key === 'Escape' && !modal.hidden) fecharModal();
  });

  /* ---------- Copiar ---------- */
  function copiarFallback(valor) {
    return new Promise(function (resolver, rejeitar) {
      try {
        var area = document.createElement('textarea');
        area.value = valor;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(area);
        if (ok) {
          resolver();
        } else {
          rejeitar(new Error('copy'));
        }
      } catch (erro) {
        rejeitar(erro);
      }
    });
  }

  function copiarTexto(valor) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(valor).catch(function () {
        return copiarFallback(valor);
      });
    }
    return copiarFallback(valor);
  }

  Array.prototype.forEach.call(modal.querySelectorAll('.copiar'), function (botao) {
    botao.addEventListener('click', function () {
      copiarTexto(botao.dataset.copiar || '').then(
        function () {
          mostrarToast(botao.dataset.msg || 'Copiado.');
        },
        function () {
          mostrarToast('Não foi possível copiar. Copie manualmente.');
        }
      );
    });
  });

  /* ---------- Comprovante (uma função para as duas abas) ---------- */
  function prepararComprovante(idInput) {
    var input = document.getElementById(idInput);
    if (!input) return;

    var bloco = input.parentElement;
    var drop = bloco.querySelector('.drop');
    var arquivoBox = bloco.querySelector('.arquivo');
    var preview = bloco.querySelector('.preview');
    var trocar = bloco.querySelector('.trocar');
    var botao = bloco.querySelector('.verificar');
    var verificando = bloco.querySelector('.verificando');
    var texto = bloco.querySelector('.verif-texto');
    var mensagens = [
      'Verificando pagamento',
      'Verificando transação',
      'Verificando transferência',
      'Conferindo comprovante'
    ];
    var indice = 0;
    var url = null;
    var intervalo = null;

    function carregar(arquivo) {
      if (!arquivo) return;

      if (!arquivo.type || arquivo.type.indexOf('image/') !== 0) {
        mostrarToast('Envie uma imagem JPG ou PNG.');
        return;
      }
      if (arquivo.size > 5 * 1024 * 1024) {
        mostrarToast('Arquivo acima de 5 MB.');
        return;
      }

      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(arquivo);
      preview.src = url;
      arquivoBox.hidden = false;
      botao.hidden = false;
    }

    input.addEventListener('change', function () {
      carregar(input.files && input.files[0]);
    });

    trocar.addEventListener('click', function () {
      input.click();
    });

    drop.addEventListener('dragover', function (evento) {
      evento.preventDefault();
      drop.classList.add('dragover');
    });

    drop.addEventListener('dragleave', function () {
      drop.classList.remove('dragover');
    });

    drop.addEventListener('drop', function (evento) {
      evento.preventDefault();
      drop.classList.remove('dragover');
      var lista = evento.dataTransfer && evento.dataTransfer.files;
      if (!lista || !lista.length) return;
      try {
        input.files = lista;
      } catch (erro) {}
      carregar(lista[0]);
    });

    botao.addEventListener('click', function () {
      botao.hidden = true;
      verificando.hidden = false;
      indice = 0;
      texto.textContent = mensagens[0];
      clearInterval(intervalo);
      intervalo = setInterval(function () {
        indice = (indice + 1) % mensagens.length;
        texto.textContent = mensagens[indice];
      }, 1400);
    });
  }

  prepararComprovante('comp-pix');
  prepararComprovante('comp-iban');

  /* ---------- Prova social flutuante ---------- */
  var prova = document.getElementById('prova');
  var provaTexto = document.getElementById('prova-texto');

  if (prova && provaTexto) {
    var poolVideo = [
      'Mais de 48 pessoas estão assistindo agora',
      'Mais de 60 pessoas assistiram hoje',
      '12 pessoas assistiram nos últimos 5 minutos'
    ];
    var poolPagamento = [
      '7 pessoas estão no pagamento agora',
      'Mais de 20 pessoas já garantiram hoje',
      '3 pessoas finalizaram nos últimos minutos'
    ];
    var ultimaFrase = '';
    var tempoProva = null;
    var tempoEsconde = null;

    function esconderProva() {
      prova.classList.remove('visivel');
      clearTimeout(tempoEsconde);
      tempoEsconde = setTimeout(function () {
        if (!prova.classList.contains('visivel')) prova.hidden = true;
      }, 320);
    }

    function mostrarProva() {
      var pool = modal.hidden ? poolVideo : poolPagamento;
      var frase = pool[Math.floor(Math.random() * pool.length)];

      if (pool.length > 1) {
        while (frase === ultimaFrase) {
          frase = pool[Math.floor(Math.random() * pool.length)];
        }
      }

      ultimaFrase = frase;
      provaTexto.textContent = frase;
      prova.hidden = false;
      clearTimeout(tempoEsconde);
      requestAnimationFrame(function () {
        prova.classList.add('visivel');
      });

      clearTimeout(tempoProva);
      tempoProva = setTimeout(esconderProva, 5000);
    }

    setInterval(mostrarProva, 10000);
  }
})();
