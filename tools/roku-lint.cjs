// Verificador de blocos do canal Roku (BrightScript) + XML bem formado.
// Não é um compilador — pega o que costuma deixar o canal "sem abrir":
// end sub/functions sobrando ou faltando e if/for/while abertos.
//
//   node tools/roku-lint.cjs
//
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "roku");
let problemas = 0;

function semComentariosELinhas(linha) {
  // tira strings e comentário de linha
  let out = "";
  let i = 0;
  while (i < linha.length) {
    const ch = linha[i];
    if (ch === "'") break;
    if (ch === '"') { i++; while (i < linha.length && linha[i] !== '"') i++; i++; continue; }
    out += ch;
    i++;
  }
  return out;
}

function linhasDe(arquivo) {
  const bruto = fs.readFileSync(arquivo, "utf8").replace(/^\uFEFF/, "");
  return bruto.split(/\r?\n/).map(function (l) { return semComentariosELinhas(l).trim(); });
}

function conta(codigo, alvo) {
  const linhas = linhasDe(codigo);
  let pilha = [];
  linhas.forEach(function (l, idx) {
    const n = idx + 1;
    if (/^sub\b/.test(l)) pilha.push(["sub", n]);
    else if (/^end\s+sub$/.test(l)) {
      const topo = pilha.pop();
      if (!topo || topo[0] !== "sub") {
        console.log("PROBLEMA " + codigo + ":" + n + " - 'end sub' sem 'sub' correspondente");
        problemas++;
      }
    } else if (/^function\b/.test(l)) pilha.push(["function", n]);
    else if (/^end\s+function$/.test(l)) {
      const topo = pilha.pop();
      if (!topo || topo[0] !== "function") {
        console.log("PROBLEMA " + codigo + ":" + n + " - 'end function' sem 'function'");
        problemas++;
      }
    } else if (/\bexit while\b|\bexit for\b|\bcontinue for\b/.test(l)) {
      // controle de laço: não mexe na pilha
    } else if (/^if\b/.test(l)) {
      const temThen = /\bthen\b/i.test(l);
      const thenNoFim = /then\s*$/i.test(l);
      if (!temThen || thenNoFim) pilha.push(["if", n]);
    }
    else if (/^end\s+if$/.test(l)) {
      const topo = pilha.pop();
      if (!topo || topo[0] !== "if") {
        console.log("PROBLEMA " + codigo + ":" + n + " - 'end if' sem 'if' correspondente");
        problemas++;
      }
    } else if (/^for\b/.test(l) && !/\bend\s+for\b/i.test(l)) pilha.push(["for", n]);
    else if (/^while\b/.test(l) && !/\bend\s+while\b/i.test(l)) pilha.push(["while", n]);
    else if (/^end\s+for$/.test(l) || /^end\s+while$/.test(l)) {
      const topo = pilha.pop();
      if (!topo) {
        console.log("PROBLEMA " + codigo + ":" + n + " - fechamento sem abertura");
        problemas++;
      }
    }
  });
  pilha.forEach(function (aberto) {
    console.log("PROBLEMA " + codigo + ":" + aberto[1] + " - '" + aberto[0] + "' não fechado");
    problemas++;
  });
}

function anda(dir) {
  fs.readdirSync(dir).forEach(function (nome) {
    const full = path.join(dir, nome);
    if (fs.statSync(full).isDirectory()) return anda(full);
    if (/\.brs$/.test(nome)) conta(full, nome);
  });
}

anda(ROOT);

// XML: cada arquivo precisa fechar as tags (parse simples de profundidade)
function checaXml(arquivo) {
  const linhas = fs.readFileSync(arquivo, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/);
  let pilha = [];
  linhas.forEach(function (l, idx) {
    const n = idx + 1;
    const tags = l.match(/<\/?[A-Za-z][^>]*>/g) || [];
    tags.forEach(function (t) {
      if (/^<\?/.test(t) || /^<!/.test(t)) return;
      if (/^<\//.test(t)) {
        const nome = t.replace(/^<\//, "").replace(/>$/, "").trim();
        const topo = pilha.pop();
        if (!topo || topo !== nome) {
          console.log("PROBLEMA " + arquivo + ":" + n + " - tag de fechamento " + t + " não bate (esperado " + topo + ")");
          problemas++;
        }
      } else if (!/\/>$/.test(t)) {
        const nome = t.replace(/^</, "").replace(/>$/, "").split(/\s/)[0];
        pilha.push(nome);
      }
    });
  });
  pilha.forEach(function (t) {
    console.log("PROBLEMA " + arquivo + " - tag <" + t + "> não fechada");
    problemas++;
  });
}

function percorreXml(dir) {
  fs.readdirSync(dir).forEach(function (nome) {
    const full = path.join(dir, nome);
    if (fs.statSync(full).isDirectory()) return percorreXml(full);
    if (/\.xml$/.test(nome)) checaXml(full);
  });
}

percorreXml(ROOT);

if (problemas === 0) console.log("OK: blocos e tags equilibrados (" + "sem problemas" + ")");
else console.log("total de problemas: " + problemas);
process.exit(problemas === 0 ? 0 : 1);